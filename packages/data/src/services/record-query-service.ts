import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  like,
  lt,
  lte,
  or,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';

import type { RecordTypeCategoryValue } from '../constants';
import type { Database } from '../types';
import { assets, records, tagWithRecord, tags, types } from '../schema';
import { getRequiredForeignKey } from './helpers';
import type {
  RecordDimensionStat,
  RecordQueryFilter,
  RecordQueryPage,
  RecordQueryResult,
  RecordQueryRow,
  RecordScopeStats,
  RecordStatsInput,
  RecordStatsResult,
  RecordTrendBucket,
} from './types';

const intoAssets = alias(assets, 'into_assets');

const DEFAULT_QUERY_LIMIT = 50;
const MAX_QUERY_LIMIT = 100;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const MAX_TIME_ZONE_OFFSET_MINUTES = 840;
const UNTAGGED_KEY = 'untagged';
const UNTAGGED_NAME = '未打标签';
const UNASSIGNED_ASSET_KEY = 'unassigned';
const UNASSIGNED_ASSET_NAME = '未关联资产';

interface NormalizedQueryPage {
  limit: number;
  offset: number;
}

function normalizeQueryPage(
  page: RecordQueryPage | undefined,
): NormalizedQueryPage {
  const limit = page?.limit ?? DEFAULT_QUERY_LIMIT;
  const offset = page?.offset ?? 0;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_QUERY_LIMIT) {
    throw new Error(`每页数量必须在 1 到 ${MAX_QUERY_LIMIT} 之间`);
  }
  if (!Number.isInteger(offset) || offset < 0) {
    throw new Error('偏移量不能小于 0');
  }
  return { limit, offset };
}

/** 空数组与未传等价；远程序列化的 null 也按未传处理。 */
function toQueryList<T>(values: readonly T[] | undefined): T[] {
  return values?.length ? [...values] : [];
}

function normalizeQueryAmounts(filter: RecordQueryFilter): {
  minFinalAmount?: number;
  maxFinalAmount?: number;
} {
  const minFinalAmount = filter.minFinalAmount ?? undefined;
  const maxFinalAmount = filter.maxFinalAmount ?? undefined;
  if (
    (minFinalAmount !== undefined && !Number.isFinite(minFinalAmount)) ||
    (maxFinalAmount !== undefined && !Number.isFinite(maxFinalAmount))
  ) {
    throw new Error('金额参数不合法');
  }
  if ((minFinalAmount ?? 0) < 0 || (maxFinalAmount ?? 0) < 0) {
    throw new Error('金额不能为负数');
  }
  if (
    minFinalAmount !== undefined &&
    maxFinalAmount !== undefined &&
    minFinalAmount > maxFinalAmount
  ) {
    throw new Error('最小金额不能大于最大金额');
  }
  return { minFinalAmount, maxFinalAmount };
}

/**
 * 构造记录查询条件；计数、ID 分页与明细行共用同一套过滤语义。
 * 时间半开区间、空数组不限、标签用子查询避免 join 重复。
 */
