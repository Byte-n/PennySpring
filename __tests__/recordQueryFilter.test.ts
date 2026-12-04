import {
  RECORD_TYPE_CATEGORY,
  type RecordTypeCategoryValue,
} from '@pennyspring/api';

import {
  buildConditionChips,
  countActiveConditions,
  createInitialUiFilter,
  formatCategorySummary,
  formatTimeRangeLabel,
  parseAmountRange,
  presetRange,
  removeQueryCondition,
  toRecordQueryFilter,
  type QueryUiFilter,
} from '../src/screens/recordQuery/queryFilter';

const NOW = new Date(2026, 11, 20, 9, 0);

function createFilter(overrides: Partial<QueryUiFilter> = {}): QueryUiFilter {
  return {
    preset: 'last3Months',
    categories: [],
    typeIds: [],
    tagIds: [],
    assetIds: [],
    intoAssetIds: [],
    minAmountText: '',
    maxAmountText: '',
    keyword: '',
    ...overrides,
  };
}

describe('presetRange', () => {
  it('covers the current month as a half-open range', () => {
    expect(presetRange('thisMonth', undefined, NOW)).toEqual({
      startTime: new Date(2026, 11, 1).getTime(),
      endTime: new Date(2027, 0, 1).getTime(),
    });
  });

  it('covers the previous month', () => {
    expect(presetRange('lastMonth', undefined, NOW)).toEqual({
      startTime: new Date(2026, 10, 1).getTime(),
      endTime: new Date(2026, 11, 1).getTime(),
    });
  });

  it('spans the current month plus the previous two for recent three months', () => {
    expect(presetRange('last3Months', undefined, NOW)).toEqual({
      startTime: new Date(2026, 9, 1).getTime(),
      endTime: new Date(2027, 0, 1).getTime(),
    });
  });

  it('crosses the year boundary for recent three months in January', () => {
    const january = new Date(2026, 0, 10);

    expect(presetRange('last3Months', undefined, january)).toEqual({
      startTime: new Date(2025, 10, 1).getTime(),
      endTime: new Date(2026, 1, 1).getTime(),
    });
    expect(presetRange('lastMonth', undefined, january)).toEqual({
      startTime: new Date(2025, 11, 1).getTime(),
      endTime: new Date(2026, 0, 1).getTime(),
    });
  });

  it('covers the whole current year', () => {
    expect(presetRange('thisYear', undefined, NOW)).toEqual({
      startTime: new Date(2026, 0, 1).getTime(),
      endTime: new Date(2027, 0, 1).getTime(),
    });
  });

  it('includes the custom end day by ending the range one day later', () => {
    const customRange: [Date, Date] = [
      new Date(2026, 2, 5, 18, 30),
      new Date(2026, 2, 10, 8, 0),
    ];

    expect(presetRange('custom', customRange, NOW)).toEqual({
      startTime: new Date(2026, 2, 5).getTime(),
      endTime: new Date(2026, 2, 11).getTime(),
    });
  });
});

