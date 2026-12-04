import {
  RECORD_TYPE_CATEGORY,
  type RecordQueryFilter,
  type RecordTypeCategoryValue,
} from '@pennyspring/api';

/** 查询页时间预设；近 3 月为默认范围。 */
export type QueryTimePreset =
  'thisMonth' | 'lastMonth' | 'last3Months' | 'thisYear' | 'custom';

/** 查询页筛选草稿；数组为空表示不限，金额保留用户输入的元文本。 */
export interface QueryUiFilter {
  preset: QueryTimePreset;
  customRange?: [Date, Date];
  categories: RecordTypeCategoryValue[];
  typeIds: number[];
  tagIds: number[];
  assetIds: number[];
  intoAssetIds: number[];
  minAmountText: string;
  maxAmountText: string;
  keyword: string;
}

export interface QueryTimeRange {
  startTime: number;
  endTime: number;
}

/** 条件 chip 文案解析所需的名字映射，缺失时回退为「已删除」提示。 */
export interface QueryFilterLookup {
  typeNameById: ReadonlyMap<number, string>;
  tagNameById: ReadonlyMap<number, string>;
  assetNameById: ReadonlyMap<number, string>;
}

export type QueryConditionTarget =
  | { kind: 'preset' }
  | { kind: 'category'; value: RecordTypeCategoryValue }
  | { kind: 'type'; value: number }
  | { kind: 'tag'; value: number }
  | { kind: 'asset'; value: number }
  | { kind: 'intoAsset'; value: number }
  | { kind: 'amount' }
  | { kind: 'keyword' };

/** 已生效条件 chip；移除时只撤销对应条件，返回新的筛选草稿。 */
export interface QueryConditionChip {
  key: string;
  labelText: string;
  target: QueryConditionTarget;
}

export type QueryFilterResult =
  { filter: RecordQueryFilter } | { error: string };

const CENTS_PER_YUAN = 100;
const RECENT_MONTH_COUNT = 3;

export const DEFAULT_QUERY_PRESET: QueryTimePreset = 'last3Months';

export const QUERY_TIME_PRESETS: ReadonlyArray<{
  value: QueryTimePreset;
  labelText: string;
}> = [
  { value: 'thisMonth', labelText: '本月' },
  { value: 'lastMonth', labelText: '上月' },
  { value: 'last3Months', labelText: '近3月' },
  { value: 'thisYear', labelText: '今年' },
  { value: 'custom', labelText: '自定义' },
];

export const QUERY_CATEGORY_OPTIONS: ReadonlyArray<{
  value: RecordTypeCategoryValue;
  labelText: string;
}> = [
  { value: RECORD_TYPE_CATEGORY.expense, labelText: '支出' },
  { value: RECORD_TYPE_CATEGORY.income, labelText: '收入' },
  { value: RECORD_TYPE_CATEGORY.transfer, labelText: '转账' },
];

const ALL_CATEGORIES: readonly RecordTypeCategoryValue[] =
  QUERY_CATEGORY_OPTIONS.map(option => option.value);

function startOfDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

function startOfNextDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + 1,
  ).getTime();
}

function createEmptyUiFilter(): QueryUiFilter {
  return {
    preset: DEFAULT_QUERY_PRESET,
    categories: [],
    typeIds: [],
    tagIds: [],
    assetIds: [],
    intoAssetIds: [],
    minAmountText: '',
    maxAmountText: '',
    keyword: '',
  };
}

/**
 * 初始筛选：传入入口月份时，当月用「本月」预设，其他月用覆盖该月的自定义区间；
 * 未传时默认近 3 月。
 */
