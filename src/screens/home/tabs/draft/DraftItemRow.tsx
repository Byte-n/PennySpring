import React from 'react';
import { Pressable } from 'react-native';
import { Button, Column, Icon, Row, Text } from '@pennyspring/ui';
import {
  RECORD_TYPE_CATEGORY,
  type AssetRow,
  type DraftItem,
  type TagRow,
  type TypeRow,
} from '@pennyspring/api';

import {
  formatDraftAmount,
  formatDraftItemTime,
  getDraftItemTypeLabel,
  isAbsorptionDraftType,
  isDraftItemComplete,
  isDraftTypeInBook,
} from '../../../../features/quickBookDraft/draftLogic';
import { useDraftTabStyles } from './draftTabStyles';

const CHIP_HIT_SLOP = 12;

type DraftItemFillTarget = 'type' | 'amount' | 'edit';

interface DraftItemRowProps {
  item: DraftItem;
  booksId: number;
  headerTime: number;
  fallbackAttachImage: boolean;
  typeMap: ReadonlyMap<number, TypeRow>;
  assetMap: ReadonlyMap<number, AssetRow>;
  tagMap: ReadonlyMap<number, TagRow>;
  isFirst: boolean;
  isBusy: boolean;
  isConfirming: boolean;
  isBookMissing: boolean;
  onEditType: () => void;
  onEditAmount: () => void;
  onEditTags: () => void;
  onEditTime: () => void;
  onEditAsset: (role: 'from' | 'to') => void;
  onToggleAttach: (next: boolean) => void;
  onEdit: () => void;
  onConfirm: () => void;
}

interface MissingChipProps {
  label: string;
  disabled: boolean;
  onPress: () => void;
}

function MissingChip({
  label,
  disabled,
  onPress,
}: MissingChipProps): React.ReactElement {
  const styles = useDraftTabStyles();
  return (
    <Pressable
      disabled={disabled}
      hitSlop={CHIP_HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [
        styles.missChip,
        disabled ? styles.missChipDisabled : null,
        pressed && !disabled ? styles.missChipPressed : null,
      ]}
    >
      <Text color="warningText" size="xs" weight="medium">
        {`+ ${label}`}
      </Text>
    </Pressable>
  );
}

function getFirstFillTarget(
  item: DraftItem,
  type: TypeRow | undefined,
  booksId: number,
): DraftItemFillTarget {
  if (!isDraftTypeInBook(type, booksId)) {
    return 'type';
  }
  if (isAbsorptionDraftType(type)) {
    return 'edit';
  }
  if (item.amountCents === null || item.amountCents <= 0) {
    return 'amount';
  }
  if (
    type.typeCategory === RECORD_TYPE_CATEGORY.transfer &&
    (item.assetId <= 0 ||
      item.intoAssetId <= 0 ||
      item.assetId === item.intoAssetId)
  ) {
    return 'edit';
  }
  return 'edit';
}

interface ItemTagsProps {
  tags: readonly TagRow[];
  extraCount: number;
  disabled: boolean;
  isReadonly: boolean;
  onPress: () => void;
}

function ItemTags({
  tags,
  extraCount,
  disabled,
  isReadonly,
  onPress,
}: ItemTagsProps): React.ReactElement {
  const styles = useDraftTabStyles();
  const content =
    tags.length === 0 ? (
      <Text color="tertiary" size="xs">
        + 标签
      </Text>
    ) : (
      <>
        <Text color="tertiary" size="xs">
          标签
        </Text>
        {tags.map(tag => (
          <Row key={tag.id} style={styles.tagChip}>
            <Text
              color="secondary"
              numberOfLines={1}
              size="xs"
              style={styles.tagText}
            >
              {tag.name}
            </Text>
          </Row>
        ))}
        {extraCount > 0 ? (
          <Text color="tertiary" size="xs">{`+${extraCount}`}</Text>
        ) : null}
      </>
    );

  if (isReadonly) {
    return (
      <Row style={styles.itemTags}>{tags.length > 0 ? content : null}</Row>
    );
  }

  return (
    <Pressable
      disabled={disabled}
      hitSlop={CHIP_HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [
        styles.itemTags,
        pressed && !disabled && tags.length > 0 ? styles.itemTagsPressed : null,
      ]}
    >
      {content}
    </Pressable>
  );
}

