import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'node:path';

import {
  ASSET_CLASSIFICATION,
  ASSET_TYPE,
  RECORD_TYPE_CATEGORY,
  REIMBURSABLE,
} from '../src/constants';
import { schema } from '../src/db';
import { records } from '../src/schema';
import {
  createAsset,
  createBook,
  createRecord,
  createRecords,
  createTag,
  getAllTypes,
  getRecordStats,
} from '../src/services';
import type { RecordScopeStats, TypeRow } from '../src/services';
import type { Database as AppDatabase } from '../src/types';

const MIGRATIONS_FOLDER = path.resolve(__dirname, '../drizzle');
const HOUR = 60 * 60 * 1000;
const BEIJING_OFFSET_MINUTES = -480;
const FULL_RANGE = {
  startTime: beijingTime(2026, 0, 1),
  endTime: beijingTime(2026, 2, 1),
};
const MARCH_RANGE = {
  startTime: beijingTime(2026, 2, 1),
  endTime: beijingTime(2026, 3, 1),
};

function beijingTime(
  year: number,
  monthIndex: number,
  day: number,
  hour = 0,
  minute = 0,
): number {
  return Date.UTC(year, monthIndex, day, hour, minute) - 8 * HOUR;
}

function createTestDatabase(): AppDatabase {
  const connection = new Database(':memory:');
  const db = drizzle(connection, { schema });
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  // better-sqlite3 的事务是同步的，这里把事务回调直接交给同一个 db，保持 service 的异步契约。
  const patched = db as unknown as {
    transaction: (fn: (tx: unknown) => Promise<unknown>) => Promise<unknown>;
  };
  patched.transaction = fn => fn(db);
  return db as unknown as AppDatabase;
}

function requireType(
  allTypes: TypeRow[],
  name: string,
  category: TypeRow['typeCategory'],
): TypeRow {
  const type = allTypes.find(
    item => item.name === name && item.typeCategory === category,
  );
  if (!type) throw new Error(`missing seeded type: ${name}`);
  return type;
}

function emptyScope(): RecordScopeStats {
  return {
    total: 0,
    count: 0,
    types: [],
    tags: [],
    assets: { out: [], in: [] },
    trend: { day: [], week: [], month: [] },
  };
}