describe('toRecordQueryFilter', () => {
  it('omits empty arrays and normalizes selecting all categories to unlimited', () => {
    const result = toRecordQueryFilter(
      createFilter({
        categories: [
          RECORD_TYPE_CATEGORY.expense,
          RECORD_TYPE_CATEGORY.income,
          RECORD_TYPE_CATEGORY.transfer,
        ],
      }),
      NOW,
    );

    expect('filter' in result).toBe(true);
    if (!('filter' in result)) return;
    expect(result.filter.categories).toBeUndefined();
    expect(result.filter.typeIds).toBeUndefined();
    expect(result.filter.tagIds).toBeUndefined();
    expect(result.filter.assetIds).toBeUndefined();
    expect(result.filter.intoAssetIds).toBeUndefined();
    expect(result.filter.minFinalAmount).toBeUndefined();
    expect(result.filter.maxFinalAmount).toBeUndefined();
    expect(result.filter.keyword).toBeUndefined();
  });

  it('keeps selected categories, ids and trimmed keyword', () => {
    const result = toRecordQueryFilter(
      createFilter({
        categories: ['expense' as RecordTypeCategoryValue],
        typeIds: [12],
        tagIds: [34],
        assetIds: [56],
        intoAssetIds: [78],
        keyword: '  午餐  ',
      }),
      NOW,
    );

    expect('filter' in result).toBe(true);
    if (!('filter' in result)) return;
    expect(result.filter.categories).toEqual([RECORD_TYPE_CATEGORY.expense]);
    expect(result.filter.typeIds).toEqual([12]);
    expect(result.filter.tagIds).toEqual([34]);
    expect(result.filter.assetIds).toEqual([56]);
    expect(result.filter.intoAssetIds).toEqual([78]);
    expect(result.filter.keyword).toBe('午餐');
  });

  it('converts amount text from yuan to cents', () => {
    const result = toRecordQueryFilter(
      createFilter({ minAmountText: '12.34', maxAmountText: '100' }),
      NOW,
    );

    expect('filter' in result).toBe(true);
    if (!('filter' in result)) return;
    expect(result.filter.minFinalAmount).toBe(1234);
    expect(result.filter.maxFinalAmount).toBe(10000);
  });

  it('returns a chinese error for a non-numeric amount', () => {
    expect(
      toRecordQueryFilter(createFilter({ minAmountText: 'abc' }), NOW),
    ).toEqual({ error: '最小金额需为数字' });
    expect(
      toRecordQueryFilter(createFilter({ maxAmountText: '一百' }), NOW),
    ).toEqual({ error: '最大金额需为数字' });
  });

  it('rejects negative amounts and a min larger than max', () => {
    expect(
      toRecordQueryFilter(createFilter({ minAmountText: '-5' }), NOW),
    ).toEqual({ error: '金额不能为负数' });
    expect(
      toRecordQueryFilter(
        createFilter({ minAmountText: '500', maxAmountText: '100' }),
        NOW,
      ),
    ).toEqual({ error: '最小金额不能大于最大金额' });
  });

  it('requires a valid custom range', () => {
    expect(
      toRecordQueryFilter(createFilter({ preset: 'custom' }), NOW),
    ).toEqual({ error: '请选择自定义时间范围' });

    expect(
      toRecordQueryFilter(
        createFilter({
          preset: 'custom',
          customRange: [new Date(2026, 2, 10), new Date(2026, 2, 5)],
        }),
        NOW,
      ),
    ).toEqual({ error: '开始日期不能晚于结束日期' });
  });
});

describe('parseAmountRange', () => {
  it('treats blank sides as unlimited', () => {
    expect(parseAmountRange('', '')).toEqual({
      minFinalAmount: undefined,
      maxFinalAmount: undefined,
    });
    expect(parseAmountRange('20', '')).toEqual({
      minFinalAmount: 2000,
      maxFinalAmount: undefined,
    });
  });
});

describe('createInitialUiFilter', () => {
  it('defaults to recent three months without an initial month', () => {
    expect(createInitialUiFilter(undefined, NOW)).toEqual(
      createFilter({ preset: 'last3Months' }),
    );
  });

  it('uses the current month preset when the entry month is the current month', () => {
    const initialMonth = new Date(2026, 11, 15).getTime();

    const filter = createInitialUiFilter(initialMonth, NOW);

    expect(filter.preset).toBe('thisMonth');
    expect(filter.customRange).toBeUndefined();
  });

  it('covers the entry month with a custom range for a past month', () => {
    const initialMonth = new Date(2026, 2, 15).getTime();

    const filter = createInitialUiFilter(initialMonth, NOW);

    expect(filter.preset).toBe('custom');
    expect(filter.customRange).toEqual([
      new Date(2026, 2, 1),
      new Date(2026, 2, 31),
    ]);
  });
});

describe('countActiveConditions', () => {
  it('counts nothing for the default filter', () => {
    expect(countActiveConditions(createFilter())).toBe(0);
  });

  it('counts preset, each selection, amount range and keyword', () => {
    const filter = createFilter({
      preset: 'thisMonth',
      categories: [RECORD_TYPE_CATEGORY.expense],
      tagIds: [1],
      minAmountText: '10',
      keyword: '午餐',
    });

    expect(countActiveConditions(filter)).toBe(5);
  });

  it('does not count selecting all categories as a condition', () => {
    const filter = createFilter({
      categories: [
        RECORD_TYPE_CATEGORY.expense,
        RECORD_TYPE_CATEGORY.income,
        RECORD_TYPE_CATEGORY.transfer,
      ],
    });

    expect(countActiveConditions(filter)).toBe(0);
  });
});