export function DraftItemRow({
  item,
  booksId,
  headerTime,
  fallbackAttachImage,
  typeMap,
  assetMap,
  tagMap,
  isFirst,
  isBusy,
  isConfirming,
  isBookMissing,
  onEditType,
  onEditAmount,
  onEditTags,
  onEditTime,
  onEditAsset,
  onToggleAttach,
  onEdit,
  onConfirm,
}: DraftItemRowProps): React.ReactElement {
  const styles = useDraftTabStyles();
  const type = typeMap.get(item.typeId);
  const isTypeValid = isDraftTypeInBook(type, booksId);
  const isConfirmed = item.status === 'confirmed';
  const isComplete = isDraftItemComplete(item, type, booksId);
  const isAbsorption = isAbsorptionDraftType(type);
  const isTransfer =
    isTypeValid && type.typeCategory === RECORD_TYPE_CATEGORY.transfer;
  const chipsDisabled = isBusy || isBookMissing;
  const timeText = formatDraftItemTime(item.recordTime, headerTime);
  const amountMissing = item.amountCents === null || item.amountCents <= 0;
  const attachImage = item.attachImage ?? fallbackAttachImage;
  const tags = item.tagIds
    .map(tagId => tagMap.get(tagId))
    .filter((tag): tag is TagRow => tag !== undefined);
  const visibleTags = tags.slice(0, 2);
  const extraTagCount = tags.length - visibleTags.length;
  const firstFill = isComplete ? null : getFirstFillTarget(item, type, booksId);
  const primaryLabel = isAbsorption
    ? '去关联'
    : isComplete
      ? '确定记账'
      : '补全';
  const primaryAction = isComplete
    ? onConfirm
    : isAbsorption || firstFill === 'edit'
      ? onEdit
      : firstFill === 'amount'
        ? onEditAmount
        : onEditType;

  const assetName = assetMap.get(item.assetId)?.name ?? item.assetName;
  const intoAssetName =
    assetMap.get(item.intoAssetId)?.name ?? item.intoAssetName;
  const metaNodes: React.ReactNode[] = [];

  function addSeparator(key: string): void {
    if (metaNodes.length > 0) {
      metaNodes.push(
        <Text color="quaternary" key={`sep-${key}`} size="xs">
          ·
        </Text>,
      );
    }
  }

  // 资产（或转账流向）与时间同处一行：资产居左，时间居右。
  const assetNode: React.ReactNode = isTransfer ? (
    <Row align="center" gap="small" style={styles.assetRoute}>
      {assetName && item.assetId > 0 ? (
        <Text
          color="secondary"
          numberOfLines={1}
          size="sm"
          style={styles.assetText}
        >
          {assetName}
        </Text>
      ) : (
        <MissingChip
          disabled={chipsDisabled || isConfirmed}
          label="转出资产"
          onPress={() => onEditAsset('from')}
        />
      )}
      <Text color="quaternary" size="xs">
        →
      </Text>
      {intoAssetName && item.intoAssetId > 0 ? (
        <Text
          color="secondary"
          numberOfLines={1}
          size="sm"
          style={styles.assetText}
        >
          {intoAssetName}
        </Text>
      ) : (
        <MissingChip
          disabled={chipsDisabled || isConfirmed}
          label="转入资产"
          onPress={() => onEditAsset('to')}
        />
      )}
    </Row>
  ) : item.assetId > 0 ? (
    <Text
      color="secondary"
      numberOfLines={1}
      size="xs"
      style={styles.assetText}
    >
      {assetName || '未关联资产'}
    </Text>
  ) : (
    <MissingChip
      disabled={chipsDisabled || isConfirmed}
      label={assetName ? `关联${assetName}` : '选择资产'}
      onPress={() => onEditAsset('from')}
    />
  );

  if (isAbsorption && !isConfirmed) {
    addSeparator('related');
    metaNodes.push(
      <Row key="related" style={styles.metaBadge}>
        <Text color="warningText" size="xs">
          需关联支出
        </Text>
      </Row>,
    );
  }

  if (item.remark) {
    addSeparator('remark');
    metaNodes.push(
      <Text
        color="tertiary"
        key="remark"
        numberOfLines={1}
        size="xs"
        style={styles.metaRemark}
      >
        {`备注：${item.remark}`}
      </Text>,
    );
  }

  if (item.chargeCents > 0) {
    addSeparator('charge');
    metaNodes.push(
      <Text
        color="warningText"
        key="charge"
        size="xs"
        style={styles.metaCharge}
      >
        {`手续费 ${formatDraftAmount(item.chargeCents)}`}
      </Text>,
    );
  }

  if (item.reimbursable) {
    addSeparator('reimb');
    metaNodes.push(
      <Row key="reimb" style={styles.metaBadge}>
        <Text color="warningText" size="xs">
          可报销
        </Text>
      </Row>,
    );
  }

  return (
    <Column style={[styles.itemBlock, isFirst ? null : styles.itemDivider]}>
      {/* 主行：左侧金额，中间类型/时间，右侧带图与操作 */}
      <Row align="stretch" gap="small" style={styles.itemMain}>
        {amountMissing ? (
          isConfirmed ? (
            <Column justify="center" style={styles.itemAmount}>
              <Text
                color="warningText"
                numberOfLines={1}
                size="xl"
                style={styles.num}
                weight="semibold"
              >
                {formatDraftAmount(0)}
              </Text>
            </Column>
          ) : (
            <Pressable
              disabled={chipsDisabled}
              hitSlop={CHIP_HIT_SLOP}
              onPress={onEditAmount}
              style={({ pressed }) => [
                styles.itemAmount,
                pressed && !chipsDisabled ? styles.textPressed : null,
              ]}
            >
              <Text
                color="warningText"
                numberOfLines={1}
                size="xl"
                style={styles.num}
                weight="semibold"
              >
                {formatDraftAmount(0)}
              </Text>
            </Pressable>
          )
        ) : isConfirmed ? (
          <Column justify="center" style={styles.itemAmount}>
            <Text
              color="tertiary"
              numberOfLines={1}
              size="xl"
              style={styles.num}
              weight="semibold"
            >
              {formatDraftAmount(item.amountCents)}
            </Text>
          </Column>
        ) : (
          <Pressable
            disabled={chipsDisabled}
            hitSlop={CHIP_HIT_SLOP}
            onPress={onEditAmount}
            style={({ pressed }) => [
              styles.itemAmount,
              pressed && !chipsDisabled ? styles.textPressed : null,
            ]}
          >
            <Text
              color="heading"
              numberOfLines={1}
              size="xl"
              style={styles.num}
              weight="semibold"
            >
              {formatDraftAmount(item.amountCents)}
            </Text>
          </Pressable>
        )}
        <Column justify="center" style={styles.itemInfo}>
          {isTypeValid ? (
            isConfirmed ? (
              <Text
                color="tertiary"
                numberOfLines={1}
                size="md"
                style={styles.itemType}
              >
                {getDraftItemTypeLabel(type, typeMap)}
              </Text>
            ) : (
              <Pressable
                disabled={chipsDisabled}
                hitSlop={CHIP_HIT_SLOP}
                onPress={onEditType}
                style={({ pressed }) => [
                  styles.inlinePressable,
                  pressed && !chipsDisabled ? styles.textPressed : null,
                ]}
              >
                <Text
                  color="heading"
                  numberOfLines={1}
                  size="md"
                  style={styles.itemType}
                  weight="medium"
                >
                  {getDraftItemTypeLabel(type, typeMap)}
                </Text>
              </Pressable>
            )
          ) : (
            <MissingChip
              disabled={chipsDisabled || isConfirmed}
              label="选择类型"
              onPress={onEditType}
            />
          )}
        </Column>
        <Row align="center" gap="small" style={styles.itemRight}>
          {isConfirmed ? (
            <Icon
              color={attachImage ? 'successText' : 'tertiary'}
              icon="image"
              size="small"
            />
          ) : (
            <Pressable
              disabled={chipsDisabled}
              hitSlop={CHIP_HIT_SLOP}
              onPress={() => onToggleAttach(!attachImage)}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && !chipsDisabled ? styles.iconButtonPressed : null,
              ]}
            >
              <Icon
                color={attachImage ? 'primary' : 'tertiary'}
                icon="image"
                size="small"
              />
            </Pressable>
          )}
          {isConfirmed ? (
            <Row style={styles.confirmedHint}>
              <Icon color="successText" icon="check-circle" size="small" />
              <Text color="successText" size="xs">
                已记账
              </Text>
            </Row>
          ) : (
            <Button
              disabled={chipsDisabled}
              loading={isConfirming}
              onPress={primaryAction}
              size="small"
              type="primary"
            >
              {primaryLabel}
            </Button>
          )}
        </Row>
      </Row>

      {/* 资产与时间同行，左右布局，位于标签行之上 */}
      <Row
        align="center"
        gap="small"
        justify="between"
        style={styles.itemAssetLine}
      >
        {assetNode}
        {timeText ? (
          isConfirmed ? (
            <Text color="tertiary" size="xs" style={styles.itemTime}>
              {timeText}
            </Text>
          ) : (
            <Pressable
              disabled={chipsDisabled}
              hitSlop={CHIP_HIT_SLOP}
              onPress={onEditTime}
              style={({ pressed }) => [
                styles.timePressable,
                pressed && !chipsDisabled ? styles.textPressed : null,
              ]}
            >
              <Text color="tertiary" size="xs" style={styles.itemTime}>
                {timeText}
              </Text>
            </Pressable>
          )
        ) : null}
      </Row>

      {isConfirmed && visibleTags.length === 0 ? null : (
        <Row align="center" gap="small" style={styles.itemToolbar}>
          <ItemTags
            disabled={chipsDisabled}
            extraCount={extraTagCount}
            isReadonly={isConfirmed}
            onPress={onEditTags}
            tags={visibleTags}
          />
          {isConfirmed ? null : (
            <Pressable
              disabled={chipsDisabled}
              hitSlop={CHIP_HIT_SLOP}
              onPress={onEdit}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && !chipsDisabled ? styles.iconButtonPressed : null,
              ]}
            >
              <Icon color="tertiary" icon="edit" size="small" />
            </Pressable>
          )}
        </Row>
      )}

      {metaNodes.length > 0 ? (
        <Row align="center" gap="small" style={styles.itemMeta}>
          {metaNodes}
        </Row>
      ) : null}
    </Column>
  );
}