async function seedStatsBook(db: AppDatabase) {
  const book = await createBook(db, { name: '统计账本' });
  const allTypes = await getAllTypes(db, book.id);
  const mealType = requireType(allTypes, '三餐', RECORD_TYPE_CATEGORY.expense);
  const lateSnackType = requireType(
    allTypes,
    '夜宵',
    RECORD_TYPE_CATEGORY.expense,
  );
  const fruitType = requireType(allTypes, '水果', RECORD_TYPE_CATEGORY.expense);
  const otherType = requireType(allTypes, '其他', RECORD_TYPE_CATEGORY.expense);
  const salaryType = requireType(allTypes, '薪资', RECORD_TYPE_CATEGORY.income);
  const transferType = requireType(
    allTypes,
    '帐户互转',
    RECORD_TYPE_CATEGORY.transfer,
  );

  const bankAsset = await createAsset(db, {
    booksId: book.id,
    name: '招商银行储蓄卡',
    balance: 1_000_000,
    type: ASSET_TYPE.capitalAccount,
    classification: ASSET_CLASSIFICATION.debitCard,
  });
  const cashAsset = await createAsset(db, {
    booksId: book.id,
    name: '现金账户',
    balance: 0,
    type: ASSET_TYPE.capitalAccount,
    classification: ASSET_CLASSIFICATION.cash,
  });

  const travelTag = await createTag(db, {
    booksId: book.id,
    name: '旅行',
    icon: 'Airplane',
  });
  const workTag = await createTag(db, {
    booksId: book.id,
    name: '工作',
    icon: 'Briefcase',
  });
  const familyTag = await createTag(db, {
    booksId: book.id,
    name: '家庭',
    icon: 'House',
  });

  // 2026-01-10 周六，跨日 / 跨周 / 跨月边界统一按 UTC+8 本地时间构造。
  await createRecord(db, {
    typeId: mealType.id,
    assetId: bankAsset.id,
    booksId: book.id,
    amount: 10_000,
    charge: 100,
    remark: '火锅晚餐',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: beijingTime(2026, 0, 10, 10),
    tagIds: [travelTag.id, workTag.id],
  });
  await createRecord(db, {
    typeId: lateSnackType.id,
    assetId: cashAsset.id,
    booksId: book.id,
    amount: 2_000,
    remark: '夜宵烧烤',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: beijingTime(2026, 0, 10, 11),
    tagIds: [travelTag.id],
  });
  await createRecord(db, {
    typeId: fruitType.id,
    assetId: bankAsset.id,
    booksId: book.id,
    amount: 3_000,
    remark: '苹果',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: beijingTime(2026, 0, 10, 12),
  });
  await createRecord(db, {
    typeId: otherType.id,
    booksId: book.id,
    amount: 800,
    remark: '无资产',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: beijingTime(2026, 0, 11, 23, 30),
  });
  await createRecord(db, {
    typeId: mealType.id,
    assetId: bankAsset.id,
    booksId: book.id,
    amount: 500,
    remark: '跨日早餐',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: beijingTime(2026, 0, 12, 0, 30),
    tagIds: [familyTag.id],
  });
  await createRecord(db, {
    typeId: fruitType.id,
    assetId: bankAsset.id,
    booksId: book.id,
    amount: 700,
    remark: '跨月水果',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: beijingTime(2026, 1, 1, 0, 30),
  });
  await createRecord(db, {
    typeId: salaryType.id,
    assetId: bankAsset.id,
    booksId: book.id,
    amount: 50_000,
    remark: '一月工资',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: beijingTime(2026, 0, 10, 13),
    tagIds: [workTag.id],
  });
  await createRecord(db, {
    typeId: transferType.id,
    assetId: bankAsset.id,
    intoAssetId: cashAsset.id,
    booksId: book.id,
    amount: 20_000,
    charge: 500,
    remark: '取现',
    recordTime: beijingTime(2026, 0, 10, 14),
  });
  // 历史数据允许转账资产为 0；直接入库模拟旧数据，验证未关联资产归组。
  await db
    .insert(records)
    .values({
      typeId: transferType.id,
      assetId: 0,
      intoAssetId: 0,
      booksId: book.id,
      amount: 1_000,
      finalAmount: 100,
      charge: 100,
      remark: '历史转账',
      recordTime: beijingTime(2026, 0, 10, 15),
    })
    .run();
  // 零手续费转账：finalAmount 为 0，统计仍应按本金计入。
  await createRecord(db, {
    typeId: transferType.id,
    assetId: cashAsset.id,
    intoAssetId: bankAsset.id,
    booksId: book.id,
    amount: 5_000,
    remark: '零手续费转账',
    recordTime: beijingTime(2026, 0, 13, 9),
  });

  const otherBook = await createBook(db, { name: '其他账本' });
  const otherBookTypes = await getAllTypes(db, otherBook.id);
  const otherBookMealType = requireType(
    otherBookTypes,
    '三餐',
    RECORD_TYPE_CATEGORY.expense,
  );
  await createRecord(db, {
    typeId: otherBookMealType.id,
    booksId: otherBook.id,
    amount: 999,
    remark: '另一账本',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: beijingTime(2026, 0, 10, 10),
  });

  return {
    book,
    otherBook,
    mealType,
    lateSnackType,
    fruitType,
    otherType,
    transferType,
    bankAsset,
    cashAsset,
    travelTag,
    workTag,
    familyTag,
  };
}

