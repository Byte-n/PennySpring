import React, { useMemo, useState } from 'react';
import { Pressable } from 'react-native';
import { BookOpenIcon } from 'phosphor-react-native';
import {
  Button,
  Column,
  Icon,
  ImagePreview,
  Loading,
  Row,
  Text,
} from '@pennyspring/ui';
import {
  QUICK_BOOK_DRAFT_STATUS,
  type AssetRow,
  type QuickBookDraftRow,
  type TagRow,
  type TypeRow,
} from '@pennyspring/api';

import {
  formatDraftAmount,
  formatDraftTimestamp,
  summarizeDraftTotals,
} from '../../../../features/quickBookDraft/draftLogic';
import { DraftItemRow } from './DraftItemRow';
import { useDraftTabStyles } from './draftTabStyles';

const IMAGE_BUTTON_HIT_SLOP = 12;
const BOOK_SWITCH_HIT_SLOP = 8;

interface DraftListCardProps {
  draft: QuickBookDraftRow;
  bookName: string;
  isBookMissing: boolean;
  typeMap: ReadonlyMap<number, TypeRow>;
  assetMap: ReadonlyMap<number, AssetRow>;
  tagMap: ReadonlyMap<number, TagRow>;
  isBusy: boolean;
  isRetrying: boolean;
  confirmingItemIndex: number | null;
  onDiscard: () => void;
  onRetry: () => void;
  onSwitchBook: () => void;
  onEditType: (itemIndex: number) => void;
  onEditAmount: (itemIndex: number) => void;
  onEditTags: (itemIndex: number) => void;
  onEditTime: (itemIndex: number) => void;
  onEditAsset: (itemIndex: number, role: 'from' | 'to') => void;
  onToggleAttach: (itemIndex: number, next: boolean) => void;
  onEdit: (itemIndex: number) => void;
  onConfirm: (itemIndex: number) => void;
}

type TotalTone = 'error' | 'success' | 'primary';

const TOTAL_TONE_LABEL_COLOR: Record<
  TotalTone,
  'errorText' | 'successText' | 'primaryText'
> = {
  error: 'errorText',
  success: 'successText',
  primary: 'primaryText',
};