export function createInitialUiFilter(
  initialMonth?: number,
  now: Date = new Date(),
): QueryUiFilter {
  const filter = createEmptyUiFilter();
  if (initialMonth === undefined) return filter;

  const month = new Date(initialMonth);
  if (Number.isNaN(month.getTime())) return filter;

  if (
    month.getFullYear() === now.getFullYear() &&
    month.getMonth() === now.getMonth()
  ) {
    return { ...filter, preset: 'thisMonth' };
  }

  return {
    ...filter,
    preset: 'custom',
    customRange: [
      new Date(month.getFullYear(), month.getMonth(), 1),
      new Date(month.getFullYear(), month.getMonth() + 1, 0),
    ],
  };
}

/**
 * 预设对应的半开时间区间 `[start, end)`；
 * 自定义区间把结束日加 1 天，保证结束当天包含在查询结果内。
 */
export function presetRange(
  preset: QueryTimePreset,
  customRange?: [Date, Date],
  now: Date = new Date(),
): QueryTimeRange {
  const year = now.getFullYear();
  const month = now.getMonth();

  switch (preset) {
    case 'thisMonth':
      return {
        startTime: new Date(year, month, 1).getTime(),
        endTime: new Date(year, month + 1, 1).getTime(),
      };
    case 'lastMonth':
      return {
        startTime: new Date(year, month - 1, 1).getTime(),
        endTime: new Date(year, month, 1).getTime(),
      };
    case 'thisYear':
      return {
        startTime: new Date(year, 0, 1).getTime(),
        endTime: new Date(year + 1, 0, 1).getTime(),
      };
    case 'custom':
      if (!customRange) {
        return presetRange(DEFAULT_QUERY_PRESET, undefined, now);
      }
      return {
        startTime: startOfDay(customRange[0]),
        endTime: startOfNextDay(customRange[1]),
      };
    case 'last3Months':
    default:
      return {
        startTime: new Date(year, month + 1 - RECENT_MONTH_COUNT, 1).getTime(),
        endTime: new Date(year, month + 1, 1).getTime(),
      };
  }
}

/** 三个分类全部选中等价于不限，统一归一为空数组。 */
function normalizeCategories(
  categories: readonly RecordTypeCategoryValue[],
): RecordTypeCategoryValue[] {
  const selected = ALL_CATEGORIES.filter(category =>
    categories.includes(category),
  );
  return selected.length === ALL_CATEGORIES.length ? [] : selected;
}

function toOptionalIds(ids: readonly number[]): number[] | undefined {
  return ids.length > 0 ? [...ids] : undefined;
}

interface ParsedAmount {
  cents?: number;
  error?: string;
}

function parseAmountText(text: string, labelText: string): ParsedAmount {
  const trimmed = text.trim();
  if (trimmed.length === 0) return {};

  const value = Number(trimmed);
  if (!Number.isFinite(value)) return { error: `${labelText}需为数字` };
  if (value < 0) return { error: '金额不能为负数' };
  return { cents: Math.round(value * CENTS_PER_YUAN) };
}

export interface QueryAmountRange {
  minFinalAmount?: number;
  maxFinalAmount?: number;
  error?: string;
}

/** 金额区间校验：元文本转分，空文本表示该侧不限。 */
export function parseAmountRange(
  minText: string,
  maxText: string,
): QueryAmountRange {
  const min = parseAmountText(minText, '最小金额');
  if (min.error) return { error: min.error };

  const max = parseAmountText(maxText, '最大金额');
  if (max.error) return { error: max.error };

  if (
    min.cents !== undefined &&
    max.cents !== undefined &&
    min.cents > max.cents
  ) {
    return { error: '最小金额不能大于最大金额' };
  }

  return { minFinalAmount: min.cents, maxFinalAmount: max.cents };
}

function validateTimeSelection(ui: QueryUiFilter): string | undefined {
  if (ui.preset !== 'custom') return undefined;

  const range = ui.customRange;
  if (!range) return '请选择自定义时间范围';
  if (Number.isNaN(range[0].getTime()) || Number.isNaN(range[1].getTime())) {
    return '日期格式无效';
  }
  if (startOfDay(range[0]) > startOfDay(range[1])) {
    return '开始日期不能晚于结束日期';
  }
  return undefined;
}

