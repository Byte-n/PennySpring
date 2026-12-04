import React, { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import {
  Card,
  Column,
  Empty,
  Row,
  Text,
  createUseSheetStyle,
  useTheme,
} from '@pennyspring/ui';
import type { RecordStatsResult } from '@pennyspring/api';

import { categoryPalette } from '../../home/tabs/chart/chartPalette';
import { formatCurrency } from '../../home/tabs/detail/detailData';
import {
  ANALYSIS_SCOPE_OPTIONS,
  GROUP_DIM_OPTIONS,
  TRANSFER_DIRECTION_OPTIONS,
  buildDistributionCenter,
  buildDistributionSlices,
  formatGroupDimLabel,
  formatScopeLabel,
  getScopeStats,
  type QueryAnalysisScope,
  type QueryDistributionSlice,
  type QueryGroupDim,
  type QueryTransferDirection,
} from '../analysisModel';
import type { QueryConditionTarget } from '../queryFilter';
import { QueryChip } from './QueryChip';
import { QueryDistributionChart } from './QueryDistributionChart';

/** 环形图固定宽度；剩余宽度留给图例名称。 */
const CHART_WIDTH = 120;
const LEGEND_DOT_SIZE = 7;
const LEGEND_DOT_RADIUS = 999;
const LEGEND_PERCENT_WIDTH = 32;

const useStyles = createUseSheetStyle(token => ({
  container: {
    gap: token.marginXS,
    marginHorizontal: token.padding,
  },
  chartColumn: {
    width: CHART_WIDTH,
  },
  cardBody: {
    gap: token.marginXS,
  },
  legend: {
    flex: 1,
    gap: token.marginXXS,
    minWidth: 0,
  },
  legendRow: {
    alignItems: 'center',
    borderRadius: token.borderRadiusSM,
    flexDirection: 'row',
    gap: token.marginXXS,
    minWidth: 0,
    paddingHorizontal: token.paddingXXS,
    paddingVertical: token.paddingXXS,
  },
  legendRowPressed: {
    backgroundColor: token.colorFillTertiary,
  },
  legendName: {
    flex: 1,
    minWidth: 0,
  },
  numeric: {
    fontVariant: ['tabular-nums'],
  },
  percent: {
    fontVariant: ['tabular-nums'],
    minWidth: LEGEND_PERCENT_WIDTH,
    textAlign: 'right',
  },
  state: {
    paddingVertical: token.paddingLG,
  },
}));

const useDotStyle = createUseSheetStyle(
  (token, { color }: { color: string }) => ({
    dot: {
      backgroundColor: color,
      borderRadius: LEGEND_DOT_RADIUS,
      height: LEGEND_DOT_SIZE,
      width: LEGEND_DOT_SIZE,
    },
  }),
);

interface LegendRowProps {
  slice: QueryDistributionSlice;
  onPress?: () => void;
}

/** 图例排行行：色点、名称、金额、占比；可下钻时才可点击。 */
function LegendRow({ slice, onPress }: LegendRowProps) {
  const styles = useStyles();
  const dotStyles = useDotStyle({ color: slice.color });

  const content = (
    <>
      <View style={dotStyles.dot} />
      <Text
        ellipsizeMode="tail"
        numberOfLines={1}
        size="xs"
        style={styles.legendName}
      >
        {slice.name}
      </Text>
      <Text size="xs" style={styles.numeric} weight="semibold">
        {formatCurrency(slice.amount)}
      </Text>
      <Text color="tertiary" size="xs" style={styles.percent}>
        {slice.percent}%
      </Text>
    </>
  );

  if (!onPress) {
    return <Row style={styles.legendRow}>{content}</Row>;
  }

  return (
    <Pressable
      testID={`distribution-legend-${slice.key}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.legendRow,
        pressed && styles.legendRowPressed,
      ]}
    >
      {content}
    </Pressable>
  );
}

function buildFootnotes(
  scope: QueryAnalysisScope,
  dim: QueryGroupDim,
  direction: QueryTransferDirection,
): string[] {
  const notes: string[] = [];
  if (dim === 'tag') {
    notes.push(
      `标签按命中即计入：一笔多标签会在每个标签下各计一次，占比合计可能超过${formatScopeLabel(scope)}总额。`,
    );
  }
  if (scope === 'transfer') {
    notes.push(
      `转账单独统计，${direction === 'in' ? '按转入账户' : '按转出账户'}归集，不计入支出与收入。`,
    );
  }
  notes.push('点击图例可把该条件写回筛选，回到列表继续看明细。');
  return notes;
}

interface QueryDistributionViewProps {
  stats: RecordStatsResult;
  scope: QueryAnalysisScope;
  groupDim: QueryGroupDim;
  transferDirection: QueryTransferDirection;
  onScopeChange: (scope: QueryAnalysisScope) => void;
  onGroupDimChange: (dim: QueryGroupDim) => void;
  onTransferDirectionChange: (direction: QueryTransferDirection) => void;
  onDrill: (target: QueryConditionTarget) => void;
}

/** 占比视图：口径 / 维度切换、环形图、图例排行与下钻。 */
export function QueryDistributionView({
  stats,
  scope,
  groupDim,
  transferDirection,
  onScopeChange,
  onGroupDimChange,
  onTransferDirectionChange,
  onDrill,
}: QueryDistributionViewProps) {
  const styles = useStyles();
  const { token } = useTheme();
  const scopeStats = getScopeStats(stats, scope);
  const isTransferAsset = scope === 'transfer' && groupDim === 'asset';

  const slices = useMemo(
    () =>
      buildDistributionSlices(scopeStats, groupDim, transferDirection, {
        colors: categoryPalette(token),
        otherColor: token.colorTextTertiary,
      }),
    [groupDim, scopeStats, token, transferDirection],
  );
  const center = buildDistributionCenter(slices, scope, groupDim);
  const scopeLabel = formatScopeLabel(scope);

  return (
    <Column style={styles.container}>
      <Row wrap gap="small">
        {ANALYSIS_SCOPE_OPTIONS.map(option => (
          <QueryChip
            key={option.value}
            labelText={option.labelText}
            selected={scope === option.value}
            testID={`distribution-scope-${option.value}`}
            onPress={() => onScopeChange(option.value)}
          />
        ))}
      </Row>
      <Row wrap gap="small">
        {GROUP_DIM_OPTIONS.map(option => (
          <QueryChip
            key={option.value}
            labelText={option.labelText}
            selected={groupDim === option.value}
            testID={`distribution-dim-${option.value}`}
            onPress={() => onGroupDimChange(option.value)}
          />
        ))}
        {isTransferAsset
          ? TRANSFER_DIRECTION_OPTIONS.map(option => (
              <QueryChip
                key={option.value}
                labelText={option.labelText}
                selected={transferDirection === option.value}
                testID={`distribution-direction-${option.value}`}
                onPress={() => onTransferDirectionChange(option.value)}
              />
            ))
          : null}
      </Row>

      {scopeStats.count === 0 ? (
        <Empty
          descriptionText={
            scope === 'transfer'
              ? '转账单独统计，不计入支出与收入。'
              : '换一个维度，或调整筛选条件。'
          }
          style={styles.state}
          titleText={`当前筛选下没有${scopeLabel}记录`}
        />
      ) : (
        <Card size="small" styles={{ body: styles.cardBody }}>
          <Row align="baseline" justify="between" gap="small">
            <Text size="sm" weight="semibold" color="heading">
              {scopeLabel} · {formatGroupDimLabel(groupDim)}占比
            </Text>
            <Text size="xs" color="tertiary">
              环形 · ECharts
            </Text>
          </Row>
          <Row align="center" gap="normal">
            <Column style={styles.chartColumn}>
              <QueryDistributionChart
                centerLabelText={center.labelText}
                centerValueText={center.amountText}
                slices={slices}
              />
            </Column>
            <Column style={styles.legend}>
              {slices.map(slice => {
                const drillTarget = slice.drillTarget;
                return (
                  <LegendRow
                    key={slice.key}
                    slice={slice}
                    onPress={
                      drillTarget ? () => onDrill(drillTarget) : undefined
                    }
                  />
                );
              })}
            </Column>
          </Row>
          <Row align="baseline" justify="between" gap="small">
            <Text size="xs" color="tertiary">
              {scopeStats.count} 笔 · 合计{' '}
              <Text size="xs" color="heading" style={styles.numeric}>
                {center.amountText}
              </Text>
            </Text>
            <Text size="xs" color="tertiary">
              点击图例下钻
            </Text>
          </Row>
        </Card>
      )}

      <Column gap="small">
        {buildFootnotes(scope, groupDim, transferDirection).map(note => (
          <Text key={note} size="xs" color="tertiary">
            {note}
          </Text>
        ))}
      </Column>
    </Column>
  );
}
