import React from 'react';
import { View } from 'react-native';
import { Button, Card, Column, Row, Text } from '@pennyspring/ui';
import { createUseSheetStyle, useTheme } from '@pennyspring/ui';
import type { EChartsOption } from 'echarts';

import { EChartView } from '../../../../component/EChartView';
import { useMeasuredWidth } from '../../../../component/useMeasuredWidth';
import {
  filterByMonth,
  formatAmountParts,
  formatCurrency,
  getElapsedMonthDayCount,
  summarizeCashflow,
  type CashflowItem,
  type CashflowSummary,
  type DailyExpenseBar,
} from './detailData';

const PILL_RADIUS = 999;
const CHART_HEIGHT = 132;
const BAR_MAX_WIDTH = 12;

const useStyles = createUseSheetStyle(token => ({
  card: { marginHorizontal: token.padding, marginTop: token.paddingSM },
  headerRow: { width: '100%' },
  hero: { flexShrink: 1, minWidth: 0 },
  monthPill: {
    alignItems: 'center',
    backgroundColor: token.colorPrimaryBg,
    borderRadius: PILL_RADIUS,
    height: token.controlHeightXS,
    justifyContent: 'center',
    paddingHorizontal: token.paddingXS,
  },
  amount: { marginTop: token.marginXXS },
  amountInteger: { fontVariant: ['tabular-nums'] },
  amountAffix: { lineHeight: token.lineHeightHeading2 },
  headerActions: { alignItems: 'center', flexShrink: 0, gap: token.marginXS },
  chartWrap: { width: '100%' },
  statRow: { gap: token.marginXS },
  statCard: {
    borderRadius: token.borderRadius,
    flex: 1,
    gap: token.marginXXS,
    minWidth: 0,
    paddingHorizontal: token.paddingXS,
    paddingVertical: token.paddingXS,
  },
  statIncome: {
    backgroundColor: token.colorSuccessBg,
  },
  statBalancePositive: {
    backgroundColor: token.colorPrimaryBg,
  },
  statBalanceNegative: {
    backgroundColor: token.colorErrorBg,
  },
  statAvg: {
    backgroundColor: token.colorFillQuaternary,
  },
  numeric: { fontVariant: ['tabular-nums'] },
}));

interface MonthSummaryCardProps {
  month: Date;
  summary: CashflowSummary;
  dailyExpenses: readonly DailyExpenseBar[];
  recordCount: number;
  hidden: boolean;
  onToggleHidden: () => void;
  records: readonly CashflowItem[];
  onSelectDay?: (dayStart: number) => void;
}