/** 草稿转查询条件；校验失败返回中文错误，不静默修正用户输入。 */
export function toRecordQueryFilter(
  ui: QueryUiFilter,
  now: Date = new Date(),
): QueryFilterResult {
  const timeError = validateTimeSelection(ui);
  if (timeError) return { error: timeError };

  const amountRange = parseAmountRange(ui.minAmountText, ui.maxAmountText);
  if (amountRange.error) return { error: amountRange.error };

  const timeRange = presetRange(ui.preset, ui.customRange, now);
  const categories = normalizeCategories(ui.categories);
  const keyword = ui.keyword.trim();

  return {
    filter: {
      startTime: timeRange.startTime,
      endTime: timeRange.endTime,
      categories: categories.length > 0 ? categories : undefined,
      typeIds: toOptionalIds(ui.typeIds),
      tagIds: toOptionalIds(ui.tagIds),
      assetIds: toOptionalIds(ui.assetIds),
      intoAssetIds: toOptionalIds(ui.intoAssetIds),
      minFinalAmount: amountRange.minFinalAmount,
      maxFinalAmount: amountRange.maxFinalAmount,
      keyword: keyword.length > 0 ? keyword : undefined,
    },
  };
}

export function presetLabel(preset: QueryTimePreset): string {
  return (
    QUERY_TIME_PRESETS.find(option => option.value === preset)?.labelText ??
    '自定义'
  );
}

