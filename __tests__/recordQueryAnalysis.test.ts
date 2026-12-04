import type {
  RecordDimensionStat,
  RecordScopeStats,
  RecordTrendBucket,
} from '@pennyspring/api';

import {
  buildDistributionCenter,
  buildDistributionSlices,
  buildTrendSeries,
  getDimensionStats,
} from '../src/screens/recordQuery/analysisModel';
import {
  addQueryCondition,
  type QueryUiFilter,
} from '../src/screens/recordQuery/queryFilter';

const PALETTE = {
  colors: ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'],
  otherColor: 'other',
};

function createScope(
  overrides: Partial<RecordScopeStats> = {},
): RecordScopeStats {
  return {
    total: 0,
    count: 0,
    types: [],
    tags: [],
    assets: { out: [], in: [] },
    trend: { day: [], week: [], month: [] },
    ...overrides,
  };
}

function createDimStat(
  key: string,
  amount: number,
  count = 1,
  name: string = `名称${key}`,
): RecordDimensionStat {
  return { key, name, amount, count };
}

function createBucket(
  key: string,
  amount: number,
  count = 1,
): RecordTrendBucket {
  return { key, amount, count };
}

function createUiFilter(): QueryUiFilter {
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
  };
}

describe('buildDistributionSlices', () => {
  it('keeps the top six dimensions and folds the rest into an other slice', () => {
    const scopeStats = createScope({
      types: [
        createDimStat('1', 800),
        createDimStat('2', 700),
        createDimStat('3', 600),
        createDimStat('4', 500),
        createDimStat('5', 400),
        createDimStat('6', 300),
        createDimStat('7', 200),
        createDimStat('8', 100),
      ],
    });

    const slices = buildDistributionSlices(scopeStats, 'type', 'out', PALETTE);

    expect(slices).toHaveLength(7);
    expect(slices.slice(0, 6).map(slice => slice.key)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
    ]);
    expect(slices.slice(0, 6).map(slice => slice.color)).toEqual(
      PALETTE.colors,
    );
    expect(slices[6]).toMatchObject({
      key: 'other',
      name: '其他 2 项',
      amount: 300,
      count: 2,
      color: 'other',
    });
    expect(slices[6].drillTarget).toBeUndefined();
  });

  it('computes percentages against the slice sum, not the scope total', () => {
    const scopeStats = createScope({
      total: 100,
      count: 1,
      tags: [
        createDimStat('1', 100, 1, '旅行'),
        createDimStat('2', 100, 1, '出差'),
      ],
    });

    const slices = buildDistributionSlices(scopeStats, 'tag', 'out', PALETTE);

    expect(slices.map(slice => slice.percent)).toEqual([50, 50]);
    expect(slices.map(slice => slice.name)).toEqual(['#旅行', '#出差']);
    expect(buildDistributionCenter(slices, 'expense', 'tag')).toEqual({
      labelText: '标签合计',
      amountText: '¥2.00',
    });
  });

  it('reads transfer asset stats by direction and drills into the matching field', () => {
    const scopeStats = createScope({
      assets: {
        out: [createDimStat('3', 900, 2, '招商银行')],
        in: [createDimStat('4', 900, 2, '零钱')],
      },
    });

    const outSlices = buildDistributionSlices(
      scopeStats,
      'asset',
      'out',
      PALETTE,
    );
    const inSlices = buildDistributionSlices(
      scopeStats,
      'asset',
      'in',
      PALETTE,
    );

    expect(outSlices[0].name).toBe('招商银行');
    expect(outSlices[0].drillTarget).toEqual({ kind: 'asset', value: 3 });
    expect(inSlices[0].name).toBe('零钱');
    expect(inSlices[0].drillTarget).toEqual({ kind: 'intoAsset', value: 4 });
    expect(getDimensionStats(scopeStats, 'asset', 'out')).toEqual(
      scopeStats.assets.out,
    );
    expect(getDimensionStats(scopeStats, 'asset', 'in')).toEqual(
      scopeStats.assets.in,
    );
  });

  it('maps type and tag drills to their filter fields', () => {
    const scopeStats = createScope({
      types: [createDimStat('7', 700)],
      tags: [createDimStat('9', 700, 1, '旅行')],
    });

    expect(
      buildDistributionSlices(scopeStats, 'type', 'out', PALETTE)[0]
        .drillTarget,
    ).toEqual({ kind: 'type', value: 7 });
    expect(
      buildDistributionSlices(scopeStats, 'tag', 'out', PALETTE)[0].drillTarget,
    ).toEqual({ kind: 'tag', value: 9 });
  });

  it('does not allow drilling into virtual keys', () => {
    const scopeStats = createScope({
      tags: [createDimStat('untagged', 500, 1, '未打标签')],
      assets: {
        out: [createDimStat('unassigned', 500, 1, '未关联资产')],
        in: [],
      },
    });

    expect(
      buildDistributionSlices(scopeStats, 'tag', 'out', PALETTE)[0].drillTarget,
    ).toBeUndefined();
    expect(
      buildDistributionSlices(scopeStats, 'asset', 'out', PALETTE)[0]
        .drillTarget,
    ).toBeUndefined();
  });

  it('prefixes only real tag names with a hash', () => {
    const scopeStats = createScope({
      tags: [
        createDimStat('9', 700, 1, '旅行'),
        createDimStat('untagged', 300, 1, '未打标签'),
      ],
    });

    const slices = buildDistributionSlices(scopeStats, 'tag', 'out', PALETTE);

    expect(slices.map(slice => slice.name)).toEqual(['#旅行', '未打标签']);
  });
});

