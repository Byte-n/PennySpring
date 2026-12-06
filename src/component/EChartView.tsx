import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { createUseSheetStyle } from '@pennyspring/ui';
import SkiaChart, { SkiaRenderer } from '@wuba/react-native-echarts/skiaChart';
import type { EChartsOption } from 'echarts';
import * as echarts from 'echarts/core';
import type { ECElementEvent, ECharts } from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import {
  AxisPointerComponent,
  GridComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components';

echarts.use([
  SkiaRenderer,
  BarChart,
  LineChart,
  PieChart,
  AxisPointerComponent,
  GridComponent,
  TitleComponent,
  TooltipComponent,
]);

interface EChartViewProps {
  option: EChartsOption;
  width: number;
  height: number;
  /** 图形元素点击回调，参数为被点击数据的索引。 */
  onDataClick?: (dataIndex: number) => void;
}

const useStyles = createUseSheetStyle(() => ({
  chart: {
    width: '100%',
  },
}));

export function EChartView({
  option,
  width,
  height,
  onDataClick,
}: EChartViewProps) {
  const styles = useStyles();
  const chartRef = useRef<React.ElementRef<typeof SkiaChart>>(null);
  const chartInstance = useRef<ECharts | null>(null);
  const onDataClickRef = useRef(onDataClick);

  useEffect(() => {
    onDataClickRef.current = onDataClick;
  }, [onDataClick]);

  useEffect(() => {
    if (!chartRef.current || width <= 0 || height <= 0) {
      return;
    }

    const chart = echarts.init(chartRef.current as never, undefined, {
      renderer: 'svg',
      width,
      height,
    });
    chartInstance.current = chart;
    chart.setOption(option, true);

    const handleClick = (params: ECElementEvent): void => {
      if (typeof params.dataIndex === 'number') {
        onDataClickRef.current?.(params.dataIndex);
      }
    };
    chart.on('click', handleClick);

    return () => {
      chart.off('click', handleClick);
      chart.dispose();
      chartInstance.current = null;
    };
  }, [height, width]);

  useEffect(() => {
    chartInstance.current?.setOption(option, true);
  }, [option]);

  return (
    <View style={styles.chart}>
      <SkiaChart ref={chartRef} width={width} height={height} useRNGH />
    </View>
  );
}