function buildRecordQueryWhere(
  db: Database,
  booksId: number,
  filter: RecordQueryFilter,
) {
  const { startTime, endTime } = filter;
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) {
    throw new Error('时间参数不合法');
  }
  if (endTime <= startTime) {
    throw new Error('结束时间必须晚于开始时间');
  }

  const categories = toQueryList(filter.categories);
  const typeIds = toQueryList(filter.typeIds);
  const tagIds = toQueryList(filter.tagIds);
  const assetIds = toQueryList(filter.assetIds);
  const intoAssetIds = toQueryList(filter.intoAssetIds);
  const { minFinalAmount, maxFinalAmount } = normalizeQueryAmounts(filter);
  const keyword = filter.keyword?.trim() ?? '';

  const conditions = [
    eq(records.booksId, booksId),
    gte(records.recordTime, startTime),
    lt(records.recordTime, endTime),
  ];
  if (categories.length > 0) {
    conditions.push(inArray(types.typeCategory, categories));
  }
  if (typeIds.length > 0) {
    conditions.push(inArray(records.typeId, typeIds));
  }
  if (tagIds.length > 0) {
    const taggedRecordIds = db
      .select({ recordId: tagWithRecord.recordId })
      .from(tagWithRecord)
      .where(inArray(tagWithRecord.tagId, tagIds));
    conditions.push(inArray(records.id, taggedRecordIds));
  }
  if (assetIds.length > 0) {
    conditions.push(inArray(records.assetId, assetIds));
  }
  if (intoAssetIds.length > 0) {
    conditions.push(inArray(records.intoAssetId, intoAssetIds));
  }
  if (minFinalAmount !== undefined) {
    conditions.push(gte(records.finalAmount, minFinalAmount));
  }
  if (maxFinalAmount !== undefined) {
    conditions.push(lte(records.finalAmount, maxFinalAmount));
  }
  if (keyword !== '') {
    const pattern = `%${keyword}%`;
    const keywordCondition = or(
      like(records.remark, pattern),
      like(types.name, pattern),
      like(assets.name, pattern),
      like(intoAssets.name, pattern),
    );
    if (keywordCondition) {
      conditions.push(keywordCondition);
    }
  }

  return and(...conditions);
}

export async function getRecordQuery(
  db: Database,
  booksId: number,
  filter: RecordQueryFilter,
  page?: RecordQueryPage,
): Promise<RecordQueryResult> {
  const requiredBooksId = getRequiredForeignKey({ booksId }, 'booksId');
  const { limit, offset } = normalizeQueryPage(page);
  const whereCondition = buildRecordQueryWhere(db, requiredBooksId, filter);

  const totalRow = await db
    .select({ total: count() })
    .from(records)
    .innerJoin(
      types,
      and(eq(records.typeId, types.id), eq(types.booksId, requiredBooksId)),
    )
    .leftJoin(
      assets,
      and(eq(records.assetId, assets.id), eq(assets.booksId, requiredBooksId)),
    )
    .leftJoin(
      intoAssets,
      and(
        eq(records.intoAssetId, intoAssets.id),
        eq(intoAssets.booksId, requiredBooksId),
      ),
    )
    .where(whereCondition)
    .get();
  const total = Number(totalRow?.total ?? 0);

  const pageRows = await db
    .select({ id: records.id })
    .from(records)
    .innerJoin(
      types,
      and(eq(records.typeId, types.id), eq(types.booksId, requiredBooksId)),
    )
    .leftJoin(
      assets,
      and(eq(records.assetId, assets.id), eq(assets.booksId, requiredBooksId)),
    )
    .leftJoin(
      intoAssets,
      and(
        eq(records.intoAssetId, intoAssets.id),
        eq(intoAssets.booksId, requiredBooksId),
      ),
    )
    .where(whereCondition)
    .orderBy(desc(records.recordTime), desc(records.id))
    .limit(limit)
    .offset(offset)
    .all();
  const pageIds = pageRows.map(row => row.id);
  if (pageIds.length === 0) {
    return { rows: [], total };
  }

  const detailRows = await db
    .select({
      record: {
        id: records.id,
      },
      recordTime: records.recordTime,
      finalAmount: records.finalAmount,
      category: types.typeCategory,
      typeId: records.typeId,
      typeName: types.name,
      iconValue: types.icon,
      assetId: records.assetId,
      assetName: assets.name,
      intoAssetId: records.intoAssetId,
      intoAssetName: intoAssets.name,
      tagId: tags.id,
      tagName: tags.name,
    })
    .from(records)
    .innerJoin(
      types,
      and(eq(records.typeId, types.id), eq(types.booksId, requiredBooksId)),
    )
    .leftJoin(
      assets,
      and(eq(records.assetId, assets.id), eq(assets.booksId, requiredBooksId)),
    )
    .leftJoin(
      intoAssets,
      and(
        eq(records.intoAssetId, intoAssets.id),
        eq(intoAssets.booksId, requiredBooksId),
      ),
    )
    .leftJoin(tagWithRecord, eq(tagWithRecord.recordId, records.id))
    .leftJoin(
      tags,
      and(eq(tagWithRecord.tagId, tags.id), eq(tags.booksId, requiredBooksId)),
    )
    .where(
      and(eq(records.booksId, requiredBooksId), inArray(records.id, pageIds)),
    )
    .all();

  const grouped = new Map<number, RecordQueryRow>();
  for (const row of detailRows) {
    const tag =
      row.tagId === null || row.tagName === null
        ? null
        : { id: row.tagId, name: row.tagName };
    const current = grouped.get(row.record.id);
    if (current) {
      if (tag && !current.tags.some(item => item.id === tag.id)) {
        grouped.set(row.record.id, {
          ...current,
          tags: [...current.tags, tag],
        });
      }
      continue;
    }
    grouped.set(row.record.id, {
      record: row.record,
      recordTime: row.recordTime,
      finalAmount: row.finalAmount,
      category: row.category,
      typeId: row.typeId,
      typeName: row.typeName,
      iconValue: row.iconValue,
      assetId: row.assetId,
      assetName: row.assetName ?? '',
      intoAssetId: row.intoAssetId,
      intoAssetName: row.intoAssetName ?? '',
      tags: tag ? [tag] : [],
    });
  }

  const rows = pageIds.flatMap(pageId => {
    const row = grouped.get(pageId);
    return row ? [row] : [];
  });
  return { rows, total };
}

