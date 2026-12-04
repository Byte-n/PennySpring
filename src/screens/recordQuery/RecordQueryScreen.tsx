import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useRequest } from 'ahooks';
import {
  Button,
  Column,
  Dialog,
  Empty,
  Loading,
  Segmented,
  Text,
  useToast,
} from '@pennyspring/ui';
import type { SegmentedValue } from '@pennyspring/ui';
import { createUseSheetStyle } from '@pennyspring/ui';
import type { AssetRow, TagRow, TypeRow } from '@pennyspring/api';

import { LoadErrorEmpty } from '../../components/LoadErrorEmpty';
import {
  ROOT_ROUTES,
  useNavigation,
  type RootStackParamList,
} from '../../navigation';
import {
  useBookKey,
  useBookStore,
  useCurrentBookId,
  useGlobalApi,
} from '../../stores/bookStore';
import {
  bumpRecordVersion,
  useRecordVersion,
} from '../../stores/syncVersionStore';
import { RecordDetailPanel } from '../home/tabs/detail/RecordDetailPanel';
import type {
  QueryAnalysisScope,
  QueryGroupDim,
  QueryTransferDirection,
  QueryTrendBucket,
} from './analysisModel';
import { QueryFilterBar } from './components/QueryFilterBar';
import { QueryFilterPanel } from './components/QueryFilterPanel';
import { QueryDistributionView } from './components/QueryDistributionView';
import { QueryOverviewCard } from './components/QueryOverviewCard';
import { QueryRecordList } from './components/QueryRecordList';
import { QueryTrendView } from './components/QueryTrendView';
import {
  addQueryCondition,
  buildConditionChips,
  countActiveConditions,
  createInitialUiFilter,
  DEFAULT_QUERY_PRESET,
  formatCategorySummary,
  formatTimeRangeLabel,
  presetRange,
  QUERY_CATEGORY_OPTIONS,
  removeQueryCondition,
  toRecordQueryFilter,
  type QueryConditionTarget,
  type QueryUiFilter,
} from './queryFilter';
import { useRecordQuery } from './useRecordQuery';

type RecordQueryRoute = RouteProp<
  RootStackParamList,
  typeof ROOT_ROUTES.RecordQuery
>;

type QueryViewKey = 'list' | 'group' | 'trend';

const VIEW_OPTIONS = [
  { value: 'list', labelText: '列表' },
  { value: 'group', labelText: '占比' },
  { value: 'trend', labelText: '趋势' },
];

function isQueryView(value: SegmentedValue): value is QueryViewKey {
  return value === 'list' || value === 'group' || value === 'trend';
}

interface HeaderResetButtonProps {
  onPress: () => void;
}

/** Stack 头部右侧「重置」；恢复近 3 月默认筛选。 */
function HeaderResetButton({ onPress }: HeaderResetButtonProps) {
  return (
    <Button size="small" testID="query-reset" type="text" onPress={onPress}>
      重置
    </Button>
  );
}

const useStyles = createUseSheetStyle(token => ({
  container: {
    flex: 1,
    backgroundColor: token.colorBgLayout,
  },
  content: {
    flexGrow: 1,
    paddingBottom: token.paddingLG,
    gap: token.paddingSM,
  },
  viewSwitch: {
    paddingHorizontal: token.padding,
  },
  state: {
    flexGrow: 1,
    paddingVertical: token.paddingLG,
  },
}));

/**
 * 查询页：筛选条 + 概览 + 列表 / 占比 / 趋势切换 + 记录详情。
 * 筛选浮层只改草稿，确认后写回已应用条件并重置分页；
 * 图例下钻锁定当前口径后把条件写回筛选并切回列表，不绕过已应用条件。
 */