describe('buildDistributionCenter', () => {
  it('formats the scope total with the shared currency formatter', () => {
    expect(buildDistributionCenter([], 'income', 'type')).toEqual({
      labelText: '收入合计',
      amountText: '¥0.00',
    });
  });
});

describe('buildTrendSeries', () => {
  it('returns the last twelve month buckets with month labels', () => {
    const monthKeys = Array.from({ length: 14 }, (_, index) => {
      const date = new Date(2025, index, 1);
      const month = String(date.getMonth() + 1).padStart(2, '0');
      return `${date.getFullYear()}-${month}`;
    });
    const scopeStats = createScope({
      trend: {
        day: [],
        week: [],
        month: monthKeys.map((key, index) =>
          createBucket(key, (index + 1) * 100, index + 1),
        ),
      },
    });

    const points = buildTrendSeries(scopeStats, 'month');

    expect(points).toHaveLength(12);
    expect(points[0]).toMatchObject({
      key: '2025-03',
      label: '3月',
      amount: 300,
      count: 3,
    });
    expect(points[11]).toMatchObject({
      key: '2026-02',
      label: '2月',
      amount: 1400,
      count: 14,
    });
  });

  it('labels day and week buckets with month and day', () => {
    const scopeStats = createScope({
      trend: {
        day: [createBucket('2026-10-01', 100), createBucket('2026-10-02', 200)],
        week: [
          createBucket('2026-09-28', 100),
          createBucket('2026-10-05', 200),
          createBucket('2026-10-12', 300),
        ],
        month: [],
      },
    });

    expect(buildTrendSeries(scopeStats, 'day', 2)).toEqual([
      { key: '2026-10-01', label: '10.01', amount: 100, count: 1 },
      { key: '2026-10-02', label: '10.02', amount: 200, count: 1 },
    ]);
    expect(
      buildTrendSeries(scopeStats, 'week', 2).map(point => point.label),
    ).toEqual(['10.05', '10.12']);
    expect(buildTrendSeries(scopeStats, 'month', 0)).toEqual([]);
  });

  it('truncates to the latest twelve buckets by default', () => {
    const dayKeys = Array.from({ length: 13 }, (_, index) => {
      const day = String(index + 1).padStart(2, '0');
      return `2026-01-${day}`;
    });
    const createDayScope = (count: number) =>
      createScope({
        trend: {
          day: dayKeys
            .slice(0, count)
            .map((key, index) => createBucket(key, (index + 1) * 100)),
          week: [],
          month: [],
        },
      });

    expect(buildTrendSeries(createDayScope(12), 'day')).toHaveLength(12);

    const points = buildTrendSeries(createDayScope(13), 'day');

    expect(points).toHaveLength(12);
    expect(points[0].key).toBe('2026-01-02');
    expect(points[11].key).toBe('2026-01-13');
  });
});

describe('addQueryCondition', () => {
  it('appends unique dimension values without mutating the input', () => {
    const ui = createUiFilter();

    const withType = addQueryCondition(ui, { kind: 'type', value: 5 });

    expect(withType.typeIds).toEqual([5]);
    expect(ui.typeIds).toEqual([]);

    const withTag = addQueryCondition(withType, { kind: 'tag', value: 2 });
    const withIntoAsset = addQueryCondition(withTag, {
      kind: 'intoAsset',
      value: 3,
    });
    const withAsset = addQueryCondition(withIntoAsset, {
      kind: 'asset',
      value: 4,
    });

    expect(withAsset).toMatchObject({
      typeIds: [5],
      tagIds: [2],
      intoAssetIds: [3],
      assetIds: [4],
    });
  });

  it('keeps the existing filter when the value is already applied', () => {
    const ui = createUiFilter();
    const withType = addQueryCondition(ui, { kind: 'type', value: 5 });

    expect(addQueryCondition(withType, { kind: 'type', value: 5 })).toBe(
      withType,
    );
  });

  it('ignores targets that cannot be produced by a chart drill', () => {
    const ui = createUiFilter();

    expect(addQueryCondition(ui, { kind: 'preset' })).toBe(ui);
    expect(addQueryCondition(ui, { kind: 'category', value: 'expense' })).toBe(
      ui,
    );
  });
});