interface RecordStatsRawRow {
  id: number;
  recordTime: number;
  amount: number;
  finalAmount: number;
  category: RecordTypeCategoryValue;
  typeId: number;
  typeName: string;
  assetId: number;
  assetName: string | null;
  intoAssetId: number;
  intoAssetName: string | null;
  tagId: number | null;
  tagName: string | null;
}

interface RecordStatsRow {
  id: number;
  recordTime: number;
  amount: number;
  finalAmount: number;
  category: RecordTypeCategoryValue;
  typeId: number;
  typeName: string;
  assetId: number;
  assetName: string;
  intoAssetId: number;
  intoAssetName: string;
  tags: Array<{ id: number; name: string }>;
}

interface RecordScopeAccumulator {
  total: number;
  count: number;
  types: Map<string, RecordDimensionStat>;
  tags: Map<string, RecordDimensionStat>;
  outAssets: Map<string, RecordDimensionStat>;
  inAssets: Map<string, RecordDimensionStat>;
  days: Map<string, RecordTrendBucket>;
  weeks: Map<string, RecordTrendBucket>;
  months: Map<string, RecordTrendBucket>;
}

function validateTimeZoneOffsetMinutes(value: number): void {
  if (
    !Number.isInteger(value) ||
    Math.abs(value) > MAX_TIME_ZONE_OFFSET_MINUTES
  ) {
    throw new Error(
      `时区偏移必须是 -${MAX_TIME_ZONE_OFFSET_MINUTES} 到 ${MAX_TIME_ZONE_OFFSET_MINUTES} 之间的整数`,
    );
  }
}

function padDatePart(value: number): string {
  return `${value}`.padStart(2, '0');
}

/** 固定偏移换算为本地日期；用 UTC 读写字段模拟本地日历。 */
function toLocalDate(recordTime: number, timeZoneOffsetMinutes: number): Date {
  return new Date(recordTime - timeZoneOffsetMinutes * MINUTE_MS);
}

function formatDayKey(localDate: Date): string {
  const year = localDate.getUTCFullYear();
  const month = padDatePart(localDate.getUTCMonth() + 1);
  const day = padDatePart(localDate.getUTCDate());
  return `${year}-${month}-${day}`;
}