function categoryLabel(category: RecordTypeCategoryValue): string {
  return (
    QUERY_CATEGORY_OPTIONS.find(option => option.value === category)
      ?.labelText ?? '分类'
  );
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/** 筛选条时间 chip 文案：预设用名称，自定义展示区间。 */
export function formatTimeRangeLabel(
  ui: QueryUiFilter,
  now: Date = new Date(),
): string {
  if (ui.preset !== 'custom') return presetLabel(ui.preset);
  if (!ui.customRange) return '自定义';

  const [start, end] = ui.customRange;
  const isSameYear =
    start.getFullYear() === now.getFullYear() &&
    end.getFullYear() === now.getFullYear();
  const format = (date: Date) =>
    isSameYear
      ? `${pad2(date.getMonth() + 1)}.${pad2(date.getDate())}`
      : `${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())}`;
  return `${format(start)} – ${format(end)}`;
}

/** 分类 chip 文案：未选为「分类」，多选展示数量。 */
export function formatCategorySummary(
  categories: readonly RecordTypeCategoryValue[],
): string {
  const selected = normalizeCategories(categories);
  if (selected.length === 0) return '分类';
  if (selected.length === 1) return categoryLabel(selected[0]);
  return `分类 · ${selected.length}`;
}

/** 生效条件数：时间非默认计 1，其余按已选值逐个计数。 */
export function countActiveConditions(ui: QueryUiFilter): number {
  let count = ui.preset === DEFAULT_QUERY_PRESET ? 0 : 1;
  count += normalizeCategories(ui.categories).length;
  count += ui.typeIds.length;
  count += ui.tagIds.length;
  count += ui.assetIds.length;
  count += ui.intoAssetIds.length;
  if (ui.minAmountText.trim() || ui.maxAmountText.trim()) count += 1;
  if (ui.keyword.trim()) count += 1;
  return count;
}

/** 已生效条件 chips：可逐个移除，标签与转入资产同样作为独立条件展示。 */
export function buildConditionChips(
  ui: QueryUiFilter,
  lookup: QueryFilterLookup,
): QueryConditionChip[] {
  const chips: QueryConditionChip[] = [];

  if (ui.preset !== DEFAULT_QUERY_PRESET) {
    chips.push({
      key: 'preset',
      labelText: `时间：${formatTimeRangeLabel(ui)}`,
      target: { kind: 'preset' },
    });
  }

  for (const category of normalizeCategories(ui.categories)) {
    chips.push({
      key: `category-${category}`,
      labelText: `分类：${categoryLabel(category)}`,
      target: { kind: 'category', value: category },
    });
  }
  for (const typeId of ui.typeIds) {
    chips.push({
      key: `type-${typeId}`,
      labelText: `类型：${lookup.typeNameById.get(typeId) ?? '已删除类型'}`,
      target: { kind: 'type', value: typeId },
    });
  }
  for (const tagId of ui.tagIds) {
    chips.push({
      key: `tag-${tagId}`,
      labelText: `#${lookup.tagNameById.get(tagId) ?? '已删除标签'}`,
      target: { kind: 'tag', value: tagId },
    });
  }
  for (const assetId of ui.assetIds) {
    chips.push({
      key: `asset-${assetId}`,
      labelText: `资产：${lookup.assetNameById.get(assetId) ?? '已删除资产'}`,
      target: { kind: 'asset', value: assetId },
    });
  }
  for (const intoAssetId of ui.intoAssetIds) {
    chips.push({
      key: `into-asset-${intoAssetId}`,
      labelText: `转入：${lookup.assetNameById.get(intoAssetId) ?? '已删除资产'}`,
      target: { kind: 'intoAsset', value: intoAssetId },
    });
  }

  const minText = ui.minAmountText.trim();
  const maxText = ui.maxAmountText.trim();
  if (minText || maxText) {
    const minPart = minText ? `≥¥${minText}` : '≥¥0';
    const maxPart = maxText ? ` ≤¥${maxText}` : '';
    chips.push({
      key: 'amount',
      labelText: `金额：${minPart}${maxPart}`,
      target: { kind: 'amount' },
    });
  }

  const keyword = ui.keyword.trim();
  if (keyword) {
    chips.push({
      key: 'keyword',
      labelText: `关键词：${keyword}`,
      target: { kind: 'keyword' },
    });
  }

  return chips;
}

export function removeQueryCondition(
  ui: QueryUiFilter,
  target: QueryConditionTarget,
): QueryUiFilter {
  switch (target.kind) {
    case 'preset':
      return { ...ui, preset: DEFAULT_QUERY_PRESET, customRange: undefined };
    case 'category':
      return {
        ...ui,
        categories: ui.categories.filter(value => value !== target.value),
      };
    case 'type':
      return {
        ...ui,
        typeIds: ui.typeIds.filter(value => value !== target.value),
      };
    case 'tag':
      return {
        ...ui,
        tagIds: ui.tagIds.filter(value => value !== target.value),
      };
    case 'asset':
      return {
        ...ui,
        assetIds: ui.assetIds.filter(value => value !== target.value),
      };
    case 'intoAsset':
      return {
        ...ui,
        intoAssetIds: ui.intoAssetIds.filter(value => value !== target.value),
      };
    case 'amount':
      return { ...ui, minAmountText: '', maxAmountText: '' };
    case 'keyword':
      return { ...ui, keyword: '' };
  }
}

/**
 * 图例下钻：把维度条件追加进已应用筛选；同值不重复追加。
 * 只接受类型 / 标签 / 资产 / 转入资产，其余条件不参与下钻。
 */
export function addQueryCondition(
  ui: QueryUiFilter,
  target: QueryConditionTarget,
): QueryUiFilter {
  switch (target.kind) {
    case 'type':
      return ui.typeIds.includes(target.value)
        ? ui
        : { ...ui, typeIds: [...ui.typeIds, target.value] };
    case 'tag':
      return ui.tagIds.includes(target.value)
        ? ui
        : { ...ui, tagIds: [...ui.tagIds, target.value] };
    case 'asset':
      return ui.assetIds.includes(target.value)
        ? ui
        : { ...ui, assetIds: [...ui.assetIds, target.value] };
    case 'intoAsset':
      return ui.intoAssetIds.includes(target.value)
        ? ui
        : { ...ui, intoAssetIds: [...ui.intoAssetIds, target.value] };
    default:
      return ui;
  }
}
