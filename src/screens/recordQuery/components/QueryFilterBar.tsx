import React from 'react';
import { ScrollView } from 'react-native';
import { Column, Icon } from '@pennyspring/ui';
import { createUseSheetStyle } from '@pennyspring/ui';

import type { QueryConditionChip, QueryConditionTarget } from '../queryFilter';
import { ConditionChip, QueryChip } from './QueryChip';

const useStyles = createUseSheetStyle(token => ({
  container: {
    paddingVertical: token.paddingXS,
    gap: token.marginXS,
  },
  rowContent: {
    gap: token.marginXS,
    paddingHorizontal: token.padding,
  },
}));

interface QueryFilterBarProps {
  timeLabelText: string;
  categorySummaryText: string;
  isTimeActive: boolean;
  isCategoryActive: boolean;
  activeCount: number;
  conditionChips: readonly QueryConditionChip[];
  onOpenFilter: () => void;
  onRemoveCondition: (target: QueryConditionTarget) => void;
}

/** 顶部筛选条：三个入口 chip + 可单独移除的已生效条件 chips。 */
export function QueryFilterBar({
  timeLabelText,
  categorySummaryText,
  isTimeActive,
  isCategoryActive,
  activeCount,
  conditionChips,
  onOpenFilter,
  onRemoveCondition,
}: QueryFilterBarProps) {
  const styles = useStyles();
  const hasConditions = conditionChips.length > 0;

  return (
    <Column style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.rowContent}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        <QueryChip
          labelText={timeLabelText}
          selected={isTimeActive}
          prefix={<Icon color="tertiary" icon="calendar" size="small" />}
          suffix={<Icon color="tertiary" icon="caret-down" size="small" />}
          onPress={onOpenFilter}
          testID="query-filter-time"
        />
        <QueryChip
          labelText={categorySummaryText}
          selected={isCategoryActive}
          suffix={<Icon color="tertiary" icon="caret-down" size="small" />}
          onPress={onOpenFilter}
          testID="query-filter-category"
        />
        <QueryChip
          labelText="筛选"
          selected={activeCount > 0}
          prefix={<Icon color="tertiary" icon="filter" size="small" />}
          badgeCount={activeCount}
          onPress={onOpenFilter}
          testID="query-filter-open"
        />
      </ScrollView>
      {hasConditions ? (
        <ScrollView
          contentContainerStyle={styles.rowContent}
          horizontal
          showsHorizontalScrollIndicator={false}
        >
          {conditionChips.map(chip => (
            <ConditionChip
              key={chip.key}
              labelText={chip.labelText}
              testID={`query-condition-${chip.key}`}
              onRemove={() => onRemoveCondition(chip.target)}
            />
          ))}
        </ScrollView>
      ) : null}
    </Column>
  );
}
