import React from 'react';
import { View } from 'react-native';
import { createUseSheetStyle, useTheme } from '@pennyspring/ui';
import type { EChartsOption } from 'echarts';

import { EChartView } from '../../../component/EChartView';
import { useMeasuredWidth } from '../../../component/useMeasuredWidth';
import { formatCurrency } from '../../home/tabs/detail/detailData';
import type { QueryDistributionSlice } from '../analysisModel';

const CHART_HEIGHT = 168;
const INNER_RADIUS = '62%';
const OUTER_RADIUS = '84%';

const useStyles = createUseSheetStyle(token => ({
  wrap: {
    width: '100%',
    minHeight: token.sizeXXL,
  },
}));

interface QueryDistributionChartProps {
  slices: readonly QueryDistributionSlice[];
  centerLabelText: string;
  centerValueText: string;
}

/** 占比环形图：中心显示口径合计，tooltip 展示切片金额。 */
export function QueryDistributionChart({
  slices,
  centerLabelText,
  centerValueText,
}: QueryDistributionChartProps) {
  const styles = useStyles();
  const { token } = useTheme();
  const { width, onLayout } = useMeasuredWidth();

  const option: EChartsOption = {
    animation: false,
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: (params: unknown) => {
        if (!params || Array.isArray(params)) return '';
        const item = params as { name?: string; value?: number };
        return `${item.name ?? ''}<br/>${formatCurrency(Number(item.value ?? 0))}`;
      },
    },
    title: {
      text: centerValueText,
      subtext: centerLabelText,
      left: 'center',
      top: 'center',
      itemGap: token.marginXXS,
      textStyle: {
        color: token.colorTextHeading,
        fontFamily: token.fontFamily,
        fontSize: token.fontSizeSM,
        fontWeight: 'bold',
      },
      subtextStyle: {
        color: token.colorTextTertiary,
        fontFamily: token.fontFamily,
        fontSize: token.fontSizeXS,
      },
    },
    series: [
      {
        type: 'pie',
        radius: [INNER_RADIUS, OUTER_RADIUS],
        center: ['50%', '50%'],
        avoidLabelOverlap: false,
        label: { show: false },
        labelLine: { show: false },
        itemStyle: {
          borderColor: token.colorBgContainer,
          borderWidth: token.lineWidth,
        },
        data: slices.map(slice => ({
          name: slice.name,
          value: slice.amount,
          itemStyle: { color: slice.color },
        })),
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