describe('buildConditionChips', () => {
  const lookup = {
    typeNameById: new Map([[10, '餐饮']]),
    tagNameById: new Map([[20, '出差']]),
    assetNameById: new Map([
      [30, '招商银行'],
      [40, '支付宝'],
    ]),
  };

  it('describes every active condition with labels', () => {
    const chips = buildConditionChips(
      createFilter({
        preset: 'thisMonth',
        categories: [RECORD_TYPE_CATEGORY.expense],
        typeIds: [10],
        tagIds: [20],
        assetIds: [30],
        intoAssetIds: [40],
        minAmountText: '10',
        keyword: '午餐',
      }),
      lookup,
    );

    expect(chips.map(chip => chip.labelText)).toEqual([
      '时间：本月',
      '分类：支出',
      '类型：餐饮',
      '#出差',
      '资产：招商银行',
      '转入：支付宝',
      '金额：≥¥10',
      '关键词：午餐',
    ]);
  });

  it('falls back to a deleted hint when the name is missing', () => {
    const chips = buildConditionChips(createFilter({ typeIds: [999] }), lookup);

    expect(chips[0].labelText).toBe('类型：已删除类型');
  });
});

describe('removeQueryCondition', () => {
  it('resets the preset back to the default range', () => {
    const filter = createFilter({
      preset: 'custom',
      customRange: [new Date(2026, 2, 1), new Date(2026, 2, 31)],
    });

    const next = removeQueryCondition(filter, { kind: 'preset' });

    expect(next.preset).toBe('last3Months');
    expect(next.customRange).toBeUndefined();
  });

  it('removes a single tag without touching other conditions', () => {
    const filter = createFilter({ tagIds: [1, 2], keyword: '午餐' });

    const next = removeQueryCondition(filter, { kind: 'tag', value: 1 });

    expect(next.tagIds).toEqual([2]);
    expect(next.keyword).toBe('午餐');
  });

  it('clears both amount fields and the keyword', () => {
    const filter = createFilter({
      minAmountText: '10',
      maxAmountText: '20',
      keyword: '午餐',
    });

    expect(removeQueryCondition(filter, { kind: 'amount' })).toEqual(
      createFilter({ keyword: '午餐' }),
    );
    expect(removeQueryCondition(filter, { kind: 'keyword' })).toEqual(
      createFilter({ minAmountText: '10', maxAmountText: '20' }),
    );
  });
});

describe('formatTimeRangeLabel', () => {
  it('uses the preset label for non-custom ranges', () => {
    expect(
      formatTimeRangeLabel(createFilter({ preset: 'lastMonth' }), NOW),
    ).toBe('上月');
  });

  it('formats same-year custom ranges as month and day', () => {
    const filter = createFilter({
      preset: 'custom',
      customRange: [new Date(2026, 2, 5), new Date(2026, 2, 10)],
    });

    expect(formatTimeRangeLabel(filter, NOW)).toBe('03.05 – 03.10');
  });

  it('keeps the year when the custom range crosses years', () => {
    const filter = createFilter({
      preset: 'custom',
      customRange: [new Date(2025, 11, 30), new Date(2026, 0, 2)],
    });

    expect(formatTimeRangeLabel(filter, NOW)).toBe('2025.12.30 – 2026.01.02');
  });
});

describe('formatCategorySummary', () => {
  it('shows the category name for a single selection', () => {
    expect(formatCategorySummary([RECORD_TYPE_CATEGORY.expense])).toBe('支出');
  });

  it('shows a count for multiple selections and plain label for all or none', () => {
    expect(
      formatCategorySummary([
        RECORD_TYPE_CATEGORY.expense,
        RECORD_TYPE_CATEGORY.income,
      ]),
    ).toBe('分类 · 2');
    expect(
      formatCategorySummary([
        RECORD_TYPE_CATEGORY.expense,
        RECORD_TYPE_CATEGORY.income,
        RECORD_TYPE_CATEGORY.transfer,
      ]),
    ).toBe('分类');
    expect(formatCategorySummary([])).toBe('分类');
  });
});