function formatWeekKey(localDate: Date): string {
  const daysSinceMonday = (localDate.getUTCDay() + 6) % 7;
  return formatDayKey(new Date(localDate.getTime() - daysSinceMonday * DAY_MS));
}

function formatMonthKey(localDate: Date): string {
  return `${localDate.getUTCFullYear()}-${padDatePart(localDate.getUTCMonth() + 1)}`;
}

function addDimensionStat(
  stats: Map<string, RecordDimensionStat>,
  key: string,
  name: string,
  amount: number,
): void {
  const current = stats.get(key);
  stats.set(
    key,
    current
      ? {
          ...current,
          amount: current.amount + amount,
          count: current.count + 1,
        }
      : { key, name, amount, count: 1 },
  );
}

function addAssetStat(
  stats: Map<string, RecordDimensionStat>,
  assetId: number,
  assetName: string,
  amount: number,
): void {
  if (assetId === 0 || assetName === '') {
    addDimensionStat(
      stats,
      UNASSIGNED_ASSET_KEY,
      UNASSIGNED_ASSET_NAME,
      amount,
    );
    return;
  }
  addDimensionStat(stats, String(assetId), assetName, amount);
}

function addTrendBucket(
  buckets: Map<string, RecordTrendBucket>,
  key: string,
  amount: number,
): void {
  const current = buckets.get(key);
  buckets.set(
    key,
    current
      ? {
          ...current,
          amount: current.amount + amount,
          count: current.count + 1,
        }
      : { key, amount, count: 1 },
  );
}

function groupStatsRows(rows: readonly RecordStatsRawRow[]): RecordStatsRow[] {
  const grouped = new Map<number, RecordStatsRow>();
  for (const row of rows) {
    const tag =
      row.tagId === null || row.tagName === null
        ? null
        : { id: row.tagId, name: row.tagName };
    const current = grouped.get(row.id);
    if (current) {
      if (tag && !current.tags.some(item => item.id === tag.id)) {
        grouped.set(row.id, { ...current, tags: [...current.tags, tag] });
      }
      continue;
    }
    grouped.set(row.id, {
      id: row.id,
      recordTime: row.recordTime,
      amount: row.amount,
      finalAmount: row.finalAmount,
      category: row.category,
      typeId: row.typeId,
      typeName: row.typeName,
      assetId: row.assetId,
      assetName: row.assetName ?? '',
      intoAssetId: row.intoAssetId,
      intoAssetName: row.intoAssetName ?? '',
      tags: tag ? [tag] : [],
    });
  }
  return [...grouped.values()];
}

function createScopeAccumulator(): RecordScopeAccumulator {
  return {
    total: 0,
    count: 0,
    types: new Map(),
    tags: new Map(),
    outAssets: new Map(),
    inAssets: new Map(),
    days: new Map(),
    weeks: new Map(),
    months: new Map(),
  };
}

function applyRecordToScope(
  scope: RecordScopeAccumulator,
  record: RecordStatsRow,
  timeZoneOffsetMinutes: number,
): void {
  const localDate = toLocalDate(record.recordTime, timeZoneOffsetMinutes);
  // 转账的 finalAmount 仅为手续费，统计按本金 amount；收支仍用 finalAmount。
  const statAmount =
    record.category === 'transfer' ? record.amount : record.finalAmount;
  scope.total += statAmount;
  scope.count += 1;
  addDimensionStat(
    scope.types,
    String(record.typeId),
    record.typeName,
    statAmount,
  );
  if (record.tags.length === 0) {
    addDimensionStat(scope.tags, UNTAGGED_KEY, UNTAGGED_NAME, statAmount);
  } else {
    for (const tag of record.tags) {
      addDimensionStat(scope.tags, String(tag.id), tag.name, statAmount);
    }
  }
  addAssetStat(scope.outAssets, record.assetId, record.assetName, statAmount);
  addAssetStat(
    scope.inAssets,
    record.intoAssetId,
    record.intoAssetName,
    statAmount,
  );
  addTrendBucket(scope.days, formatDayKey(localDate), statAmount);
  addTrendBucket(scope.weeks, formatWeekKey(localDate), statAmount);
  addTrendBucket(scope.months, formatMonthKey(localDate), statAmount);
}

