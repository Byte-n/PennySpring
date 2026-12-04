import type {
  RecordDimensionStat,
  RecordScopeStats,
  RecordStatsResult,
} from '@pennyspring/api';

import { formatCurrency } from '../home/tabs/detail/detailData';
import type { QueryConditionTarget } from './queryFilter';

/** 分析口径；支出 / 收入 / 转账互不混算。 */
export type QueryAnalysisScope = 'expense' | 'income' | 'transfer';

/** 占比维度。 */
export type QueryGroupDim = 'type' | 'tag' | 'asset';

/** 转账口径下的资产方向：转出 / 转入。 */
export type QueryTransferDirection = 'out' | 'in';

/** 趋势粒度。 */
export type QueryTrendBucket = 'day' | 'week' | 'month';

export const ANALYSIS_SCOPE_OPTIONS: ReadonlyArray<{
  value: QueryAnalysisScope;
  labelText: string;
}> = [
  { value: 'expense', labelText: '支出' },
  { value: 'income', labelText: '收入' },
  { value: 'transfer', labelText: '转账' },
];

export const GROUP_DIM_OPTIONS: ReadonlyArray<{
  value: QueryGroupDim;
  labelText: string;
}> = [
  { value: 'type', labelText: '类型' },
  { value: 'tag', labelText: '标签' },
  { value: 'asset', labelText: '资产' },
];

export const TRANSFER_DIRECTION_OPTIONS: ReadonlyArray<{
  value: QueryTransferDirection;
  labelText: string;
}> = [
  { value: 'out', labelText: '转出' },
  { value: 'in', labelText: '转入' },
];

export const TREND_BUCKET_OPTIONS: ReadonlyArray<{
  value: QueryTrendBucket;
  labelText: string;
}> = [
  { value: 'day', labelText: '日' },
  { value: 'week', labelText: '周' },
  { value: 'month', labelText: '月' },
];

/** 占比图最多展示的维度项数；其余折叠为「其他 N 项」。 */
const TOP_SLICE_COUNT = 6;
const OTHER_SLICE_KEY = 'other';
const UNTAGGED_KEY = 'untagged';
const UNASSIGNED_ASSET_KEY = 'unassigned';
/** 趋势图默认展示的最后桶数。 */
export const DEFAULT_TREND_LIMIT = 12;

/** 环形图切片配色；colors 按顺序取色，otherColor 用于折叠项。 */
export interface QueryDistributionPalette {
  colors: readonly string[];
  otherColor: string;
}

export interface QueryDistributionSlice {
  key: string;
  name: string;
  amount: number;
  count: number;
  /** 按切片合计计算的整数百分比；标签命中即计入时可能超过 100。 */
  percent: number;
  color: string;
  /** 可下钻的筛选条件；虚拟键与折叠项没有目标。 */
  drillTarget?: QueryConditionTarget;
}

export interface QueryDistributionCenter {
  labelText: string;
  amountText: string;
}

export interface QueryTrendPoint {
  key: string;
  label: string;
  amount: number;
  count: number;
}

export function formatScopeLabel(scope: QueryAnalysisScope): string {
  return (
    ANALYSIS_SCOPE_OPTIONS.find(option => option.value === scope)?.labelText ??
    '支出'
  );
}

export function formatGroupDimLabel(dim: QueryGroupDim): string {
  return (
    GROUP_DIM_OPTIONS.find(option => option.value === dim)?.labelText ?? '类型'
  );
}

export function getScopeStats(
  stats: RecordStatsResult,
  scope: QueryAnalysisScope,
): RecordScopeStats {
  return stats[scope];
}

/** 按维度取统计项；资产维度按转账方向取转出或转入。 */
export function getDimensionStats(
  scopeStats: RecordScopeStats,
  dim: QueryGroupDim,
  direction: QueryTransferDirection = 'out',
): readonly RecordDimensionStat[] {
  if (dim === 'type') return scopeStats.types;
  if (dim === 'tag') return scopeStats.tags;
  return direction === 'in' ? scopeStats.assets.in : scopeStats.assets.out;
}