export function DraftListCard({
  draft,
  bookName,
  isBookMissing,
  typeMap,
  assetMap,
  tagMap,
  isBusy,
  isRetrying,
  confirmingItemIndex,
  onDiscard,
  onRetry,
  onSwitchBook,
  onEditType,
  onEditAmount,
  onEditTags,
  onEditTime,
  onEditAsset,
  onToggleAttach,
  onEdit,
  onConfirm,
}: DraftListCardProps): React.ReactElement {
  const styles = useDraftTabStyles();
  const [previewOpen, setPreviewOpen] = useState(false);
  const isFailed = draft.status === QUICK_BOOK_DRAFT_STATUS.failed;
  const isGenerating = draft.status === QUICK_BOOK_DRAFT_STATUS.generating;
  const isPending = draft.status === QUICK_BOOK_DRAFT_STATUS.pending;
  const isConfirmed = draft.status === QUICK_BOOK_DRAFT_STATUS.confirmed;
  const canDiscard =
    draft.status !== QUICK_BOOK_DRAFT_STATUS.confirmed &&
    draft.status !== QUICK_BOOK_DRAFT_STATUS.discarded;
  const canSwitchBook =
    (isPending || isFailed) &&
    !isBusy &&
    !isRetrying &&
    !draft.items.some(item => item.status === 'confirmed');
  const displayTime = isFailed ? draft.updatedTime : draft.createdTime;
  const itemCount = draft.items.length;
  const progressText = isFailed
    ? '失败'
    : isGenerating
      ? '分析中'
      : itemCount === 0
        ? '暂无明细'
        : isConfirmed
          ? `全部完成 ${itemCount}/${itemCount}`
          : `已记账 ${draft.confirmedCount}/${itemCount}`;
  const hasProgress = isConfirmed || draft.confirmedCount > 0;
  const progressPillStyle = isFailed
    ? styles.statusPillError
    : isGenerating
      ? styles.statusPillInfo
      : hasProgress
        ? styles.statusPillSuccess
        : styles.statusPillMuted;
  const progressDotStyle = isFailed
    ? styles.statusDotError
    : isGenerating
      ? styles.statusDotInfo
      : hasProgress
        ? styles.statusDotSuccess
        : styles.statusDotMuted;
  const accentStyle = isFailed
    ? styles.cardAccentError
    : isGenerating
      ? styles.cardAccentInfo
      : hasProgress
        ? styles.cardAccentSuccess
        : styles.cardAccentPrimary;
  const progressTextColor = isFailed
    ? 'errorText'
    : isGenerating
      ? 'infoText'
      : hasProgress
        ? 'successText'
        : 'tertiary';
  const showImage = !isFailed && draft.imagePath !== '';
  const images = useMemo(
    () => (draft.imagePath === '' ? [] : [{ uri: draft.imagePath }]),
    [draft.imagePath],
  );
  const totals = useMemo(
    () => summarizeDraftTotals(draft.items, typeMap, draft.booksId),
    [draft.booksId, draft.items, typeMap],
  );
  const totalNodes: React.ReactNode[] = [];
  function addTotal(
    label: string,
    cents: number,
    tone: TotalTone,
    note?: string,
    key?: string,
  ): void {
    if (cents <= 0) {
      return;
    }
    totalNodes.push(
      <Row
        key={`total-${key}`}
        style={[
          styles.totalItem,
          tone === 'error'
            ? styles.totalItemExpense
            : tone === 'success'
              ? styles.totalItemIncome
              : styles.totalItemTransfer,
        ]}
      >
        <Text color={TOTAL_TONE_LABEL_COLOR[tone]} size="xs">
          {label}
        </Text>
        <Text
          color={tone}
          size="sm"
          style={styles.totalAmount}
          weight="semibold"
        >
          {formatDraftAmount(cents)}
        </Text>
        {note ? (
          <Text color="quaternary" size="xs" style={styles.totalNote}>
            {note}
          </Text>
        ) : null}
      </Row>,
    );
  }

  addTotal('支出合计', totals.expenseCents, 'error', undefined, 'expense');
  addTotal('收入合计', totals.incomeCents, 'success', undefined, 'income');
  addTotal('转账', totals.transferCents, 'primary', '（不计收支）', 'transfer');

  const showTotals = !isFailed && !isGenerating && itemCount > 1;

  return (
    <Column style={styles.card} testID={`draft-card-${draft.id}`}>
      <Row style={[styles.cardAccent, accentStyle]} />
      <Row align="center" justify="between" style={styles.cardHeader}>
        <Row align="center" gap="small" style={styles.headerLeft}>
          <Column align="center" justify="center" style={styles.bookBadge}>
            <Icon
              color="primary"
              icon={BookOpenIcon}
              size="normal"
              weight="duotone"
            />
          </Column>
          <Column style={styles.headerMain}>
            <Pressable
              accessibilityLabel={
                canSwitchBook ? `更换账本，当前记入${bookName}` : undefined
              }
              accessibilityRole={canSwitchBook ? 'button' : undefined}
              disabled={!canSwitchBook}
              hitSlop={BOOK_SWITCH_HIT_SLOP}
              onPress={onSwitchBook}
              style={styles.bookSwitch}
            >
              <Row style={styles.bookSwitchContent}>
                <Text
                  color={isBookMissing ? 'warningText' : 'heading'}
                  numberOfLines={1}
                  size="md"
                  style={styles.bookName}
                  weight="semibold"
                >
                  {bookName}
                </Text>
                {canSwitchBook ? (
                  <Icon color="tertiary" icon="caret-down" size="small" />
                ) : null}
              </Row>
            </Pressable>
            <Text color="tertiary" size="xs">
              {formatDraftTimestamp(displayTime)}
            </Text>
          </Column>
        </Row>
        <Row align="center" gap="small" style={styles.headerActions}>
          <Row align="center" style={[styles.statusPill, progressPillStyle]}>
            <Row style={[styles.statusDot, progressDotStyle]} />
            <Text color={progressTextColor} size="xs" weight="medium">
              {progressText}
            </Text>
          </Row>
          {showImage ? (
            <Pressable
              accessibilityLabel="查看原图"
              hitSlop={IMAGE_BUTTON_HIT_SLOP}
              onPress={() => setPreviewOpen(true)}
              style={({ pressed }) => [
                styles.imageButton,
                pressed ? styles.imageButtonPressed : null,
              ]}
            >
              <Icon color="tertiary" icon="image" size="small" />
              <Text color="tertiary" size="xs">
                原图
              </Text>
            </Pressable>
          ) : null}
        </Row>
      </Row>

      {isFailed ? (
        <Row align="center" style={styles.errorStrip}>
          <Icon color="errorText" icon="warning" size="small" />
          <Text
            color="errorText"
            numberOfLines={2}
            size="sm"
            style={styles.errorText}
          >
            {draft.errorText || '未能生成草稿，可重试或丢弃。'}
          </Text>
        </Row>
      ) : null}

      {isGenerating ? (
        <Row align="center" style={styles.generatingRow}>
          <Loading size="small" />
          <Text color="tertiary" size="xs">
            正在识别截图内容
          </Text>
        </Row>
      ) : null}

      {isPending ? (
        <Column style={styles.items}>
          {draft.items.map((item, index) => (
            <DraftItemRow
              assetMap={assetMap}
              booksId={draft.booksId}
              fallbackAttachImage={draft.attachImage}
              headerTime={draft.createdTime}
              isBookMissing={isBookMissing}
              isBusy={isBusy}
              isConfirming={confirmingItemIndex === index}
              isFirst={index === 0}
              item={item}
              key={`${draft.id}-${index}`}
              onConfirm={() => onConfirm(index)}
              onEdit={() => onEdit(index)}
              onEditAmount={() => onEditAmount(index)}
              onEditAsset={role => onEditAsset(index, role)}
              onEditTags={() => onEditTags(index)}
              onEditTime={() => onEditTime(index)}
              onEditType={() => onEditType(index)}
              onToggleAttach={next => onToggleAttach(index, next)}
              tagMap={tagMap}
              typeMap={typeMap}
            />
          ))}
        </Column>
      ) : null}

      {showTotals ? (
        <Row align="baseline" style={styles.totalStrip}>
          {totalNodes.length > 0 ? (
            totalNodes
          ) : (
            <Text color="tertiary" size="xs">
              合计待补全
            </Text>
          )}
        </Row>
      ) : null}

      {isBookMissing && isPending ? (
        <Text color="warningText" size="xs">
          目标账本当前不可用，请联网或切换账本后重试；也可以丢弃草稿。
        </Text>
      ) : null}

      {canDiscard || isFailed ? (
        <Row align="center" justify="between" style={styles.actions}>
          {canDiscard ? (
            <Button
              color="default"
              disabled={isRetrying || isBusy}
              onPress={onDiscard}
              size="small"
              type="text"
            >
              丢弃
            </Button>
          ) : (
            <Row />
          )}
          {isFailed ? (
            <Button
              disabled={isBusy}
              loading={isRetrying}
              onPress={onRetry}
              size="small"
              type="primary"
            >
              重试
            </Button>
          ) : null}
        </Row>
      ) : null}

      {showImage ? (
        <ImagePreview
          images={images}
          onCancel={() => setPreviewOpen(false)}
          onOpenChange={open => {
            if (!open) {
              setPreviewOpen(false);
            }
          }}
          open={previewOpen}
        />
      ) : null}
    </Column>
  );
}