function compareKeys(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function sortDimensionStats(
  stats: readonly RecordDimensionStat[],
): RecordDimensionStat[] {
  return [...stats].sort(
    (left, right) =>
      right.amount - left.amount ||
      right.count - left.count ||
      compareKeys(left.key, right.key),
  );
}

function sortTrendBuckets(
  buckets: readonly RecordTrendBucket[],
): RecordTrendBucket[] {
  return [...buckets].sort((left, right) => compareKeys(left.key, right.key));
}

function finalizeScopeStats(scope: RecordScopeAccumulator): RecordScopeStats {
  return {
    total: scope.total,
    count: scope.count,
    types: sortDimensionStats([...scope.types.values()]),
    tags: sortDimensionStats([...scope.tags.values()]),
    assets: {
      out: sortDimensionStats([...scope.outAssets.values()]),
      in: sortDimensionStats([...scope.inAssets.values()]),
    },
    trend: {
      day: sortTrendBuckets([...scope.days.values()]),
      week: sortTrendBuckets([...scope.weeks.values()]),
      month: sortTrendBuckets([...scope.months.values()]),
    },
  };
}

/**
 * 对与查询相同的筛选结果做统计；三种口径独立聚合，
 * 转账不计入支出 / 收入。标签按记录去重后命中即计入。
 */
export async function getRecordStats(
  db: Database,
  booksId: number,
  input: RecordStatsInput,
): Promise<RecordStatsResult> {
  const requiredBooksId = getRequiredForeignKey({ booksId }, 'booksId');
  validateTimeZoneOffsetMinutes(input.timeZoneOffsetMinutes);
  const whereCondition = buildRecordQueryWhere(
    db,
    requiredBooksId,
    input.filter,
  );
  const rows = await queryRecordStatsRows(db, requiredBooksId, whereCondition);
  const scopes: Record<RecordTypeCategoryValue, RecordScopeAccumulator> = {
    expense: createScopeAccumulator(),
    income: createScopeAccumulator(),
    transfer: createScopeAccumulator(),
  };
  for (const record of groupStatsRows(rows)) {
    applyRecordToScope(
      scopes[record.category],
      record,
      input.timeZoneOffsetMinutes,
    );
  }

  return {
    expense: finalizeScopeStats(scopes.expense),
    income: finalizeScopeStats(scopes.income),
    transfer: finalizeScopeStats(scopes.transfer),
  };
}

function queryRecordStatsRows(
  db: Database,
  booksId: number,
  whereCondition: ReturnType<typeof buildRecordQueryWhere>,
): Promise<RecordStatsRawRow[]> {
  return db
    .select({
      id: records.id,
      recordTime: records.recordTime,
      amount: records.amount,
      finalAmount: records.finalAmount,
      category: types.typeCategory,
      typeId: records.typeId,
      typeName: types.name,
      assetId: records.assetId,
      assetName: assets.name,
      intoAssetId: records.intoAssetId,
      intoAssetName: intoAssets.name,
      tagId: tags.id,
      tagName: tags.name,
    })
    .from(records)
    .innerJoin(
      types,
      and(eq(records.typeId, types.id), eq(types.booksId, booksId)),
    )
    .leftJoin(
      assets,
      and(eq(records.assetId, assets.id), eq(assets.booksId, booksId)),
    )
    .leftJoin(
      intoAssets,
      and(
        eq(records.intoAssetId, intoAssets.id),
        eq(intoAssets.booksId, booksId),
      ),
    )
    .leftJoin(tagWithRecord, eq(tagWithRecord.recordId, records.id))
    .leftJoin(
      tags,
      and(eq(tagWithRecord.tagId, tags.id), eq(tags.booksId, booksId)),
    )
    .where(whereCondition)
    .all();
}
