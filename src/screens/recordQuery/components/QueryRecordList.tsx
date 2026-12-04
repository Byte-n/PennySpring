import React from 'react';
import { Button } from '@pennyspring/ui';
import { createUseSheetStyle } from '@pennyspring/ui';
import type { RecordQueryRow } from '@pennyspring/api';

import {
  DayGroupCard,
  DayGroupHeader,
} from '../../home/tabs/detail/DayGroupCard';
import { groupByDay } from '../../home/tabs/detail/detailData';

const useStyles = createUseSheetStyle(token => ({
  loadMore: {
    marginHorizontal: token.padding,
    marginTop: token.paddingXS,
  },
}));

interface QueryRecordListProps {
  records: readonly RecordQueryRow[];
  total: number;
  hasMore: boolean;
  loadingMore: boolean;
  onPressRecord: (recordId: number) => void;
  onLoadMore: () => void;
}

/** 按日分组的查询结果列表，底部提供加载更多入口。 */
export function QueryRecordList({
  records,
  total,
  hasMore,
  loadingMore,
  onPressRecord,
  onLoadMore,
}: QueryRecordListProps) {
  const styles = useStyles();
  const groups = groupByDay(records);

  return (
    <>
      {groups.flatMap(group => [
        <DayGroupHeader key={`header-${group.dayStart}`} group={group} />,
        <DayGroupCard
          key={`card-${group.dayStart}`}
          group={group}
          metaMode="asset"
          onPressRecord={onPressRecord}
        />,
      ])}
      {hasMore ? (
        <Button
          block
          loading={loadingMore}
          style={styles.loadMore}
          onPress={onLoadMore}
        >
          加载更多 · 还有 {total - records.length} 条
        </Button>
      ) : null}
    </>
  );
}
