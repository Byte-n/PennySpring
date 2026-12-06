import React from 'react';
import { Column, Row, Text, Card, Divider } from '@pennyspring/ui';
import { createUseSheetStyle } from '@pennyspring/ui';
import { RecordRow, type RecordRowMetaMode } from './RecordRow';
import {
  formatAmount,
  formatWeekday,
  isSameDay,
  type DayGroup,
  type DetailListItem,
} from './detailData';

const PILL_RADIUS = 999;

const useStyles = createUseSheetStyle(token => ({
  dayHeader: {
    alignItems: 'center',
    backgroundColor: token.colorBgLayout,
    flexDirection: 'row',
    gap: token.marginXS,
    paddingHorizontal: token.padding,
    paddingTop: token.paddingSM,
    paddingBottom: token.paddingXS,
  },
  datePill: {
    alignItems: 'center',
    backgroundColor: token.colorBgContainer,
    borderRadius: PILL_RADIUS,
    flexDirection: 'row',
    gap: token.marginXXS,
    height: token.controlHeightXS,
    paddingHorizontal: token.paddingXS,
  },
  statChip: {
    alignItems: 'center',
    borderRadius: PILL_RADIUS,
    flexDirection: 'row',
    flexShrink: 1,
    gap: token.marginXXS / 2,
    height: token.controlHeightXS,
    paddingHorizontal: token.paddingXS,
  },
  statAmount: {
    flexShrink: 1,
    fontVariant: ['tabular-nums'],
  },
  statChipExpense: {
    backgroundColor: token.colorErrorBg,
  },
  statChipIncome: {
    backgroundColor: token.colorSuccessBg,
  },
  card: { marginHorizontal: token.padding, padding: 0, overflow: 'hidden' },
  cardBody: { gap: 0 },
  spacer: { flex: 1 },
}));

interface DayGroupHeaderProps {
  group: DayGroup<DetailListItem>;
  hidden?: boolean;
}

export function DayGroupHeader({ group, hidden = false }: DayGroupHeaderProps) {
  const styles = useStyles();
  const today = isSameDay(new Date(group.dayStart), new Date());

  return (
    <Row align="center" style={styles.dayHeader}>
      <Row align="center" style={styles.datePill}>
        <Text size="sm" weight="semibold" color="heading">
          {group.dayStart.formatDateBy('M月D日')}
        </Text>
        <Text size="xs" color="tertiary">
          {formatWeekday(group.dayStart)}
        </Text>
        {today ? (
          <Text size="xs" color="primary" weight="medium">
            今天
          </Text>
        ) : null}
      </Row>
      <Column style={styles.spacer} />
      {group.summary.expense > 0 ? (
        <Row style={[styles.statChip, styles.statChipExpense]}>
          <Text size="xs" color="errorText">
            支
          </Text>
          <Text
            numberOfLines={1}
            size="xs"
            color="errorText"
            style={styles.statAmount}
            weight="semibold"
          >
            {hidden ? '••••' : formatAmount(group.summary.expense)}
          </Text>
        </Row>
      ) : null}
      {group.summary.income > 0 ? (
        <Row style={[styles.statChip, styles.statChipIncome]}>
          <Text size="xs" color="successText">
            收
          </Text>
          <Text
            numberOfLines={1}
            size="xs"
            color="successText"
            style={styles.statAmount}
            weight="semibold"
          >
            {hidden ? '••••' : formatAmount(group.summary.income)}
          </Text>
        </Row>
      ) : null}
    </Row>
  );
}

interface DayGroupCardProps {
  group: DayGroup<DetailListItem>;
  onPressRecord: (recordId: number) => void;
  hidden?: boolean;
  metaMode?: RecordRowMetaMode;
}

export function DayGroupCard({
  group,
  onPressRecord,
  hidden = false,
  metaMode = 'time',
}: DayGroupCardProps) {
  const styles = useStyles();

  return (
    <Card
      variant="elevated"
      style={styles.card}
      styles={{ body: styles.cardBody }}
    >
      {group.records.map((view, index) => (
        <React.Fragment key={view.record.id}>
          {index > 0 ? <Divider spacing="none" /> : null}
          <RecordRow
            hidden={hidden}
            metaMode={metaMode}
            view={view}
            onPress={onPressRecord}
          />
        </React.Fragment>
      ))}
    </Card>
  );
}