function toDrillTarget(
  dim: QueryGroupDim,
  direction: QueryTransferDirection,
  key: string,
): QueryConditionTarget | undefined {
  if (key === UNTAGGED_KEY || key === UNASSIGNED_ASSET_KEY) return undefined;

  const value = Number(key);
  if (!Number.isInteger(value) || value <= 0) return undefined;

  if (dim === 'type') return { kind: 'type', value };
  if (dim === 'tag') return { kind: 'tag', value };
  return direction === 'in'
    ? { kind: 'intoAsset', value }
    : { kind: 'asset', value };
}

interface DistributionCandidate {
  key: string;
  name: string;
  amount: number;
  count: number;
  color: string;
  drillTarget?: QueryConditionTarget;
}

function sumAmounts(stats: readonly RecordDimensionStat[]): number {
  return stats.reduce((sum, stat) => sum + stat.amount, 0);
}

function sumCounts(stats: readonly RecordDimensionStat[]): number {
  return stats.reduce((sum, stat) => sum + stat.count, 0);
}

/**
 * 占比切片：按金额降序取前 6 项，其余折叠为「其他 N 项」；
 * 百分比以切片合计为分母，标签多计时合计可能超过口径总额。
 */
export function buildDistributionSlices(
  scopeStats: RecordScopeStats,
  dim: QueryGroupDim,
  direction: QueryTransferDirection,
  palette: QueryDistributionPalette,
): QueryDistributionSlice[] {
  const dimensionStats = getDimensionStats(scopeStats, dim, direction);
  const topStats = dimensionStats.slice(0, TOP_SLICE_COUNT);
  const restStats = dimensionStats.slice(TOP_SLICE_COUNT);

  const candidates: DistributionCandidate[] = topStats.map((stat, index) => ({
    key: stat.key,
    name:
      dim === 'tag' && stat.key !== UNTAGGED_KEY ? `#${stat.name}` : stat.name,
    amount: stat.amount,
    count: stat.count,
    color: palette.colors[index % palette.colors.length],
    drillTarget: toDrillTarget(dim, direction, stat.key),
  }));

  if (restStats.length > 0) {
    candidates.push({
      key: OTHER_SLICE_KEY,
      name: `其他 ${restStats.length} 项`,
      amount: sumAmounts(restStats),
      count: sumCounts(restStats),
      color: palette.otherColor,
    });
  }

  const sliceTotal = candidates.reduce((sum, item) => sum + item.amount, 0);

  return candidates.map(candidate => ({
    ...candidate,
    percent:
      sliceTotal > 0 ? Math.round((candidate.amount / sliceTotal) * 100) : 0,
  }));
}

/** 环形图中心文案：标签维度用「标签合计」，其余为「口径 + 合计」。 */
export function buildDistributionCenter(
  slices: readonly QueryDistributionSlice[],
  scope: QueryAnalysisScope,
  dim: QueryGroupDim,
): QueryDistributionCenter {
  const total = slices.reduce((sum, slice) => sum + slice.amount, 0);
  return {
    labelText: dim === 'tag' ? '标签合计' : `${formatScopeLabel(scope)}合计`,
    amountText: formatCurrency(total),
  };
}

/** 桶键标签：月为「10月」，日 / 周为「10.01」。 */
export function formatTrendBucketLabel(
  key: string,
  bucket: QueryTrendBucket,
): string {
  if (bucket === 'month') return `${Number(key.slice(5, 7))}月`;
  return key.slice(5).replace('-', '.');
}

/** 趋势序列：取最后 limit 个桶，保持服务端升序。 */
export function buildTrendSeries(
  scopeStats: RecordScopeStats,
  bucket: QueryTrendBucket,
  limit: number = DEFAULT_TREND_LIMIT,
): QueryTrendPoint[] {
  if (limit <= 0) return [];
  return scopeStats.trend[bucket].slice(-limit).map(point => ({
    key: point.key,
    label: formatTrendBucketLabel(point.key, bucket),
    amount: point.amount,
    count: point.count,
  }));
}
