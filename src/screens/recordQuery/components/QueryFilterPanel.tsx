import React, { type ReactNode, useEffect, useMemo, useState } from 'react';
import { useRequest } from 'ahooks';
import {
  Button,
  CalendarPicker,
  Column,
  Input,
  Popup,
  Row,
  Text,
} from '@pennyspring/ui';
import { createUseSheetStyle } from '@pennyspring/ui';
import type { AssetRow, TagRow, TypeRow } from '@pennyspring/api';

import { useCurrentBookId, useGlobalApi } from '../../../stores/bookStore';
import {
  QUERY_CATEGORY_OPTIONS,
  QUERY_TIME_PRESETS,
  toRecordQueryFilter,
  type QueryUiFilter,
} from '../queryFilter';
import { QueryChip } from './QueryChip';

const PREVIEW_DEBOUNCE_MS = 250;
const PREVIEW_LIMIT = 1;
const PANEL_HEIGHT = '86%';
const PANEL_MAX_HEIGHT = '92%';

const useStyles = createUseSheetStyle(token => ({
  body: {
    gap: token.marginSM,
    paddingBottom: token.padding,
  },
  hint: {
    backgroundColor: token.colorFillQuaternary,
    borderRadius: token.borderRadius,
    paddingHorizontal: token.paddingSM,
    paddingVertical: token.paddingXS,
  },
  section: {
    gap: token.marginXS,
  },
  sectionHeader: {
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  amountInput: {
    flex: 1,
  },
  applyButton: {
    flex: 1,
  },
}));

function toggleValue<T>(values: readonly T[], value: T): T[] {
  return values.includes(value)
    ? values.filter(item => item !== value)
    : [...values, value];
}

interface FilterSectionProps {
  titleText: string;
  noteText?: string;
  children: ReactNode;
}

function FilterSection({ titleText, noteText, children }: FilterSectionProps) {
  const styles = useStyles();

  return (
    <Column style={styles.section}>
      <Row align="baseline" justify="between" style={styles.sectionHeader}>
        <Text size="sm" color="secondary">
          {titleText}
        </Text>
        {noteText ? (
          <Text size="xs" color="tertiary">
            {noteText}
          </Text>
        ) : null}
      </Row>
      {children}
    </Column>
  );
}

interface QueryFilterPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appliedFilter: QueryUiFilter;
  defaultFilter: QueryUiFilter;
  typeOptions: readonly TypeRow[];
  tagOptions: readonly TagRow[];
  assetOptions: readonly AssetRow[];
  onApply: (filter: QueryUiFilter) => void;
}

/**
 * 筛选浮层：草稿态与已应用态分离，浮层内改动只更新预览数量；
 * 确认后才把草稿写回页面筛选，重置只把草稿恢复为近 3 月默认。
 */