describe('record-query-stats', () => {
  it('separates expense, income and transfer totals', async () => {
    const db = createTestDatabase();
    const seed = await seedStatsBook(db);

    const stats = await getRecordStats(db, seed.book.id, {
      filter: FULL_RANGE,
      timeZoneOffsetMinutes: BEIJING_OFFSET_MINUTES,
    });

    expect(stats.expense.total).toBe(17_100);
    expect(stats.expense.count).toBe(6);
    expect(stats.income.total).toBe(50_000);
    expect(stats.income.count).toBe(1);
    // 转账按本金统计：20_000 + 1_000（历史数据）+ 5_000（零手续费）。
    expect(stats.transfer.total).toBe(26_000);
    expect(stats.transfer.count).toBe(3);
    expect(stats.transfer.types).toEqual([
      {
        key: String(seed.transferType.id),
        name: '帐户互转',
        amount: 26_000,
        count: 3,
      },
    ]);
    expect(stats.transfer.tags).toEqual([
      { key: 'untagged', name: '未打标签', amount: 26_000, count: 3 },
    ]);
    expect(stats.expense.total + stats.income.total).toBe(67_100);
  });

  it('counts each tag for multi-tag records without duplicating amounts', async () => {
    const db = createTestDatabase();
    const seed = await seedStatsBook(db);

    const stats = await getRecordStats(db, seed.book.id, {
      filter: FULL_RANGE,
      timeZoneOffsetMinutes: BEIJING_OFFSET_MINUTES,
    });

    expect(stats.expense.types).toEqual([
      {
        key: String(seed.mealType.id),
        name: '三餐',
        amount: 10_600,
        count: 2,
      },
      {
        key: String(seed.fruitType.id),
        name: '水果',
        amount: 3_700,
        count: 2,
      },
      {
        key: String(seed.lateSnackType.id),
        name: '夜宵',
        amount: 2_000,
        count: 1,
      },
      {
        key: String(seed.otherType.id),
        name: '其他',
        amount: 800,
        count: 1,
      },
    ]);
    expect(stats.expense.tags).toEqual([
      {
        key: String(seed.travelTag.id),
        name: '旅行',
        amount: 12_100,
        count: 2,
      },
      {
        key: String(seed.workTag.id),
        name: '工作',
        amount: 10_100,
        count: 1,
      },
      { key: 'untagged', name: '未打标签', amount: 4_500, count: 3 },
      {
        key: String(seed.familyTag.id),
        name: '家庭',
        amount: 500,
        count: 1,
      },
    ]);
  });

  it('groups transfer assets by source and destination', async () => {
    const db = createTestDatabase();
    const seed = await seedStatsBook(db);

    const stats = await getRecordStats(db, seed.book.id, {
      filter: FULL_RANGE,
      timeZoneOffsetMinutes: BEIJING_OFFSET_MINUTES,
    });

    expect(stats.transfer.assets.out).toEqual([
      {
        key: String(seed.bankAsset.id),
        name: '招商银行储蓄卡',
        amount: 20_000,
        count: 1,
      },
      {
        key: String(seed.cashAsset.id),
        name: '现金账户',
        amount: 5_000,
        count: 1,
      },
      { key: 'unassigned', name: '未关联资产', amount: 1_000, count: 1 },
    ]);
    expect(stats.transfer.assets.in).toEqual([
      {
        key: String(seed.cashAsset.id),
        name: '现金账户',
        amount: 20_000,
        count: 1,
      },
      {
        key: String(seed.bankAsset.id),
        name: '招商银行储蓄卡',
        amount: 5_000,
        count: 1,
      },
      { key: 'unassigned', name: '未关联资产', amount: 1_000, count: 1 },
    ]);
    expect(stats.expense.assets.out).toEqual([
      {
        key: String(seed.bankAsset.id),
        name: '招商银行储蓄卡',
        amount: 14_300,
        count: 4,
      },
      {
        key: String(seed.cashAsset.id),
        name: '现金账户',
        amount: 2_000,
        count: 1,
      },
      { key: 'unassigned', name: '未关联资产', amount: 800, count: 1 },
    ]);
    expect(stats.expense.assets.in).toEqual([
      { key: 'unassigned', name: '未关联资产', amount: 17_100, count: 6 },
    ]);
  });

  it('buckets trend by day, week and month with client offset', async () => {
    const db = createTestDatabase();
    const seed = await seedStatsBook(db);

    const stats = await getRecordStats(db, seed.book.id, {
      filter: FULL_RANGE,
      timeZoneOffsetMinutes: BEIJING_OFFSET_MINUTES,
    });

    expect(stats.expense.trend.day).toEqual([
      { key: '2026-01-10', amount: 15_100, count: 3 },
      { key: '2026-01-11', amount: 800, count: 1 },
      { key: '2026-01-12', amount: 500, count: 1 },
      { key: '2026-02-01', amount: 700, count: 1 },
    ]);
    expect(stats.expense.trend.week).toEqual([
      { key: '2026-01-05', amount: 15_900, count: 4 },
      { key: '2026-01-12', amount: 500, count: 1 },
      { key: '2026-01-26', amount: 700, count: 1 },
    ]);
    expect(stats.expense.trend.month).toEqual([
      { key: '2026-01', amount: 16_400, count: 5 },
      { key: '2026-02', amount: 700, count: 1 },
    ]);
    expect(stats.income.trend.month).toEqual([
      { key: '2026-01', amount: 50_000, count: 1 },
    ]);
    expect(stats.transfer.trend.day).toEqual([
      { key: '2026-01-10', amount: 21_000, count: 2 },
      { key: '2026-01-13', amount: 5_000, count: 1 },
    ]);
    expect(stats.transfer.trend.week).toEqual([
      { key: '2026-01-05', amount: 21_000, count: 2 },
      { key: '2026-01-12', amount: 5_000, count: 1 },
    ]);
    expect(stats.transfer.trend.month).toEqual([
      { key: '2026-01', amount: 26_000, count: 3 },
    ]);
  });

  it('applies the same filter to stats', async () => {
    const db = createTestDatabase();
    const seed = await seedStatsBook(db);

    const filtered = await getRecordStats(db, seed.book.id, {
      filter: {
        startTime: beijingTime(2026, 0, 10),
        endTime: beijingTime(2026, 0, 11),
        categories: [RECORD_TYPE_CATEGORY.expense],
        typeIds: [seed.mealType.id],
        tagIds: [seed.travelTag.id],
        minFinalAmount: 10_000,
        keyword: '火锅',
      },
      timeZoneOffsetMinutes: BEIJING_OFFSET_MINUTES,
    });
    const timeOnly = await getRecordStats(db, seed.book.id, {
      filter: {
        startTime: beijingTime(2026, 0, 11),
        endTime: beijingTime(2026, 0, 12),
      },
      timeZoneOffsetMinutes: BEIJING_OFFSET_MINUTES,
    });

    expect(filtered.expense.total).toBe(10_100);
    expect(filtered.expense.count).toBe(1);
    expect(filtered.expense.types).toEqual([
      {
        key: String(seed.mealType.id),
        name: '三餐',
        amount: 10_100,
        count: 1,
      },
    ]);
    expect(filtered.income).toEqual(emptyScope());
    expect(filtered.transfer).toEqual(emptyScope());

    expect(timeOnly.expense.total).toBe(800);
    expect(timeOnly.expense.count).toBe(1);
    expect(timeOnly.income.count).toBe(0);
    expect(timeOnly.transfer.count).toBe(0);
  });

  it('returns zeroed scopes when no records match', async () => {
    const db = createTestDatabase();
    const seed = await seedStatsBook(db);

    const stats = await getRecordStats(db, seed.book.id, {
      filter: { ...FULL_RANGE, keyword: '不存在的关键词' },
      timeZoneOffsetMinutes: BEIJING_OFFSET_MINUTES,
    });

    expect(stats).toEqual({
      expense: emptyScope(),
      income: emptyScope(),
      transfer: emptyScope(),
    });
  });

  it('aggregates all matching records regardless of query paging', async () => {
    const db = createTestDatabase();
    const seed = await seedStatsBook(db);
    const APRIL_RANGE = {
      startTime: beijingTime(2026, 3, 1),
      endTime: beijingTime(2026, 4, 1),
    };
    await createRecords(
      db,
      Array.from({ length: 55 }, (_, index) => ({
        typeId: seed.mealType.id,
        booksId: seed.book.id,
        amount: 100,
        reimbursable: REIMBURSABLE.notReimbursable,
        recordTime: beijingTime(2026, 3, 1) + index * 1000,
      })),
    );

    const stats = await getRecordStats(db, seed.book.id, {
      filter: APRIL_RANGE,
      timeZoneOffsetMinutes: BEIJING_OFFSET_MINUTES,
    });

    expect(stats.expense.count).toBe(55);
    expect(stats.expense.total).toBe(5_500);
    expect(stats.expense.trend.day).toEqual([
      { key: '2026-04-01', amount: 5_500, count: 55 },
    ]);
  });

  it('sorts dimension stats by amount, count then key', async () => {
    const db = createTestDatabase();
    const seed = await seedStatsBook(db);

    await createRecord(db, {
      typeId: seed.mealType.id,
      booksId: seed.book.id,
      amount: 1_000,
      reimbursable: REIMBURSABLE.notReimbursable,
      recordTime: beijingTime(2026, 2, 2, 10),
      tagIds: [seed.travelTag.id],
    });
    await createRecord(db, {
      typeId: seed.mealType.id,
      booksId: seed.book.id,
      amount: 1_000,
      reimbursable: REIMBURSABLE.notReimbursable,
      recordTime: beijingTime(2026, 2, 2, 11),
      tagIds: [seed.travelTag.id],
    });
    await createRecord(db, {
      typeId: seed.lateSnackType.id,
      booksId: seed.book.id,
      amount: 2_000,
      reimbursable: REIMBURSABLE.notReimbursable,
      recordTime: beijingTime(2026, 2, 2, 12),
      tagIds: [seed.workTag.id],
    });
    await createRecord(db, {
      typeId: seed.fruitType.id,
      booksId: seed.book.id,
      amount: 2_000,
      reimbursable: REIMBURSABLE.notReimbursable,
      recordTime: beijingTime(2026, 2, 2, 13),
      tagIds: [seed.familyTag.id],
    });

    const stats = await getRecordStats(db, seed.book.id, {
      filter: MARCH_RANGE,
      timeZoneOffsetMinutes: BEIJING_OFFSET_MINUTES,
    });

    const [firstType, secondType, thirdType] = stats.expense.types;
    expect(firstType).toEqual({
      key: String(seed.mealType.id),
      name: '三餐',
      amount: 2_000,
      count: 2,
    });
    expect([secondType?.key, thirdType?.key]).toEqual(
      [String(seed.lateSnackType.id), String(seed.fruitType.id)].sort(),
    );
    expect(secondType?.count).toBe(1);
    expect(thirdType?.count).toBe(1);

    const [firstTag, secondTag, thirdTag] = stats.expense.tags;
    expect(firstTag).toEqual({
      key: String(seed.travelTag.id),
      name: '旅行',
      amount: 2_000,
      count: 2,
    });
    expect([secondTag?.key, thirdTag?.key]).toEqual(
      [String(seed.workTag.id), String(seed.familyTag.id)].sort(),
    );
    expect(secondTag?.count).toBe(1);
    expect(thirdTag?.count).toBe(1);
  });

  it('throws Chinese error for invalid timezone offset', async () => {
    const db = createTestDatabase();
    const seed = await seedStatsBook(db);

    await expect(
      getRecordStats(db, seed.book.id, {
        filter: FULL_RANGE,
        timeZoneOffsetMinutes: 900,
      }),
    ).rejects.toThrow('时区偏移必须是 -840 到 840 之间的整数');
    await expect(
      getRecordStats(db, seed.book.id, {
        filter: FULL_RANGE,
        timeZoneOffsetMinutes: -900,
      }),
    ).rejects.toThrow('时区偏移必须是 -840 到 840 之间的整数');
    await expect(
      getRecordStats(db, seed.book.id, {
        filter: FULL_RANGE,
        timeZoneOffsetMinutes: 1.5,
      }),
    ).rejects.toThrow('时区偏移必须是 -840 到 840 之间的整数');
  });

  it('only counts records from the requested book', async () => {
    const db = createTestDatabase();
    const seed = await seedStatsBook(db);

    const otherBookStats = await getRecordStats(db, seed.otherBook.id, {
      filter: FULL_RANGE,
      timeZoneOffsetMinutes: BEIJING_OFFSET_MINUTES,
    });
    const mainBookStats = await getRecordStats(db, seed.book.id, {
      filter: FULL_RANGE,
      timeZoneOffsetMinutes: BEIJING_OFFSET_MINUTES,
    });

    expect(otherBookStats.expense.total).toBe(999);
    expect(otherBookStats.expense.count).toBe(1);
    expect(otherBookStats.income.count).toBe(0);
    expect(otherBookStats.transfer.count).toBe(0);
    expect(mainBookStats.expense.total).toBe(17_100);
  });
});
