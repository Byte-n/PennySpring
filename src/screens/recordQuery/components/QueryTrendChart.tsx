import React from 'react';
import { View } from 'react-native';
import { createUseSheetStyle, useTheme } from '@pennyspring/ui';
import type { AliasToken } from '@pennyspring/ui';
import type { EChartsOption } from 'echarts';

import { EChartView } from '../../../component/EChartView';
import { useMeasuredWidth } from '../../../component/useMeasuredWidth';
import { formatAxisMoney } from '../../home/tabs/chart/analysisData';
import { formatCurrency } from '../../home/tabs/detail/detailData';
import type { QueryAnalysisScope, QueryTrendPoint } from '../analysisModel';

const CHART_HEIGHT = 180;
const BAR_MAX_WIDTH = 18;
const DENSE_LABEL_THRESHOLD = 7;

const useStyles = createUseSheetStyle(token => ({
  wrap: {
    width: '100%',
    minHeight: token.sizeXXL,
  },
}));

function scopeBarColor(scope: QueryAnalysisScope, token: AliasToken): string {
  if (scope === 'income') return token.colorSuccess;
  if (scope === 'transfer') return token.colorPrimary;
  return token.colorError;
}

interface QueryTrendChartProps {
  points: readonly QueryTrendPoint[];
  scope: QueryAnalysisScope;
}

/** 趋势柱状图：x 轴为日 / 周 / 月桶标签，按口径取语义色。 */
export function QueryTrendChart({ points, scope }: QueryTrendChartProps) {
  const styles = useStyles();
  const { token } = useTheme();
  const { width, onLayout } = useMeasuredWidth();
  const option: EChartsOption = {
    animation: false,
    grid: { left: 38, right: 5, top: 8, bottom: 24 },
    tooltip: {
      trigger: 'axis',
      confine: true,
      valueFormatter: value => formatCurrency(Number(value ?? 0)),
    },
    xAxis: {
      type: 'category',
      data: points.map(point => point.label),
      axisLine: { lineStyle: { color: token.colorBorderSecondary } },
      axisTick: { show: false },
      axisLabel: {
        color: token.colorTextTertiary,
        fontFamily: token.fontFamily,
        fontSize: token.fontSizeXS,
        interval: points.length > DENSE_LABEL_THRESHOLD ? 1 : 0,
      },
    },
    yAxis: {
      type: 'value',
      splitNumber: 4,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: token.colorTextTertiary,
        fontFamily: token.fontFamily,
        fontSize: token.fontSizeXS,
        formatter: formatAxisMoney,
      },
      splitLine: {
        lineStyle: { color: token.colorSplit, width: token.lineWidth },
      },
    },
    series: [
      {
        type: 'bar',
        data: points.map(point => point.amount),
        barMaxWidth: BAR_MAX_WIDTH,
        itemStyle: {
          color: scopeBarColor(scope, token),
          borderRadius: [token.borderRadiusXS, token.borderRadiusXS, 0, 0],
        },
      },
    ],
  };

  return (
    <View style={styles.wrap} onLayout={onLayout}>
      {width > 0 ? (
        <EChartView option={option} width={width} height={CHART_HEIGHT} />
      ) : null}
    </View>
  );
}