export function QueryFilterPanel({
  open,
  onOpenChange,
  appliedFilter,
  defaultFilter,
  typeOptions,
  tagOptions,
  assetOptions,
  onApply,
}: QueryFilterPanelProps) {
  const styles = useStyles();
  const globalApi = useGlobalApi();
  const bookId = useCurrentBookId();
  const [draft, setDraft] = useState<QueryUiFilter>(appliedFilter);

  useEffect(() => {
    if (open) {
      setDraft(appliedFilter);
    }
  }, [open, appliedFilter]);

  const draftResult = useMemo(() => toRecordQueryFilter(draft), [draft]);
  const draftFilter = 'filter' in draftResult ? draftResult.filter : undefined;
  const draftError = 'error' in draftResult ? draftResult.error : undefined;

  const { data: previewTotal, loading: previewLoading } = useRequest<
    number,
    []
  >(
    () =>
      bookId !== null && draftFilter
        ? globalApi.record
            .getQuery(bookId, draftFilter, {
              limit: PREVIEW_LIMIT,
              offset: 0,
            })
            .then(result => result.total)
        : Promise.resolve(0),
    {
      debounceWait: PREVIEW_DEBOUNCE_MS,
      ready: open && draftFilter !== undefined,
      refreshDeps: [draftFilter],
    },
  );

  const applyLabelText = draftError
    ? '修正后继续'
    : previewLoading || previewTotal === undefined
      ? '统计中…'
      : `查看 ${previewTotal} 条结果`;

  const handleApply = () => {
    if (draftError) return;
    onApply(draft);
  };

  const hasTypeOptions = typeOptions.length > 0;
  const hasTagOptions = tagOptions.length > 0;
  const hasAssetOptions = assetOptions.length > 0;

  return (
    <Popup.FloatingPanel
      bodyScrollable
      closeOnMaskClick
      height={PANEL_HEIGHT}
      keyboardAvoiding
      maxHeight={PANEL_MAX_HEIGHT}
      onOpenChange={onOpenChange}
      open={open}
      position="bottom"
      scrollEnabled
      titleText="筛选条件"
      styles={{ panelBody: styles.body }}
      renderFooter={() => (
        <>
          <Button onPress={() => setDraft(defaultFilter)} testID="filter-reset">
            重置
          </Button>
          <Button
            disabled={draftError !== undefined}
            loading={previewLoading}
            style={styles.applyButton}
            testID="filter-apply"
            type="primary"
            onPress={handleApply}
          >
            {applyLabelText}
          </Button>
        </>
      )}
    >
      <Column gap="normal">
        <Text size="xs" color="tertiary" style={styles.hint}>
          条件之间为「且」；同类多选为「任一」。改动只预览数量，确认后才生效。
        </Text>

        <FilterSection titleText="时间范围">
          <Row wrap gap="small">
            {QUERY_TIME_PRESETS.map(preset => (
              <QueryChip
                key={preset.value}
                labelText={preset.labelText}
                selected={draft.preset === preset.value}
                testID={`panel-preset-${preset.value}`}
                onPress={() =>
                  setDraft(previous => ({ ...previous, preset: preset.value }))
                }
              />
            ))}
          </Row>
          {draft.preset === 'custom' ? (
            <CalendarPicker.Range
              allowClear
              placeholder="选择日期范围"
              value={draft.customRange}
              onChange={range =>
                setDraft(previous => ({ ...previous, customRange: range }))
              }
            />
          ) : null}
        </FilterSection>

        <FilterSection titleText="分类">
          <Row wrap gap="small">
            {QUERY_CATEGORY_OPTIONS.map(option => (
              <QueryChip
                key={option.value}
                labelText={option.labelText}
                selected={draft.categories.includes(option.value)}
                testID={`panel-category-${option.value}`}
                onPress={() =>
                  setDraft(previous => ({
                    ...previous,
                    categories: toggleValue(previous.categories, option.value),
                  }))
                }
              />
            ))}
          </Row>
        </FilterSection>

        {hasTypeOptions ? (
          <FilterSection titleText="类型">
            <Row wrap gap="small">
              {typeOptions.map(type => (
                <QueryChip
                  key={type.id}
                  labelText={type.name}
                  selected={draft.typeIds.includes(type.id)}
                  testID={`panel-type-${type.id}`}
                  onPress={() =>
                    setDraft(previous => ({
                      ...previous,
                      typeIds: toggleValue(previous.typeIds, type.id),
                    }))
                  }
                />
              ))}
            </Row>
          </FilterSection>
        ) : null}

        {hasTagOptions ? (
          <FilterSection titleText="标签" noteText="命中任一">
            <Row wrap gap="small">
              {tagOptions.map(tag => (
                <QueryChip
                  key={tag.id}
                  labelText={`#${tag.name}`}
                  selected={draft.tagIds.includes(tag.id)}
                  testID={`panel-tag-${tag.id}`}
                  onPress={() =>
                    setDraft(previous => ({
                      ...previous,
                      tagIds: toggleValue(previous.tagIds, tag.id),
                    }))
                  }
                />
              ))}
            </Row>
          </FilterSection>
        ) : null}

        {hasAssetOptions ? (
          <FilterSection titleText="资产">
            <Row wrap gap="small">
              {assetOptions.map(asset => (
                <QueryChip
                  key={asset.id}
                  labelText={asset.name}
                  selected={draft.assetIds.includes(asset.id)}
                  testID={`panel-asset-${asset.id}`}
                  onPress={() =>
                    setDraft(previous => ({
                      ...previous,
                      assetIds: toggleValue(previous.assetIds, asset.id),
                    }))
                  }
                />
              ))}
            </Row>
          </FilterSection>
        ) : null}

        <FilterSection titleText="金额区间">
          <Row align="center" gap="small">
            <Input
              allowClear
              keyboardType="decimal-pad"
              placeholder="最小金额"
              style={styles.amountInput}
              testID="filter-min-amount"
              value={draft.minAmountText}
              onChange={value =>
                setDraft(previous => ({ ...previous, minAmountText: value }))
              }
            />
            <Text size="sm" color="tertiary">
              –
            </Text>
            <Input
              allowClear
              keyboardType="decimal-pad"
              placeholder="最大金额"
              style={styles.amountInput}
              testID="filter-max-amount"
              value={draft.maxAmountText}
              onChange={value =>
                setDraft(previous => ({ ...previous, maxAmountText: value }))
              }
            />
          </Row>
        </FilterSection>

        <FilterSection titleText="关键词">
          <Input
            allowClear
            placeholder="搜索备注、类型或资产"
            testID="filter-keyword"
            value={draft.keyword}
            onChange={value =>
              setDraft(previous => ({ ...previous, keyword: value }))
            }
          />
        </FilterSection>

        {draftError ? (
          <Text size="sm" color="error">
            {draftError}
          </Text>
        ) : null}
      </Column>
    </Popup.FloatingPanel>
  );
}
