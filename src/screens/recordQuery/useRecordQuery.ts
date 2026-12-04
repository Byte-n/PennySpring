import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRequest } from 'ahooks';
import type {
  RecordQueryFilter,
  RecordQueryResult,
  RecordQueryRow,
  RecordStatsResult,
} from '@pennyspring/api';

import {
  useBookKey,
  useCurrentBookId,
  useGlobalApi,
} from '../../stores/bookStore';
import { useRecordVersion } from '../../stores/syncVersionStore';

/** 列表每页条数；加载更多按页追加。 */
const PAGE_LIMIT = 50;
const FIRST_PAGE = { limit: PAGE_LIMIT, offset: 0 } as const;

const EMPTY_QUERY_RESULT: RecordQueryResult = { rows: [], total: 0 };
const EMPTY_ROWS: readonly RecordQueryRow[] = [];

interface ExtraPages {
  /** 追加页所基于的第一页快照；与当前第一页不一致时整体作废。 */
  baseRows: readonly RecordQueryRow[];
  rows: RecordQueryRow[];
}

const EMPTY_EXTRA_PAGES: ExtraPages = { baseRows: EMPTY_ROWS, rows: [] };

/** 按 record.id 去重合并，保留首次出现顺序。 */
function mergeRows(
  current: readonly RecordQueryRow[],
  incoming: readonly RecordQueryRow[],
): RecordQueryRow[] {
  const seen = new Set(current.map(row => row.record.id));
  const merged = [...current];
  for (const row of incoming) {
    if (seen.has(row.record.id)) continue;
    seen.add(row.record.id);
    merged.push(row);
  }
  return merged;
}

export interface RecordQueryState {
  stats: RecordStatsResult | undefined;
  records: RecordQueryRow[];
  total: number;
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  refresh: () => void;
  error: Error | undefined;
}

/**
 * 查询页数据：统计与列表第一页分别请求，随账本、记录版本与筛选条件刷新；
 * 加载更多按第一页快照追加，筛选 / 账本 / 记录版本变化后丢弃旧页。
 * filter 必须由调用方保持引用稳定（useMemo / state），否则 refreshDeps 会反复触发。
 */
export function useRecordQuery(filter: RecordQueryFilter): RecordQueryState {
  const globalApi = useGlobalApi();
  const bookKey = useBookKey();
  const bookId = useCurrentBookId();
  const recordVersion = useRecordVersion();

  const {
    data: stats,
    error: statsError,
    loading: statsLoading,
    refresh: refreshStats,
  } = useRequest<RecordStatsResult | undefined, []>(
    () =>
      bookId
        ? globalApi.record.getStats(bookId, {
            filter,
            timeZoneOffsetMinutes: new Date().getTimezoneOffset(),
          })
        : Promise.resolve(undefined),
    { refreshDeps: [bookKey, recordVersion, filter] },
  );

  const {
    data: firstPage = EMPTY_QUERY_RESULT,
    error: queryError,
    loading: queryLoading,
    refresh: refreshFirstPage,
  } = useRequest<RecordQueryResult, []>(
    () =>
      bookId
        ? globalApi.record.getQuery(bookId, filter, FIRST_PAGE)
        : Promise.resolve(EMPTY_QUERY_RESULT),
    { refreshDeps: [bookKey, recordVersion, filter] },
  );

  const [extraPages, setExtraPages] = useState<ExtraPages>(EMPTY_EXTRA_PAGES);
  const [loadingMore, setLoadingMore] = useState(false);
  // 筛选 / 账本 / 记录版本变化时递增，使进行中的加载更多结果失效。
  const querySessionRef = useRef(0);

  useEffect(() => {
    querySessionRef.current += 1;
    setLoadingMore(false);
    setExtraPages(EMPTY_EXTRA_PAGES);
  }, [bookKey, recordVersion, filter]);

  const appendedRows = useMemo(
    () =>
      extraPages.baseRows === firstPage.rows ? extraPages.rows : EMPTY_ROWS,
    [extraPages, firstPage.rows],
  );

  const records = useMemo(
    () =>
      appendedRows.length > 0
        ? [...firstPage.rows, ...appendedRows]
        : firstPage.rows,
    [appendedRows, firstPage.rows],
  );

  const total = firstPage.total;
  const hasMore = records.length < total;

  const loadMore = useCallback(async () => {
    if (bookId === null || loadingMore || records.length >= total) return;

    const session = querySessionRef.current;
    const baseRows = firstPage.rows;
    setLoadingMore(true);
    try {
      const result = await globalApi.record.getQuery(bookId, filter, {
        limit: PAGE_LIMIT,
        offset: records.length,
      });
      if (querySessionRef.current !== session) return;
      // offset 期间数据可能变动，追加页按 id 去重，保留首次出现的顺序。
      const mergedRows = mergeRows(records, result.rows);
      setExtraPages({
        baseRows,
        rows: mergedRows.slice(baseRows.length),
      });
    } finally {
      if (querySessionRef.current === session) {
        setLoadingMore(false);
      }
    }
  }, [bookId, filter, firstPage.rows, globalApi, loadingMore, records, total]);

  const refresh = useCallback(() => {
    // 下拉刷新 / 错误重试都回到第一页，并让进行中的加载更多失效。
    querySessionRef.current += 1;
    setLoadingMore(false);
    setExtraPages(EMPTY_EXTRA_PAGES);
    refreshStats();
    refreshFirstPage();
  }, [refreshStats, refreshFirstPage]);

  return {
    stats,
    records,
    total,
    loading: statsLoading || queryLoading,
    loadingMore,
    hasMore,
    loadMore,
    refresh,
    error: statsError ?? queryError,
  };
}