export function MonthSummaryCard({
  month,
  summary,
  dailyExpenses,
  recordCount,
  hidden,
  onToggleHidden,
  records,
  onSelectDay,
}: MonthSummaryCardProps) {
  const { token } = useTheme();
  const styles = useStyles();
  const { width, onLayout } = useMeasuredWidth();
  const bars = dailyExpenses;
  const average = summary.expense / getElapsedMonthDayCount(month) || 0;
  const monthLabel = month.formatDateBy('YYYY年M月');
  const todayStart = new Date().setHours(0, 0, 0, 0);
  const isCurrentMonth =
    month.getMonth() === new Date().getMonth() &&
    month.getFullYear() === new Date().getFullYear();
  const expense = formatAmountParts(summary.expense);
  const income = formatAmountParts(summary.income);
  const balance = formatAmountParts(summary.balance);
  const avg = formatAmountParts(average);
  const previousMonth = new Date(month.getFullYear(), month.getMonth() - 1, 1);
  const periodDays = getElapsedMonthDayCount(month);
  const previousExpense = summarizeCashflow(
    filterByMonth(records, previousMonth).filter(
      record => new Date(record.recordTime).getDate() <= periodDays,
    ),
  ).expense;
  const delta =
    previousExpense > 0
      ? ((summary.expense - previousExpense) / previousExpense) * 100
      : null;
  const amountText = (parts: { integer: string; decimal: string }) =>
    hidden ? '••••' : `${parts.integer}.${parts.decimal}`;

  const option: EChartsOption = {
    animation: false,
    grid: { left: 2, right: 2, top: 8, bottom: 20 },
    tooltip: {
      trigger: 'axis',
      confine: true,
      valueFormatter: value => formatCurrency(Number(value ?? 0)),
    },
    xAxis: {
      type: 'category',
      data: bars.map(bar => String(new Date(bar.dayStart).getDate())),
      axisLine: { lineStyle: { color: token.colorBorderSecondary } },
      axisTick: { show: false },
      axisLabel: {
        color: token.colorTextTertiary,
        fontFamily: token.fontFamily,
        fontSize: token.fontSizeXS,
        interval: 'auto',
      },
    },
    yAxis: { type: 'value', show: false },
    series: [
      {
        type: 'bar',
        data: bars.map(bar => ({
          value: bar.expense,
          itemStyle: {
            color:
              bar.dayStart === todayStart
                ? token.colorError
                : token.colorErrorBorder,
          },
        })),
        barMaxWidth: BAR_MAX_WIDTH,
        itemStyle: {
          borderRadius: [token.borderRadiusXS, token.borderRadiusXS, 0, 0],
        },
      },
    ],
  };

  const handleDataClick = (dataIndex: number): void => {
    const bar = bars[dataIndex];
    if (bar !== undefined) {
      onSelectDay?.(bar.dayStart);
    }
  };

  return (
    <Card variant="elevated" style={styles.card}>
      <Column gap="small">
        <Row align="center" justify="between" style={styles.headerRow}>
          <Column gap="small" style={styles.hero}>
            <Row align="center" gap="small">
              <Row style={styles.monthPill}>
                <Text size="xs" color="primaryText" weight="medium">
                  {isCurrentMonth ? '本月' : monthLabel}
                </Text>
              </Row>
              <Text size="xs" color="tertiary" numberOfLines={1}>
                {`支出 · ${recordCount} 笔`}
              </Text>
            </Row>
            <Text
              size="h2"
              weight="semibold"
              color="error"
              numberOfLines={1}
              style={styles.amount}
            >
              {hidden ? (
                '••••'
              ) : (
                <>
                  <Text
                    size="sm"
                    weight="semibold"
                    color="error"
                    style={styles.amountAffix}
                  >
                    ¥
                  </Text>
                  <Text
                    size="h2"
                    weight="semibold"
                    color="error"
                    style={styles.amountInteger}
                  >
                    {expense.integer}
                  </Text>
                  <Text
                    size="sm"
                    weight="semibold"
                    color="error"
                    style={styles.amountAffix}
                  >
                    .{expense.decimal}
                  </Text>
                </>
              )}
            </Text>
          </Column>
          <Row align="center" gap="small" style={styles.headerActions}>
            <Text
              size="xs"
              color={
                delta === null ? 'tertiary' : delta <= 0 ? 'success' : 'error'
              }
              numberOfLines={1}
            >
              {delta === null
                ? '暂无上月同期数据'
                : `${delta <= 0 ? '↓' : '↑'} ${Math.abs(delta).toFixed(1)}% 较上月同期`}
            </Text>
            <Button
              type="text"
              size="small"
              icon={hidden ? 'eye' : 'eye-slash'}
              onPress={onToggleHidden}
            />
          </Row>
        </Row>
        <View style={styles.chartWrap} onLayout={onLayout}>
          {width > 0 ? (
            <EChartView
              option={option}
              width={width}
              height={CHART_HEIGHT}
              onDataClick={handleDataClick}
            />
          ) : null}
        </View>
        <Row style={styles.statRow}>
          <Column style={[styles.statCard, styles.statIncome]}>
            <Text size="xs" color="successText">
              收入
            </Text>
            <Text
              size="sm"
              weight="semibold"
              color="successText"
              numberOfLines={1}
              style={styles.numeric}
            >
              {amountText(income)}
            </Text>
          </Column>
          <Column
            style={[
              styles.statCard,
              summary.balance >= 0
                ? styles.statBalancePositive
                : styles.statBalanceNegative,
            ]}
          >
            <Text
              size="xs"
              color={summary.balance >= 0 ? 'primaryText' : 'errorText'}
            >
              结余
            </Text>
            <Text
              size="sm"
              weight="semibold"
              color={summary.balance >= 0 ? 'heading' : 'errorText'}
              numberOfLines={1}
              style={styles.numeric}
            >
              {amountText(balance)}
            </Text>
          </Column>
          <Column style={[styles.statCard, styles.statAvg]}>
            <Text size="xs" color="tertiary">
              日均
            </Text>
            <Text
              size="sm"
              weight="semibold"
              color="heading"
              numberOfLines={1}
              style={styles.numeric}
            >
              {amountText(avg)}
            </Text>
          </Column>
        </Row>
      </Column>
    </Card>
  );
}
