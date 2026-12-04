import React from 'react';
import { Card, Column, Divider, Row, Text } from '@pennyspring/ui';
import { createUseSheetStyle } from '@pennyspring/ui';
import type { RecordStatsResult } from '@pennyspring/api';

import {
  formatAmountParts,
  formatCurrency,
} from '../../home/tabs/detail/detailData';

const useStyles = createUseSheetStyle(token => ({
  card: {
    marginHorizontal: token.padding,
  },
  body: {
    gap: token.marginXS,
  },
  labelColumn: {
    flexShrink: 1,
    minWidth: 0,
  },
  heroAmount: {
    fontVariant: ['tabular-nums'],
  },
  metaItem: {
    flex: 1,
    minWidth: 0,
  },
  numeric: {
    fontVariant: ['tabular-nums'],
  },
}));

function formatSignedCurrency(cents: number): string {
  const sign = cents >= 0 ? '+' : '−';
  return `${sign}${formatCurrency(Math.abs(cents))}`;
}

interface QueryOverviewCardProps {
  stats: RecordStatsResult | undefined;
  rangeLabelText: string;
}

/** 概览卡：支出为主数字，收入 / 结余 / 笔数并列；转账单独一行且不计入收支。 */
export function QueryOverviewCard({
  stats,
  rangeLabelText,
}: QueryOverviewCardProps) {
  const styles = useStyles();
  const expense = stats?.expense.total ?? 0;
  const income = stats?.income.total ?? 0;
  const transferTotal = stats?.transfer.total ?? 0;
  const transferCount = stats?.transfer.count ?? 0;
  const recordCount =
    (stats?.expense.count ?? 0) + (stats?.income.count ?? 0) + transferCount;
  const hasRecords = recordCount > 0;
  const amountParts = formatAmountParts(expense);

  return (
    <Card style={styles.card} styles={{ body: styles.body }}>
      <Row align="end" justify="between" gap="small">
        <Column gap="small" style={styles.labelColumn}>
          <Text size="sm" color="secondary">
            支出
          </Text>
          <Text size="xs" color="tertiary">
            {rangeLabelText} · {recordCount} 笔
          </Text>
        </Column>
        {hasRecords ? (
          <Text size="h2" weight="bold" color="error" style={styles.heroAmount}>
            <Text size="lg" weight="semibold" color="error">
              ¥
            </Text>
            {amountParts.integer}
            <Text size="lg" weight="semibold" color="error">
              .{amountParts.decimal}
            </Text>
          </Text>
        ) : (
          <Text size="h2" weight="bold" color="tertiary">
            —
          </Text>
        )}
      </Row>
      <Divider spacing="small" />
      <Row gap="normal">
        <Column gap="small" style={styles.metaItem}>
          <Text size="xs" color="tertiary">
            收入
          </Text>
          <Text
            size="md"
            weight="semibold"
            color="success"
            style={styles.numeric}
            numberOfLines={1}
          >
            {formatCurrency(income)}
          </Text>
        </Column>
        <Column gap="small" style={styles.metaItem}>
          <Text size="xs" color="tertiary">
            结余
          </Text>
          <Text
            size="md"
            weight="semibold"
            color="heading"
            style={styles.numeric}
            numberOfLines={1}
          >
            {formatSignedCurrency(income - expense)}
          </Text>
        </Column>
        <Column gap="small" style={styles.metaItem}>
          <Text size="xs" color="tertiary">
            笔数
          </Text>
          <Text
            size="md"
            weight="semibold"
            color="heading"
            style={styles.numeric}
            numberOfLines={1}
          >
            {recordCount} 笔
          </Text>
        </Column>
      </Row>
      {transferCount > 0 ? (
        <>
          <Divider spacing="small" />
          <Row align="center" justify="between" gap="small">
            <Text size="xs" color="tertiary">
              另有转账 {transferCount} 笔
            </Text>
            <Row align="center" gap="small">
              <Text
                size="sm"
                weight="semibold"
                color="primary"
                style={styles.numeric}
              >
                {formatCurrency(transferTotal)}
              </Text>
              <Text size="xs" color="tertiary">
                不计入收支
              </Text>
            </Row>
          </Row>
        </>
      ) : null}
    </Card>
  );
}
