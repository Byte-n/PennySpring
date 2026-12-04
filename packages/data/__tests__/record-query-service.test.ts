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
import {
  createAsset,
  createBook,
  createRecord,
  createTag,
  getAllTypes,
  getRecordQuery,
} from '../src/services';
import type { RecordQueryResult, TypeRow } from '../src/services';
import type { Database as AppDatabase } from '../src/types';

const MIGRATIONS_FOLDER = path.resolve(__dirname, '../drizzle');
const HOUR = 60 * 60 * 1000;
const DAY1 = Date.UTC(2026, 0, 10);
const DAY2 = DAY1 + 24 * HOUR;
const RANGE_START = DAY1;
const RANGE_END = DAY1 + 2 * 24 * HOUR;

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

function getRowIds(result: RecordQueryResult): number[] {
  return result.rows.map(row => row.record.id);
}

async function seedQueryBook(db: AppDatabase) {
  const book = await createBook(db, { name: '查询账本' });
  const allTypes = await getAllTypes(db, book.id);
  const mealType = requireType(allTypes, '三餐', RECORD_TYPE_CATEGORY.expense);
  const lateSnackType = requireType(
    allTypes,
    '夜宵',
    RECORD_TYPE_CATEGORY.expense,
  );
  const fruitType = requireType(allTypes, '水果', RECORD_TYPE_CATEGORY.expense);
  const otherExpenseType = requireType(
    allTypes,
    '其他',
    RECORD_TYPE_CATEGORY.expense,
  );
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

  const dinner = await createRecord(db, {
    typeId: mealType.id,
    assetId: bankAsset.id,
    booksId: book.id,
    amount: 10_000,
    charge: 100,
    remark: '火锅晚餐',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: DAY1 + 10 * HOUR,
    tagIds: [travelTag.id, workTag.id],
  });
  const lateSnack = await createRecord(db, {
    typeId: lateSnackType.id,
    assetId: cashAsset.id,
    booksId: book.id,
    amount: 2_000,
    remark: '夜宵烧烤',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: DAY1 + 11 * HOUR,
    tagIds: [travelTag.id],
  });
  const fruit = await createRecord(db, {
    typeId: fruitType.id,
    assetId: bankAsset.id,
    booksId: book.id,
    amount: 3_000,
    remark: '苹果',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: DAY1 + 12 * HOUR,
  });
  const salary = await createRecord(db, {
    typeId: salaryType.id,
    assetId: bankAsset.id,
    booksId: book.id,
    amount: 50_000,
    remark: '一月工资',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: DAY1 + 13 * HOUR,
    tagIds: [workTag.id],
  });
  const transfer = await createRecord(db, {
    typeId: transferType.id,
    assetId: bankAsset.id,
    intoAssetId: cashAsset.id,
    booksId: book.id,
    amount: 20_000,
    charge: 500,
    remark: '取现',
    recordTime: DAY1 + 14 * HOUR,
  });
  const unassigned = await createRecord(db, {
    typeId: otherExpenseType.id,
    booksId: book.id,
    amount: 800,
    remark: '无资产',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: DAY1 + 15 * HOUR,
  });
  const breakfast = await createRecord(db, {
    typeId: mealType.id,
    assetId: bankAsset.id,
    booksId: book.id,
    amount: 1_000,
    remark: '早餐',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: DAY2 + 9 * HOUR,
    tagIds: [familyTag.id],
  });
  const lunch = await createRecord(db, {
    typeId: fruitType.id,
    assetId: cashAsset.id,
    booksId: book.id,
    amount: 1_500,
    remark: '午餐',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: DAY2 + 9 * HOUR,
  });

  const otherBook = await createBook(db, { name: '其他账本' });
  const otherBookTypes = await getAllTypes(db, otherBook.id);
  const otherMealType = requireType(
    otherBookTypes,
    '三餐',
    RECORD_TYPE_CATEGORY.expense,
  );
  const otherBookRecord = await createRecord(db, {
    typeId: otherMealType.id,
    booksId: otherBook.id,
    amount: 999,
    remark: '另一账本',
    reimbursable: REIMBURSABLE.notReimbursable,
    recordTime: DAY1 + 10 * HOUR,
  });

  return {
    book,
    otherBook,
    otherBookRecord,
    mealType,
    otherExpenseType,
    bankAsset,
    cashAsset,
    travelTag,
    workTag,
    dinner,
    lateSnack,
    fruit,
    salary,
    transfer,
    unassigned,
    breakfast,
    lunch,
  };
}

