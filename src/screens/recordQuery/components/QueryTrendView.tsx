import React, { useMemo } from 'react';
import {
  Card,
  Column,
  Empty,
  Row,
  Text,
  createUseSheetStyle,
} from '@pennyspring/ui';
import type { RecordStatsResult } from '@pennyspring/api';

import { formatCurrency } from '../../home/tabs/detail/detailData';
import {
  ANALYSIS_SCOPE_OPTIONS,
  DEFAULT_TREND_LIMIT,
  TREND_BUCKET_OPTIONS,
  buildTrendSeries,
  formatScopeLabel,
  getScopeStats,
  type QueryAnalysisScope,
  type QueryTrendBucket,
} from '../analysisModel';
import { QueryChip } from './QueryChip';
import { QueryTrendChart } from './QueryTrendChart';

const BUCKET_UNIT: Record<QueryTrendBucket, string> = {
  day: '天',
  week: '周',
  month: '个月',
};
const useStyles = createUseSheetStyle(token => ({
  container: {
    gap: token.marginXS,
    marginHorizontal: token.padding,
  },
  cardBody: {
    gap: token.marginXS,
  },
  numeric: {
    fontVariant: ['tabular-nums'],
  },
  state: {
    paddingVertical: token.paddingLG,
  },
}));

interface QueryTrendViewProps {
  stats: RecordStatsResult;
  scope: QueryAnalysisScope;
  trendBucket: QueryTrendBucket;
  onScopeChange: (scope: QueryAnalysisScope) => void;
  onTrendBucketChange: (bucket: QueryTrendBucket) => void;
}

/** 趋势视图：口径与粒度切换、柱状图与合计信息。 */
export function QueryTrendView({
  stats,
  scope,
  trendBucket,
  onScopeChange,
  onTrendBucketChange,
}: QueryTrendViewProps) {
  const styles = useStyles();
  const scopeStats = getScopeStats(stats, scope);
  const scopeLabel = formatScopeLabel(scope);
  const points = useMemo(
    () => buildTrendSeries(scopeStats, trendBucket),
    [scopeStats, trendBucket],
  );
  // 服务端可能返回更多桶；图表只保留最近 DEFAULT_TREND_LIMIT 个，需要显式说明。
  const totalBucketCount = scopeStats.trend[trendBucket].length;
  const isTrendTruncated = totalBucketCount > points.length;

  return (
    <Column style={styles.container}>
      <Row wrap gap="small">
        {ANALYSIS_SCOPE_OPTIONS.map(option => (
          <QueryChip
            key={option.value}
            labelText={option.labelText}
            selected={scope === option.value}
            testID={`trend-scope-${option.value}`}
            onPress={() => onScopeChange(option.value)}
          />
        ))}
      </Row>
      <Row wrap gap="small">
        {TREND_BUCKET_OPTIONS.map(option => (
          <QueryChip
            key={option.value}
            labelText={option.labelText}
            selected={trendBucket === option.value}
            testID={`trend-bucket-${option.value}`}
            onPress={() => onTrendBucketChange(option.value)}
          />
        ))}
      </Row>

      {scopeStats.count === 0 ? (
        <Empty
          descriptionText={
            scope === 'transfer'
              ? '转账单独统计，不计入支出与收入。'
              : '切到其他口径，或调整时间范围。'
          }
          style={styles.state}
          titleText={`当前筛选下没有${scopeLabel}记录`}
        />
      ) : (
        <Card size="small" styles={{ body: styles.cardBody }}>
          <QueryTrendChart points={points} scope={scope} />
          {isTrendTruncated ? (
            <Text size="xs" color="tertiary">
              图表仅展示最近 {DEFAULT_TREND_LIMIT} 个桶（共 {totalBucketCount}{' '}
              个）
            </Text>
          ) : null}
          <Row align="baseline" justify="between" gap="small">
            <Text size="xs" color="tertiary">
              全部合计{' '}
              <Text size="xs" color="heading" style={styles.numeric}>
                {formatCurrency(scopeStats.total)}
              </Text>{' '}
              · {scopeStats.count} 笔
            </Text>
            <Text size="xs" color="tertiary">
              {points.length} {BUCKET_UNIT[trendBucket]} · 口径：{scopeLabel}
            </Text>
          </Row>
        </Card>
      )}

      <Text size="xs" color="tertiary">
        {scope === 'transfer'
          ? '转账趋势按每笔金额统计，与转出 / 转入方向无关，不计入收支。'
          : '趋势只统计当前口径；切换口径不改变筛选结果，切换日 / 周 / 月只改变聚合粒度。'}
      </Text>
    </Column>
  );
}