export function RecordQueryScreen() {
  const styles = useStyles();
  const route = useRoute<RecordQueryRoute>();
  const navigation = useNavigation();
  const toast = useToast();
  const globalApi = useGlobalApi();
  const bookKey = useBookKey();
  const bookId = useCurrentBookId();
  const recordVersion = useRecordVersion();
  const currentBook = useBookStore(state => state.currentBook);

  const initialMonth = route.params?.initialMonth;
  // 入口月份只决定首次应用的条件；重置与账本切换恢复近 3 月默认。
  const entryFilter = useMemo(
    () => createInitialUiFilter(initialMonth),
    [initialMonth],
  );
  const defaultFilter = useMemo(() => createInitialUiFilter(), []);
  const [appliedFilter, setAppliedFilter] = useState(entryFilter);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [view, setView] = useState<QueryViewKey>('list');
  const [analysisScope, setAnalysisScope] =
    useState<QueryAnalysisScope>('expense');
  const [groupDim, setGroupDim] = useState<QueryGroupDim>('type');
  const [transferDirection, setTransferDirection] =
    useState<QueryTransferDirection>('out');
  const [trendBucket, setTrendBucket] = useState<QueryTrendBucket>('month');
  const [activeRecordId, setActiveRecordId] = useState<number | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);

  const queryFilter = useMemo(() => {
    const result = toRecordQueryFilter(appliedFilter);
    return 'filter' in result
      ? result.filter
      : { ...presetRange(DEFAULT_QUERY_PRESET, undefined) };
  }, [appliedFilter]);

  const {
    stats,
    records,
    total,
    loading,
    loadingMore,
    hasMore,
    loadMore,
    refresh,
    error,
  } = useRecordQuery(queryFilter);

  const { data: typeRows = [] } = useRequest<TypeRow[], []>(
    () => (bookId ? globalApi.type.getAll(bookId) : Promise.resolve([])),
    { refreshDeps: [bookKey, recordVersion] },
  );
  const { data: tagRows = [] } = useRequest<TagRow[], []>(
    () => (bookId ? globalApi.tag.getAll(bookId) : Promise.resolve([])),
    { refreshDeps: [bookKey, recordVersion] },
  );
  const { data: assetRows = [] } = useRequest<AssetRow[], []>(
    () => (bookId ? globalApi.asset.getByBook(bookId) : Promise.resolve([])),
    { refreshDeps: [bookKey, recordVersion] },
  );

  // 类型选项只列叶子类型：没有任何子项的行。
  const leafTypes = useMemo(() => {
    const parentIds = new Set(
      typeRows.map(type => type.parentId).filter(parentId => parentId !== 0),
    );
    return typeRows.filter(type => !parentIds.has(type.id));
  }, [typeRows]);

  const conditionLookup = useMemo(
    () => ({
      typeNameById: new Map(typeRows.map(type => [type.id, type.name])),
      tagNameById: new Map(tagRows.map(tag => [tag.id, tag.name])),
      assetNameById: new Map(assetRows.map(asset => [asset.id, asset.name])),
    }),
    [typeRows, tagRows, assetRows],
  );
  const conditionChips = useMemo(
    () => buildConditionChips(appliedFilter, conditionLookup),
    [appliedFilter, conditionLookup],
  );
  const activeCount = countActiveConditions(appliedFilter);
  const timeLabelText = formatTimeRangeLabel(appliedFilter);
  const categorySummaryText = formatCategorySummary(appliedFilter.categories);

  // 账本切换后，已应用筛选、浮层与详情都不能带入新账本。
  useEffect(() => {
    setAppliedFilter(defaultFilter);
    setIsFilterOpen(false);
    setActiveRecordId(null);
    setPendingDeleteId(null);
  }, [bookKey, defaultFilter]);

  const handleResetFilters = useCallback(() => {
    setAppliedFilter(defaultFilter);
    setIsFilterOpen(false);
  }, [defaultFilter]);

  const handleApplyFilter = useCallback((next: QueryUiFilter) => {
    setAppliedFilter(next);
    setIsFilterOpen(false);
  }, []);

  const handleRemoveCondition = useCallback((target: QueryConditionTarget) => {
    setAppliedFilter(previous => removeQueryCondition(previous, target));
  }, []);

  const handleOpenFilter = useCallback(() => setIsFilterOpen(true), []);

  const renderHeaderResetButton = useCallback(
    () => <HeaderResetButton onPress={handleResetFilters} />,
    [handleResetFilters],
  );

  useLayoutEffect(() => {
    navigation.setOptions({ headerRight: renderHeaderResetButton });
  }, [navigation, renderHeaderResetButton]);

  const handleViewChange = useCallback((value: SegmentedValue) => {
    if (isQueryView(value)) setView(value);
  }, []);

  // 图例下钻：锁定当前分析口径，再追加维度条件并切回列表。
  const handleDrill = useCallback(
    (target: QueryConditionTarget) => {
      setAppliedFilter(previous =>
        addQueryCondition({ ...previous, categories: [analysisScope] }, target),
      );
      setView('list');
    },
    [analysisScope],
  );

  const handleLoadMore = useCallback(async () => {
    try {
      await loadMore();
    } catch {
      toast.show({ messageText: '加载更多失败，请稍后重试', status: 'error' });
    }
  }, [loadMore, toast]);

  const closePanel = () => setActiveRecordId(null);

  const handleEdit = (recordId: number) => {
    closePanel();
    navigation.navigate(ROOT_ROUTES.AddRecord, { recordId });
  };

  const confirmDelete = async () => {
    const recordId = pendingDeleteId;
    setPendingDeleteId(null);
    if (!recordId) return;

    try {
      if (bookId === null) {
        toast.show({ messageText: '未找到当前账本' });
        return;
      }

      await globalApi.record.delete(recordId, bookId);
      closePanel();
      bumpRecordVersion();
      toast.show({ messageText: '已删除记录' });
    } catch {
      toast.show({ messageText: '删除失败，请稍后重试', status: 'error' });
    }
  };

  const errorDescriptionText =
    currentBook?.kind === 'remote'
      ? '请检查网络，并确认服务端已升级到支持查询的版本。'
      : '请检查网络或稍后重试。';

  const renderNoRecords = () => (
    <Empty
      action={
        <Button onPress={handleResetFilters} size="small" type="text">
          重置筛选
        </Button>
      }
      descriptionText="调整筛选条件，或清空部分条件再试。"
      style={styles.state}
      titleText="没有符合条件的记录"
    />
  );

  const renderList = () => {
    if (loading) {
      return <Loading variant="block" text="加载中" style={styles.state} />;
    }
    if (error) {
      return (
        <LoadErrorEmpty
          descriptionText={errorDescriptionText}
          onRetry={refresh}
          style={styles.state}
          titleText="查询数据加载失败"
        />
      );
    }
    if (records.length === 0) {
      return renderNoRecords();
    }

    return (
      <QueryRecordList
        hasMore={hasMore}
        loadingMore={loadingMore}
        records={records}
        total={total}
        onLoadMore={handleLoadMore}
        onPressRecord={setActiveRecordId}
      />
    );
  };

  const renderAnalysis = () => {
    if (!stats && loading) {
      return <Loading variant="block" text="加载中" style={styles.state} />;
    }
    if (!stats && error) {
      return (
        <LoadErrorEmpty
          descriptionText={errorDescriptionText}
          onRetry={refresh}
          style={styles.state}
          titleText="查询数据加载失败"
        />
      );
    }
    if (!stats) {
      return renderNoRecords();
    }

    const recordCount =
      stats.expense.count + stats.income.count + stats.transfer.count;
    if (recordCount === 0) {
      return renderNoRecords();
    }

    if (view === 'group') {
      return (
        <QueryDistributionView
          groupDim={groupDim}
          scope={analysisScope}
          stats={stats}
          transferDirection={transferDirection}
          onDrill={handleDrill}
          onGroupDimChange={setGroupDim}
          onScopeChange={setAnalysisScope}
          onTransferDirectionChange={setTransferDirection}
        />
      );
    }

    return (
      <QueryTrendView
        scope={analysisScope}
        stats={stats}
        trendBucket={trendBucket}
        onScopeChange={setAnalysisScope}
        onTrendBucketChange={setTrendBucket}
      />
    );
  };

  const renderBody = () => (view === 'list' ? renderList() : renderAnalysis());

  return (
    <Column style={styles.container}>
      <QueryFilterBar
        activeCount={activeCount}
        categorySummaryText={categorySummaryText}
        conditionChips={conditionChips}
        isCategoryActive={
          appliedFilter.categories.length > 0 &&
          appliedFilter.categories.length < QUERY_CATEGORY_OPTIONS.length
        }
        isTimeActive={appliedFilter.preset !== DEFAULT_QUERY_PRESET}
        timeLabelText={timeLabelText}
        onOpenFilter={handleOpenFilter}
        onRemoveCondition={handleRemoveCondition}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={refresh} />
        }
      >
        <QueryOverviewCard stats={stats} rangeLabelText={timeLabelText} />
        <Segmented
          block
          options={VIEW_OPTIONS}
          size="small"
          style={styles.viewSwitch}
          value={view}
          onChange={handleViewChange}
        />
        {renderBody()}
      </ScrollView>

      <QueryFilterPanel
        appliedFilter={appliedFilter}
        assetOptions={assetRows}
        defaultFilter={defaultFilter}
        open={isFilterOpen}
        tagOptions={tagRows}
        typeOptions={leafTypes}
        onApply={handleApplyFilter}
        onOpenChange={setIsFilterOpen}
      />
      <RecordDetailPanel
        open={activeRecordId !== null}
        recordId={activeRecordId}
        onDelete={setPendingDeleteId}
        onEdit={handleEdit}
        onOpenChange={open => {
          if (!open) closePanel();
        }}
      />

      <Dialog
        cancelText="取消"
        okDanger
        okText="删除"
        open={pendingDeleteId !== null}
        titleText="删除记录"
        onCancel={() => setPendingDeleteId(null)}
        onOk={confirmDelete}
      >
        <Text size="md" color="secondary">
          删除后无法恢复，这条记录的图片与标签关联也会一并移除。
        </Text>
      </Dialog>
    </Column>
  );
}