const FULL_RANGE = { startTime: RANGE_START, endTime: RANGE_END };

describe('record-query-service', () => {
  it('returns records inside a half-open time range', async () => {
    const db = createTestDatabase();
    const seed = await seedQueryBook(db);

    const startInclusive = await getRecordQuery(db, seed.book.id, {
      startTime: DAY1 + 10 * HOUR,
      endTime: DAY1 + 11 * HOUR,
    });
    const endExclusive = await getRecordQuery(db, seed.book.id, {
      startTime: DAY1 + 11 * HOUR,
      endTime: DAY1 + 12 * HOUR,
    });

    expect(getRowIds(startInclusive)).toEqual([seed.dinner.id]);
    expect(startInclusive.total).toBe(1);
    expect(getRowIds(endExclusive)).toEqual([seed.lateSnack.id]);
    expect(endExclusive.total).toBe(1);
  });

  it('filters by category and leaf type', async () => {
    const db = createTestDatabase();
    const seed = await seedQueryBook(db);

    const expenseOnly = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      categories: [RECORD_TYPE_CATEGORY.expense],
    });
    const mealOnly = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      typeIds: [seed.mealType.id],
    });
    const incomeAndMeal = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      categories: [RECORD_TYPE_CATEGORY.income],
      typeIds: [seed.mealType.id],
    });

    expect(expenseOnly.total).toBe(6);
    expect(getRowIds(mealOnly)).toEqual([seed.breakfast.id, seed.dinner.id]);
    expect(incomeAndMeal).toEqual({ rows: [], total: 0 });
  });

  it('filters by tags without duplicating multi-tag records', async () => {
    const db = createTestDatabase();
    const seed = await seedQueryBook(db);

    const travelOnly = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      tagIds: [seed.travelTag.id],
    });
    const anyTag = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      tagIds: [seed.travelTag.id, seed.workTag.id],
    });

    expect(getRowIds(travelOnly)).toEqual([seed.lateSnack.id, seed.dinner.id]);
    expect(travelOnly.total).toBe(2);
    expect(getRowIds(anyTag)).toEqual([
      seed.salary.id,
      seed.lateSnack.id,
      seed.dinner.id,
    ]);
    expect(anyTag.total).toBe(3);
  });

  it('keeps tag filtering pagination stable', async () => {
    const db = createTestDatabase();
    const seed = await seedQueryBook(db);
    const filter = {
      ...FULL_RANGE,
      tagIds: [seed.travelTag.id, seed.workTag.id],
    };

    const firstPage = await getRecordQuery(db, seed.book.id, filter, {
      limit: 1,
      offset: 0,
    });
    const secondPage = await getRecordQuery(db, seed.book.id, filter, {
      limit: 1,
      offset: 1,
    });
    const thirdPage = await getRecordQuery(db, seed.book.id, filter, {
      limit: 1,
      offset: 2,
    });

    expect(getRowIds(firstPage)).toEqual([seed.salary.id]);
    expect(getRowIds(secondPage)).toEqual([seed.lateSnack.id]);
    expect(getRowIds(thirdPage)).toEqual([seed.dinner.id]);
    expect(firstPage.total).toBe(3);
    expect(secondPage.total).toBe(3);
    expect(thirdPage.total).toBe(3);
  });

  it('filters by transfer source and destination assets', async () => {
    const db = createTestDatabase();
    const seed = await seedQueryBook(db);

    const cashOut = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      assetIds: [seed.cashAsset.id],
    });
    const cashIn = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      intoAssetIds: [seed.cashAsset.id],
    });
    const bankOutCashIn = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      assetIds: [seed.bankAsset.id],
      intoAssetIds: [seed.cashAsset.id],
    });

    expect(getRowIds(cashOut)).toEqual([seed.lunch.id, seed.lateSnack.id]);
    expect(cashOut.total).toBe(2);
    expect(getRowIds(cashIn)).toEqual([seed.transfer.id]);
    expect(cashIn.total).toBe(1);
    expect(getRowIds(bankOutCashIn)).toEqual([seed.transfer.id]);
  });

  it('filters final amount with inclusive boundaries', async () => {
    const db = createTestDatabase();
    const seed = await seedQueryBook(db);

    const between = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      minFinalAmount: 3_000,
      maxFinalAmount: 10_100,
    });
    const upTo = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      maxFinalAmount: 2_000,
    });

    expect(getRowIds(between)).toEqual([seed.fruit.id, seed.dinner.id]);
    expect(between.total).toBe(2);
    expect(getRowIds(upTo)).toEqual([
      seed.lunch.id,
      seed.breakfast.id,
      seed.unassigned.id,
      seed.transfer.id,
      seed.lateSnack.id,
    ]);
    expect(upTo.total).toBe(5);
  });

  it('matches keyword against remark, type name and asset names', async () => {
    const db = createTestDatabase();
    const seed = await seedQueryBook(db);

    const byRemark = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      keyword: '火锅',
    });
    const byTrimmedRemark = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      keyword: '  火锅晚餐  ',
    });
    const byTypeName = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      keyword: '三餐',
    });
    const byOutAssetName = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      keyword: '招商',
    });
    const byAnyAssetName = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      keyword: '现金',
    });

    expect(getRowIds(byRemark)).toEqual([seed.dinner.id]);
    expect(getRowIds(byTrimmedRemark)).toEqual([seed.dinner.id]);
    expect(getRowIds(byTypeName)).toEqual([seed.breakfast.id, seed.dinner.id]);
    expect(byOutAssetName.total).toBe(5);
    expect(getRowIds(byAnyAssetName)).toEqual([
      seed.lunch.id,
      seed.transfer.id,
      seed.lateSnack.id,
    ]);
  });

  it('returns joined row fields and empty asset names when unassigned', async () => {
    const db = createTestDatabase();
    const seed = await seedQueryBook(db);

    const unassigned = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      keyword: '无资产',
    });
    const transfer = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      keyword: '取现',
    });
    const tagged = await getRecordQuery(db, seed.book.id, {
      ...FULL_RANGE,
      keyword: '火锅晚餐',
    });

    expect(unassigned.rows[0]).toEqual({
      record: { id: seed.unassigned.id },
      recordTime: DAY1 + 15 * HOUR,
      finalAmount: 800,
      category: RECORD_TYPE_CATEGORY.expense,
      typeId: seed.otherExpenseType.id,
      typeName: '其他',
      iconValue: seed.otherExpenseType.icon,
      assetId: 0,
      assetName: '',
      intoAssetId: 0,
      intoAssetName: '',
      tags: [],
    });
    expect(transfer.rows[0]).toEqual(
      expect.objectContaining({
        assetName: '招商银行储蓄卡',
        intoAssetName: '现金账户',
        finalAmount: 500,
      }),
    );
    expect(tagged.rows[0]?.tags.map(tag => tag.id).sort()).toEqual(
      [seed.travelTag.id, seed.workTag.id].sort(),
    );
  });

  it('paginates in descending time then id order without duplicates', async () => {
    const db = createTestDatabase();
    const seed = await seedQueryBook(db);
    const expectedIds = [
      seed.lunch.id,
      seed.breakfast.id,
      seed.unassigned.id,
      seed.transfer.id,
      seed.salary.id,
      seed.fruit.id,
      seed.lateSnack.id,
      seed.dinner.id,
    ];

    const first = await getRecordQuery(db, seed.book.id, FULL_RANGE, {
      limit: 2,
      offset: 0,
    });
    const second = await getRecordQuery(db, seed.book.id, FULL_RANGE, {
      limit: 2,
      offset: 2,
    });
    const third = await getRecordQuery(db, seed.book.id, FULL_RANGE, {
      limit: 2,
      offset: 4,
    });
    const last = await getRecordQuery(db, seed.book.id, FULL_RANGE, {
      limit: 2,
      offset: 6,
    });
    const beyond = await getRecordQuery(db, seed.book.id, FULL_RANGE, {
      limit: 2,
      offset: 20,
    });

    expect(first.total).toBe(8);
    expect(getRowIds(first)).toEqual(expectedIds.slice(0, 2));
    expect(getRowIds(second)).toEqual(expectedIds.slice(2, 4));
    expect(getRowIds(third)).toEqual(expectedIds.slice(4, 6));
    expect(getRowIds(last)).toEqual(expectedIds.slice(6, 8));
    expect(beyond).toEqual({ rows: [], total: 8 });

    const pagedIds = [
      ...getRowIds(first),
      ...getRowIds(second),
      ...getRowIds(third),
      ...getRowIds(last),
    ];
    expect(new Set(pagedIds).size).toBe(8);
    expect(pagedIds).toEqual(expectedIds);
  });

  it('treats null, undefined and empty arrays as unrestricted', async () => {
    const db = createTestDatabase();
    const seed = await seedQueryBook(db);
    const baseline = await getRecordQuery(db, seed.book.id, FULL_RANGE);
    const remoteFilter = JSON.parse(
      JSON.stringify({
        ...FULL_RANGE,
        categories: [],
        typeIds: null,
        tagIds: [],
        assetIds: null,
        intoAssetIds: [],
        minFinalAmount: null,
        maxFinalAmount: null,
        keyword: '   ',
      }),
    );

    const withEmptyFilters = await getRecordQuery(
      db,
      seed.book.id,
      remoteFilter,
    );

    expect(getRowIds(withEmptyFilters)).toEqual(getRowIds(baseline));
    expect(withEmptyFilters.total).toBe(baseline.total);
    expect(baseline.total).toBe(8);
  });

  it('only returns records from the requested book', async () => {
    const db = createTestDatabase();
    const seed = await seedQueryBook(db);

    const currentBook = await getRecordQuery(db, seed.book.id, FULL_RANGE);
    const otherBook = await getRecordQuery(db, seed.otherBook.id, FULL_RANGE);

    expect(currentBook.total).toBe(8);
    expect(getRowIds(currentBook)).not.toContain(seed.otherBookRecord.id);
    expect(otherBook.total).toBe(1);
    expect(getRowIds(otherBook)).toEqual([seed.otherBookRecord.id]);
  });

  it('throws Chinese errors for invalid range, amount, limit and offset', async () => {
    const db = createTestDatabase();
    const seed = await seedQueryBook(db);

    await expect(
      getRecordQuery(db, seed.book.id, {
        startTime: DAY1,
        endTime: DAY1,
      }),
    ).rejects.toThrow('结束时间必须晚于开始时间');
    await expect(
      getRecordQuery(db, seed.book.id, {
        startTime: DAY1,
        endTime: DAY1 - 1,
      }),
    ).rejects.toThrow('结束时间必须晚于开始时间');
    await expect(
      getRecordQuery(db, seed.book.id, {
        ...FULL_RANGE,
        minFinalAmount: -1,
      }),
    ).rejects.toThrow('金额不能为负数');
    await expect(
      getRecordQuery(db, seed.book.id, {
        ...FULL_RANGE,
        minFinalAmount: 100,
        maxFinalAmount: 50,
      }),
    ).rejects.toThrow('最小金额不能大于最大金额');
    await expect(
      getRecordQuery(db, seed.book.id, FULL_RANGE, { limit: 0 }),
    ).rejects.toThrow('每页数量必须在 1 到 100 之间');
    await expect(
      getRecordQuery(db, seed.book.id, FULL_RANGE, { limit: 101 }),
    ).rejects.toThrow('每页数量必须在 1 到 100 之间');
    await expect(
      getRecordQuery(db, seed.book.id, FULL_RANGE, { offset: -1 }),
    ).rejects.toThrow('偏移量不能小于 0');
  });
});
