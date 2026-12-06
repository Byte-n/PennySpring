import React, { useCallback, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useRequest } from 'ahooks';
import {
  Button,
  CalculatorInput,
  Column,
  DateTimePicker,
  Dialog,
  Empty,
  Icon,
  Loading,
  Row,
  TagPicker,
  Text,
  useToast,
} from '@pennyspring/ui';
import type {
  TagPickerOption,
  TagPickerTexts,
  TagPickerValue,
} from '@pennyspring/ui';
import {
  QUICK_BOOK_DRAFT_STATUS,
  RECORD_TYPE_CATEGORY,
  VISIBILITY,
  type Api,
  type AssetRow,
  type QuickBookDraftItemPatch,
  type TagRow,
  type TypeRow,
} from '@pennyspring/api';

import { runQuickBookDraft } from '../../../agent/headless/runQuickBookDraft';
import {
  draftTargetFromBookRef,
  resolveBookApi,
  resolveBookMedia,
} from '../../../features/quickBookDraft/bookApi';
import { confirmQuickBookDraftItem } from '../../../features/quickBookDraft/confirmDraft';
import {
  getDraftBookKey,
  type DraftBookTarget,
} from '../../../features/quickBookDraft/draftBook';
import {
  loadDraftBookOptions,
  type DraftBookOption,
} from '../../../features/quickBookDraft/draftBookOptions';
import {
  type QuickBookDraftRecord,
  quickBookDraftCache,
} from '../../../features/quickBookDraft/draftCacheStorage';
import {
  buildDraftConfirmInput,
  formatDraftAmount,
  isDraftItemComplete,
} from '../../../features/quickBookDraft/draftLogic';
import {
  deleteDraftImageFiles,
  deleteDraftImageIfConfirmed,
} from '../../../features/quickBookDraft/deleteDraftImages';
import { getDraftErrorMessage } from '../../../features/quickBookDraft/errorMessage';
import { seedPreviewDrafts } from '../../../features/quickBookDraft/previewDrafts';
import { reconcileInterruptedQuickBookDrafts } from '../../../features/quickBookDraft/reconcileInterruptedDrafts';
import {
  formatDraftBookSwitchMessage,
  switchQuickBookDraftBook,
} from '../../../features/quickBookDraft/switchDraftBook';
import type { MediaStore } from '../../../media';
import { ROOT_ROUTES, useNavigation } from '../../../navigation';
import { getBookKey, useBookStore } from '../../../stores/bookStore';
import {
  bumpDraftVersion,
  useDraftVersion,
} from '../../../stores/draftVersionStore';
import { bumpRecordVersion } from '../../../stores/syncVersionStore';
import { getPhosphorIconComponent } from '../../../constants/typeIconTree';
import { withTimeout } from '../../../utils/withTimeout';
import { filterTransferAssets } from '../../addRecord/addRecordDraft';
import { DraftAssetPicker } from './draft/DraftAssetPicker';
import { DraftBookPicker } from './draft/DraftBookPicker';
import { DraftListCard } from './draft/DraftListCard';
import { DraftTypePicker } from './draft/DraftTypePicker';
import { useDraftTabStyles } from './draft/draftTabStyles';

interface DraftTabData {
  drafts: QuickBookDraftRecord[];
  types: ReadonlyMap<number, TypeRow>;
  assets: ReadonlyMap<number, AssetRow>;
  tags: TagRow[];
  bookApi: Api | null;
  media: MediaStore | null;
  isBookAvailable: boolean;
}

interface DraftEditTarget {
  draftId: string;
  itemIndex: number;
}

type DraftAssetRole = 'from' | 'to';

interface DraftAssetEditTarget extends DraftEditTarget {
  role: DraftAssetRole;
}

const EMPTY_TYPE_MAP: ReadonlyMap<number, TypeRow> = new Map();
const EMPTY_ASSET_MAP: ReadonlyMap<number, AssetRow> = new Map();
const EMPTY_ASSETS: readonly AssetRow[] = [];
const EMPTY_BOOK_OPTIONS: DraftBookOption[] = [];
const EMPTY_DATA: DraftTabData = {
  drafts: [],
  types: EMPTY_TYPE_MAP,
  assets: EMPTY_ASSET_MAP,
  tags: [],
  bookApi: null,
  media: null,
  isBookAvailable: false,
};
const MISSING_BOOK_NAME = '目标账本';
const DRAFT_BOOK_TIMEOUT_MS = 4_000;
const TAG_PICKER_TEXTS: TagPickerTexts = {
  emptyText: '暂无标签，可在标签管理中新增',
  hiddenOptionsTitle: '已隐藏',
  loadingText: '标签加载中',
  optionsTitle: '标签',
};

function toMapById<T extends { id: number }>(
  rows: readonly T[],
): Map<number, T> {
  return new Map(rows.map(row => [row.id, row]));
}

function formatCentsAsExpression(cents: number | null): string {
  return cents !== null && cents > 0 ? String(cents / 100) : '';
}

function findEditItem(
  drafts: readonly QuickBookDraftRecord[],
  target: DraftEditTarget | null,
): QuickBookDraftRecord | undefined {
  if (target === null) {
    return undefined;
  }
  const draft = drafts.find(item => item.id === target.draftId);
  if (draft === undefined || draft.items[target.itemIndex] === undefined) {
    return undefined;
  }
  return draft;
}

async function loadDraftTabData(
  target: DraftBookTarget,
): Promise<DraftTabData> {
  const drafts = await quickBookDraftCache.list({ target });
  try {
    const [bookApi, media] = await Promise.all([
      resolveBookApi(target),
      resolveBookMedia(target),
    ]);
    const [book, types, assets, tags] = await withTimeout(
      Promise.all([
        bookApi.book.getById(target.booksId),
        bookApi.type.getAll(target.booksId),
        bookApi.asset.getByBook(target.booksId),
        bookApi.tag.getAll(target.booksId),
      ]),
      DRAFT_BOOK_TIMEOUT_MS,
      '目标账本连接超时',
    );
    return {
      drafts,
      types: toMapById(types),
      assets: toMapById(assets),
      tags,
      bookApi,
      media,
      isBookAvailable: book !== null,
    };
  } catch {
    return { ...EMPTY_DATA, drafts };
  }
}

export function DraftTabScreen(): React.ReactElement {
  const styles = useDraftTabStyles();
  const navigation = useNavigation();
  const toast = useToast();
  const draftVersion = useDraftVersion();
  const currentBook = useBookStore(state => state.currentBook);
  const currentBookRef = useBookStore(state => state.currentBookRef);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  // 忙碌状态按草稿维度记录，避免一笔草稿的写入影响其他草稿的按钮状态。
  const [busyDraftIds, setBusyDraftIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [confirming, setConfirming] = useState<DraftEditTarget | null>(null);
  const [tagEdit, setTagEdit] = useState<DraftEditTarget | null>(null);
  const [tagDraftIds, setTagDraftIds] = useState<number[]>([]);
  const [typeEdit, setTypeEdit] = useState<DraftEditTarget | null>(null);
  const [amountEdit, setAmountEdit] = useState<DraftEditTarget | null>(null);
  const [amountExpression, setAmountExpression] = useState('');
  const [timeEdit, setTimeEdit] = useState<DraftEditTarget | null>(null);
  const [timeDraft, setTimeDraft] = useState(() => new Date());
  const [assetEdit, setAssetEdit] = useState<DraftAssetEditTarget | null>(null);
  const [discardTarget, setDiscardTarget] =
    useState<QuickBookDraftRecord | null>(null);
  const [isDiscarding, setIsDiscarding] = useState(false);
  const [isSeedingPreview, setIsSeedingPreview] = useState(false);
  const [isBatchConfirming, setIsBatchConfirming] = useState(false);
  const [bookPickerDraftId, setBookPickerDraftId] = useState<string | null>(
    null,
  );
  const [bookPickerRequireModel, setBookPickerRequireModel] = useState(false);
  const hasFocusedRef = useRef(false);

  const target = useMemo(
    () =>
      currentBookRef === null
        ? null
        : draftTargetFromBookRef(currentBookRef, currentBook?.name ?? ''),
    [currentBook?.name, currentBookRef],
  );
  const targetKey = target === null ? '' : getDraftBookKey(target);

  const { data, loading, error, mutate, refresh } = useRequest(
    () =>
      target === null ? Promise.resolve(EMPTY_DATA) : loadDraftTabData(target),
    {
      refreshDeps: [draftVersion, targetKey],
    },
  );

  // 候选账本只在面板打开时按草稿 id 拉取；id 是唯一开关，数据回流为单向 state。
  const {
    data: loadedBookOptions,
    loading: isFetchingBookOptions,
    error: bookOptionsError,
  } = useRequest(
    () => loadDraftBookOptions({ requireModel: bookPickerRequireModel }),
    {
      ready: bookPickerDraftId !== null,
      refreshDeps: [bookPickerDraftId, bookPickerRequireModel],
      onError: loadError => {
        toast.show({
          messageText: getDraftErrorMessage(loadError, '加载账本失败'),
          status: 'error',
        });
      },
    },
  );
  const bookOptions = loadedBookOptions ?? EMPTY_BOOK_OPTIONS;
  const isLoadingBookOptions =
    isFetchingBookOptions ||
    (bookPickerDraftId !== null &&
      loadedBookOptions === undefined &&
      bookOptionsError === undefined);

  useFocusEffect(
    useCallback(() => {
      reconcileInterruptedQuickBookDrafts().catch(reconcileError => {
        console.error(
          'Quick book draft reconciliation failed:',
          reconcileError,
        );
      });
      if (hasFocusedRef.current) {
        refresh();
      } else {
        hasFocusedRef.current = true;
      }
    }, [refresh]),
  );

  const drafts = data?.drafts ?? EMPTY_DATA.drafts;
  const bookPickerDraft =
    bookPickerDraftId === null
      ? null
      : (drafts.find(draft => draft.id === bookPickerDraftId) ?? null);
  const tagMap = useMemo(
    () => new Map((data?.tags ?? []).map(tag => [tag.id, tag])),
    [data?.tags],
  );
  const typeRows = useMemo(
    () => Array.from((data?.types ?? EMPTY_TYPE_MAP).values()),
    [data?.types],
  );
  const tagPickerOptions = useMemo<TagPickerOption[]>(
    () =>
      (data?.tags ?? []).map(tag => ({
        hidden: tag.invisible === VISIBILITY.hidden,
        icon: tag.icon ? getPhosphorIconComponent(tag.icon) : undefined,
        labelText: tag.name,
        value: tag.id,
      })),
    [data?.tags],
  );
  const summary = useMemo(
    () => ({
      draftCount: drafts.length,
      itemCount: drafts.reduce((total, draft) => total + draft.items.length, 0),
    }),
    [drafts],
  );
  const batchStats = useMemo(() => {
    const types = data?.types ?? EMPTY_TYPE_MAP;
    let pendingCount = 0;
    let confirmableCount = 0;
    drafts.forEach(draft => {
      if (draft.status !== QUICK_BOOK_DRAFT_STATUS.pending) {
        return;
      }
      draft.items.forEach(item => {
        if (item.status === 'confirmed') {
          return;
        }
        pendingCount += 1;
        if (isDraftItemComplete(item, types.get(item.typeId), draft.booksId)) {
          confirmableCount += 1;
        }
      });
    });
    return { pendingCount, confirmableCount };
  }, [data?.types, drafts]);
  const batchConfirmLabel =
    batchStats.confirmableCount === batchStats.pendingCount
      ? '全部记账'
      : `仅记 ${batchStats.confirmableCount} 笔`;
  const batchConfirmDisabled =
    isBatchConfirming ||
    batchStats.confirmableCount === 0 ||
    data === undefined ||
    !data.isBookAvailable ||
    busyDraftIds.size > 0 ||
    confirming !== null ||
    retryingId !== null;

  const tagEditDraft = findEditItem(drafts, tagEdit);
  const tagEditItem =
    tagEditDraft && tagEdit ? tagEditDraft.items[tagEdit.itemIndex] : undefined;
  const typeEditDraft = findEditItem(drafts, typeEdit);
  const typeEditItem =
    typeEditDraft && typeEdit
      ? typeEditDraft.items[typeEdit.itemIndex]
      : undefined;
  const amountEditDraft = findEditItem(drafts, amountEdit);
  const amountEditItem =
    amountEditDraft && amountEdit
      ? amountEditDraft.items[amountEdit.itemIndex]
      : undefined;
  const timeEditDraft = findEditItem(drafts, timeEdit);
  const timeEditItem =
    timeEditDraft && timeEdit
      ? timeEditDraft.items[timeEdit.itemIndex]
      : undefined;
  const assetEditItem =
    assetEdit === null
      ? undefined
      : findEditItem(drafts, assetEdit)?.items[assetEdit.itemIndex];
  const assetEditType =
    assetEditItem === undefined
      ? undefined
      : data?.types.get(assetEditItem.typeId);
  const assetEditIsTransfer =
    assetEditType?.typeCategory === RECORD_TYPE_CATEGORY.transfer;
  const assetPickerAssets = useMemo(() => {
    if (assetEdit === null || assetEditItem === undefined) {
      return EMPTY_ASSETS;
    }
    const rows = Array.from((data?.assets ?? EMPTY_ASSET_MAP).values());
    if (assetEditIsTransfer && assetEditType !== undefined) {
      return filterTransferAssets(rows, assetEditType, assetEdit.role);
    }
    return rows.filter(asset => asset.invisible !== VISIBILITY.hidden);
  }, [
    assetEdit,
    assetEditItem,
    assetEditIsTransfer,
    assetEditType,
    data?.assets,
  ]);
  const assetPickerValue =
    assetEditItem === undefined
      ? 0
      : assetEdit?.role === 'to'
        ? assetEditItem.intoAssetId
        : assetEditItem.assetId;
  const assetPickerDisabledId =
    assetEditItem === undefined || !assetEditIsTransfer
      ? 0
      : assetEdit?.role === 'to'
        ? assetEditItem.assetId
        : assetEditItem.intoAssetId;

  const replaceItem = useCallback(
    (
      draftId: string,
      itemIndex: number,
      updatedItem: QuickBookDraftRecord['items'][number],
    ): void => {
      mutate(current =>
        current
          ? {
              ...current,
              drafts: current.drafts.map(currentDraft =>
                currentDraft.id === draftId
                  ? {
                      ...currentDraft,
                      items: currentDraft.items.map((item, index) =>
                        index === itemIndex ? updatedItem : item,
                      ),
                    }
                  : currentDraft,
              ),
            }
          : current,
      );
    },
    [mutate],
  );

  const markDraftBusy = useCallback((draftId: string, busy: boolean): void => {
    setBusyDraftIds(current => {
      if (current.has(draftId) === busy) {
        return current;
      }
      const next = new Set(current);
      if (busy) {
        next.add(draftId);
      } else {
        next.delete(draftId);
      }
      return next;
    });
  }, []);

  const applyItemPatch = useCallback(
    async (
      draft: QuickBookDraftRecord,
      itemIndex: number,
      patch: QuickBookDraftItemPatch,
    ): Promise<void> => {
      if (busyDraftIds.has(draft.id)) {
        return;
      }
      try {
        const updatedItem = await quickBookDraftCache.updateItem(
          draft.id,
          itemIndex,
          patch,
        );
        replaceItem(draft.id, itemIndex, updatedItem);
      } catch (patchError) {
        toast.show({
          messageText: getDraftErrorMessage(
            patchError,
            '保存草稿修改失败，请稍后再试',
          ),
          status: 'error',
        });
      }
    },
    [busyDraftIds, replaceItem, toast],
  );

  const handleRetry = useCallback(
    async (draft: QuickBookDraftRecord): Promise<void> => {
      if (retryingId !== null) {
        return;
      }
      setRetryingId(draft.id);
      try {
        await runQuickBookDraft({
          draftId: draft.id,
          imagePath: draft.imagePath,
          target: draft.target,
          preset: draft.preset,
        });
        toast.show({ messageText: '草稿已重新生成' });
      } catch (retryError) {
        toast.show({
          messageText: getDraftErrorMessage(retryError, '重试失败，请稍后再试'),
          status: 'error',
        });
      } finally {
        setRetryingId(null);
      }
    },
    [retryingId, toast],
  );

  const handleSwitchBook = useCallback(
    (bookTarget: DraftBookTarget): void => {
      const draftId = bookPickerDraftId;
      if (draftId === null) {
        return;
      }
      setBookPickerDraftId(null);
      switchQuickBookDraftBook({ draftId, target: bookTarget })
        .then(result => {
          toast.show({
            messageText: formatDraftBookSwitchMessage(
              bookTarget.bookName,
              result.unmatchedItemCount,
            ),
          });
        })
        .catch(switchError => {
          toast.show({
            messageText: getDraftErrorMessage(
              switchError,
              '切换账本失败，请稍后再试',
            ),
            status: 'error',
          });
        })
        .finally(() => {
          refresh();
        });
    },
    [bookPickerDraftId, refresh, toast],
  );

  const handleEditTags = useCallback(
    (draft: QuickBookDraftRecord, itemIndex: number): void => {
      const item = draft.items[itemIndex];
      setTagDraftIds(item ? [...item.tagIds] : []);
      setTagEdit({ draftId: draft.id, itemIndex });
    },
    [],
  );

  const handleTagChange = useCallback(
    (value: TagPickerValue[]): void => {
      if (tagEdit === null) {
        return;
      }
      const draft = drafts.find(item => item.id === tagEdit.draftId);
      if (draft === undefined) {
        return;
      }
      const tagIds = value.filter(
        (tagId): tagId is number => typeof tagId === 'number',
      );
      setTagDraftIds(tagIds);
      quickBookDraftCache
        .updateItem(draft.id, tagEdit.itemIndex, { tagIds })
        .then(updatedItem => {
          replaceItem(draft.id, tagEdit.itemIndex, updatedItem);
        })
        .catch(patchError => {
          toast.show({
            messageText: getDraftErrorMessage(
              patchError,
              '保存标签失败，请稍后再试',
            ),
            status: 'error',
          });
          const currentItem = draft.items[tagEdit.itemIndex];
          setTagDraftIds(currentItem ? [...currentItem.tagIds] : []);
        });
    },
    [drafts, replaceItem, tagEdit, toast],
  );

  const handleEditType = useCallback(
    (draft: QuickBookDraftRecord, itemIndex: number): void => {
      setTypeEdit({ draftId: draft.id, itemIndex });
    },
    [],
  );

  const handleSelectType = useCallback(
    (type: TypeRow): void => {
      if (typeEdit === null) {
        return;
      }
      const draft = drafts.find(item => item.id === typeEdit.draftId);
      if (draft === undefined) {
        return;
      }
      const isTransfer = type.typeCategory === RECORD_TYPE_CATEGORY.transfer;
      applyItemPatch(draft, typeEdit.itemIndex, {
        typeId: type.id,
        typeName: type.name,
        ...(isTransfer ? {} : { intoAssetId: 0, intoAssetName: '' }),
      }).catch(() => undefined);
    },
    [applyItemPatch, drafts, typeEdit],
  );

  const handleEditAmount = useCallback(
    (draft: QuickBookDraftRecord, itemIndex: number): void => {
      const item = draft.items[itemIndex];
      if (item === undefined) {
        return;
      }
      setAmountExpression(formatCentsAsExpression(item.amountCents));
      setAmountEdit({ draftId: draft.id, itemIndex });
    },
    [],
  );

  const handleAmountOk = useCallback(
    ({ result }: { result: number }): void => {
      if (amountEdit === null) {
        return;
      }
      const draft = drafts.find(item => item.id === amountEdit.draftId);
      if (draft === undefined) {
        return;
      }
      const cents = Math.round(result * 100);
      if (!Number.isFinite(cents) || cents <= 0) {
        toast.show({ messageText: '金额必须大于 0', status: 'error' });
        return;
      }
      applyItemPatch(draft, amountEdit.itemIndex, { amountCents: cents }).catch(
        () => undefined,
      );
      setAmountEdit(null);
    },
    [amountEdit, applyItemPatch, drafts, toast],
  );

  const handleEditTime = useCallback(
    (draft: QuickBookDraftRecord, itemIndex: number): void => {
      const item = draft.items[itemIndex];
      if (item === undefined) {
        return;
      }
      setTimeDraft(new Date(item.recordTime));
      setTimeEdit({ draftId: draft.id, itemIndex });
    },
    [],
  );

  const handleTimeOk = useCallback(
    (date: Date): void => {
      if (timeEdit === null) {
        return;
      }
      const draft = drafts.find(item => item.id === timeEdit.draftId);
      if (draft === undefined) {
        return;
      }
      applyItemPatch(draft, timeEdit.itemIndex, {
        recordTime: date.getTime(),
      }).catch(() => undefined);
      setTimeEdit(null);
    },
    [applyItemPatch, drafts, timeEdit],
  );

  const handleEditAsset = useCallback(
    (
      draft: QuickBookDraftRecord,
      itemIndex: number,
      role: DraftAssetRole,
    ): void => {
      setAssetEdit({ draftId: draft.id, itemIndex, role });
    },
    [],
  );

  const handleSelectAsset = useCallback(
    (asset: AssetRow): void => {
      if (assetEdit === null) {
        return;
      }
      const draft = drafts.find(item => item.id === assetEdit.draftId);
      if (draft === undefined) {
        return;
      }
      applyItemPatch(
        draft,
        assetEdit.itemIndex,
        assetEdit.role === 'to'
          ? { intoAssetId: asset.id, intoAssetName: asset.name }
          : { assetId: asset.id, assetName: asset.name },
      ).catch(() => undefined);
      setAssetEdit(null);
    },
    [assetEdit, applyItemPatch, drafts],
  );

  const handleToggleAttach = useCallback(
    (draft: QuickBookDraftRecord, itemIndex: number, next: boolean): void => {
      applyItemPatch(draft, itemIndex, { attachImage: next }).catch(
        () => undefined,
      );
    },
    [applyItemPatch],
  );

  const handleConfirmItem = useCallback(
    async (draft: QuickBookDraftRecord, itemIndex: number): Promise<void> => {
      if (
        busyDraftIds.has(draft.id) ||
        confirming !== null ||
        data === undefined
      ) {
        return;
      }
      const item = draft.items[itemIndex];
      if (item === undefined || item.status === 'confirmed') {
        return;
      }
      if (
        !data.isBookAvailable ||
        data.bookApi === null ||
        data.media === null
      ) {
        toast.show({
          messageText: '目标账本当前不可用，请联网或切换账本后重试',
          status: 'error',
        });
        return;
      }
      const type = data.types.get(item.typeId);
      if (!isDraftItemComplete(item, type, draft.booksId)) {
        toast.show({
          messageText: '该笔信息不完整，请点「补全」或铅笔编辑',
          status: 'error',
        });
        return;
      }
      if (type === undefined) {
        return;
      }

      markDraftBusy(draft.id, true);
      setConfirming({ draftId: draft.id, itemIndex });
      try {
        const input = buildDraftConfirmInput({
          item,
          type,
          booksId: draft.booksId,
        });
        await confirmQuickBookDraftItem({
          draftId: draft.id,
          itemIndex,
          target: draft.target,
          bookApi: data.bookApi,
          media: data.media,
          input,
        });
        bumpRecordVersion();
        bumpDraftVersion();
        await deleteDraftImageIfConfirmed(draft.id);
        setTagEdit(null);
        setTagDraftIds([]);
        setTypeEdit(null);
        setAmountEdit(null);
        setTimeEdit(null);
        setAssetEdit(null);
        await refresh();
        toast.show({
          messageText: `已记账：${type.name} ${formatDraftAmount(
            item.amountCents,
          )}`,
        });
      } catch (confirmError) {
        toast.show({
          messageText: getDraftErrorMessage(
            confirmError,
            '记账失败，请稍后重试',
          ),
          status: 'error',
        });
      } finally {
        markDraftBusy(draft.id, false);
        setConfirming(null);
      }
    },
    [busyDraftIds, confirming, data, markDraftBusy, refresh, toast],
  );

  const handleConfirmAll = useCallback(async (): Promise<void> => {
    if (isBatchConfirming || data === undefined) {
      return;
    }
    const { bookApi, media, types } = data;
    if (!data.isBookAvailable || bookApi === null || media === null) {
      toast.show({
        messageText: '目标账本当前不可用，请联网或切换账本后重试',
        status: 'error',
      });
      return;
    }

    const targets: {
      draft: QuickBookDraftRecord;
      itemIndex: number;
      type: TypeRow;
    }[] = [];
    drafts.forEach(draft => {
      if (draft.status !== QUICK_BOOK_DRAFT_STATUS.pending) {
        return;
      }
      draft.items.forEach((item, itemIndex) => {
        if (item.status === 'confirmed') {
          return;
        }
        const type = types.get(item.typeId);
        if (
          type === undefined ||
          !isDraftItemComplete(item, type, draft.booksId)
        ) {
          return;
        }
        targets.push({ draft, itemIndex, type });
      });
    });
    if (targets.length === 0) {
      return;
    }

    const draftIds = new Set(targets.map(entry => entry.draft.id));
    draftIds.forEach(draftId => markDraftBusy(draftId, true));
    setIsBatchConfirming(true);
    const confirmedDraftIds = new Set<string>();
    let successCount = 0;
    let failureCount = 0;
    try {
      for (const entry of targets) {
        const item = entry.draft.items[entry.itemIndex];
        if (item === undefined) {
          failureCount += 1;
          continue;
        }
        try {
          const input = buildDraftConfirmInput({
            item,
            type: entry.type,
            booksId: entry.draft.booksId,
          });
          await confirmQuickBookDraftItem({
            draftId: entry.draft.id,
            itemIndex: entry.itemIndex,
            target: entry.draft.target,
            bookApi,
            media,
            input,
          });
          successCount += 1;
          confirmedDraftIds.add(entry.draft.id);
        } catch {
          failureCount += 1;
        }
      }

      if (successCount > 0) {
        bumpRecordVersion();
        bumpDraftVersion();
        setTagEdit(null);
        setTagDraftIds([]);
        setTypeEdit(null);
        setAmountEdit(null);
        setTimeEdit(null);
        setAssetEdit(null);
        for (const draftId of confirmedDraftIds) {
          await deleteDraftImageIfConfirmed(draftId).catch(() => undefined);
        }
        await refresh();
      }
    } finally {
      draftIds.forEach(draftId => markDraftBusy(draftId, false));
      setIsBatchConfirming(false);
    }

    if (successCount === 0) {
      toast.show({
        messageText: '记账失败，请稍后重试',
        status: 'error',
      });
    } else if (failureCount > 0) {
      toast.show({
        messageText: `已记账 ${successCount} 笔，${failureCount} 笔失败`,
        status: 'error',
      });
    } else {
      toast.show({ messageText: `已记账 ${successCount} 笔` });
    }
  }, [data, drafts, isBatchConfirming, markDraftBusy, refresh, toast]);

  const handleOpenForm = useCallback(
    (draft: QuickBookDraftRecord, itemIndex: number): void => {
      navigation.navigate(ROOT_ROUTES.AddRecord, {
        draftId: draft.id,
        itemIndex,
      });
    },
    [navigation],
  );

  const handleDiscard = useCallback(async (): Promise<void> => {
    const draft = discardTarget;
    if (draft === null || isDiscarding) {
      return;
    }
    setIsDiscarding(true);
    try {
      const imagePaths = await quickBookDraftCache.discard(draft.id);
      await deleteDraftImageFiles(imagePaths);
      bumpDraftVersion();
      setDiscardTarget(null);
      await refresh();
      toast.show({ messageText: '草稿已丢弃' });
    } catch (discardError) {
      toast.show({
        messageText: getDraftErrorMessage(discardError, '丢弃失败，请稍后再试'),
        status: 'error',
      });
    } finally {
      setIsDiscarding(false);
    }
  }, [discardTarget, isDiscarding, refresh, toast]);

  const handleSeedPreview = useCallback((): void => {
    if (target === null || data === undefined || isSeedingPreview) {
      return;
    }
    setIsSeedingPreview(true);
    seedPreviewDrafts({
      target,
      types: Array.from((data?.types ?? EMPTY_TYPE_MAP).values()),
      assets: Array.from((data?.assets ?? EMPTY_ASSET_MAP).values()),
      tags: data?.tags ?? [],
    })
      .then(({ createdCount, skippedCount }) => {
        bumpDraftVersion();
        refresh();
        toast.show({
          messageText:
            skippedCount > 0
              ? `已生成 ${createdCount} 个示例草稿，${skippedCount} 个已确认示例被跳过`
              : `已生成 ${createdCount} 个示例草稿`,
        });
      })
      .catch(seedError => {
        toast.show({
          messageText: getDraftErrorMessage(seedError, '生成示例草稿失败'),
          status: 'error',
        });
      })
      .finally(() => {
        setIsSeedingPreview(false);
      });
  }, [
    data?.assets,
    data?.tags,
    data?.types,
    isSeedingPreview,
    refresh,
    target,
    toast,
  ]);

  const renderBody = (): React.ReactElement => {
    if (currentBookRef === null || target === null) {
      return (
        <Empty
          descriptionText="选择账本后，截图记账草稿会按账本展示。"
          style={styles.state}
          titleText="暂无当前账本"
        />
      );
    }
    if (loading && !data) {
      return <Loading style={styles.state} text="加载草稿" variant="block" />;
    }
    if (error) {
      return (
        <Empty
          action={
            <Button onPress={() => refresh()} type="text">
              重新加载
            </Button>
          }
          descriptionText="请检查本地数据后重试。"
          style={styles.state}
          titleText="草稿加载失败"
        />
      );
    }
    if (drafts.length === 0) {
      return (
        <Empty
          descriptionText="用悬浮球截图后，草稿会出现在这里。"
          style={styles.state}
          titleText="暂无草稿"
        />
      );
    }

    return (
      <>
        <Row align="center" justify="between" style={styles.overview}>
          <Row align="center" gap="small" style={styles.overviewInfo}>
            <Column
              align="center"
              justify="center"
              style={styles.overviewBadge}
            >
              <Icon color="primary" icon="list" size="large" />
            </Column>
            <Text
              color="heading"
              numberOfLines={1}
              size="sm"
              style={styles.overviewTitle}
              weight="semibold"
            >
              {`${summary.draftCount} 个草稿共 ${summary.itemCount} 笔`}
            </Text>
          </Row>
          {batchStats.pendingCount > 0 ? (
            <Button
              disabled={batchConfirmDisabled}
              icon="check"
              loading={isBatchConfirming}
              onPress={handleConfirmAll}
              size="small"
              type="primary"
            >
              {batchConfirmLabel}
            </Button>
          ) : null}
        </Row>
        {drafts.map(draft => {
          const bookName =
            draft.target.bookName || currentBook?.name || MISSING_BOOK_NAME;
          const isBookMissing = !(data?.isBookAvailable ?? false);
          const isBusy = busyDraftIds.has(draft.id) || retryingId === draft.id;
          return (
            <DraftListCard
              assetMap={data?.assets ?? EMPTY_ASSET_MAP}
              bookName={bookName}
              confirmingItemIndex={
                confirming !== null && confirming.draftId === draft.id
                  ? confirming.itemIndex
                  : null
              }
              draft={draft}
              isBookMissing={isBookMissing}
              isBusy={isBusy}
              isRetrying={retryingId === draft.id}
              key={draft.id}
              onConfirm={itemIndex => {
                handleConfirmItem(draft, itemIndex).catch(() => undefined);
              }}
              onDiscard={() => setDiscardTarget(draft)}
              onEdit={itemIndex => handleOpenForm(draft, itemIndex)}
              onEditAmount={itemIndex => handleEditAmount(draft, itemIndex)}
              onEditAsset={(itemIndex, role) =>
                handleEditAsset(draft, itemIndex, role)
              }
              onEditTags={itemIndex => handleEditTags(draft, itemIndex)}
              onEditTime={itemIndex => handleEditTime(draft, itemIndex)}
              onEditType={itemIndex => handleEditType(draft, itemIndex)}
              onRetry={() => handleRetry(draft)}
              onSwitchBook={() => {
                setBookPickerRequireModel(
                  draft.status === QUICK_BOOK_DRAFT_STATUS.failed,
                );
                setBookPickerDraftId(draft.id);
              }}
              onToggleAttach={(itemIndex, next) =>
                handleToggleAttach(draft, itemIndex, next)
              }
              tagMap={tagMap}
              typeMap={data?.types ?? EMPTY_TYPE_MAP}
            />
          );
        })}
      </>
    );
  };

  const bookKey = getBookKey(currentBookRef);
  const tagPickerValue: TagPickerValue[] = tagEdit !== null ? tagDraftIds : [];
  const typePickerValue = typeEditItem?.typeId ?? 0;

  return (
    <Column key={bookKey ?? 'no-book'} style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={refresh} />
        }
      >
        {__DEV__ ? (
          <Row align="center" justify="between" style={styles.summary}>
            <Text color="tertiary" size="xs">
              开发预览：写入覆盖各状态的示例草稿
            </Text>
            <Button
              disabled={
                isSeedingPreview || target === null || data === undefined
              }
              loading={isSeedingPreview}
              onPress={handleSeedPreview}
              size="small"
              type="text"
            >
              示例草稿
            </Button>
          </Row>
        ) : null}
        {renderBody()}
      </ScrollView>
      <TagPicker
        floatingPanelProps={{
          closeOnMaskClick: true,
          height: '50%',
          keyboardAvoiding: true,
          titleText: '选择标签',
        }}
        onChange={handleTagChange}
        onOpenChange={open => {
          if (!open) {
            setTagEdit(null);
            setTagDraftIds([]);
          }
        }}
        open={tagEdit !== null && tagEditItem !== undefined}
        options={tagPickerOptions}
        style={styles.hiddenTrigger}
        texts={TAG_PICKER_TEXTS}
        value={tagPickerValue}
      />
      <DraftTypePicker
        onCancel={() => setTypeEdit(null)}
        onSelect={handleSelectType}
        open={typeEdit !== null && typeEditItem !== undefined}
        types={typeRows}
        value={typePickerValue}
      />
      <DraftAssetPicker
        assets={assetPickerAssets}
        disabledAssetId={assetPickerDisabledId}
        onCancel={() => setAssetEdit(null)}
        onSelect={handleSelectAsset}
        open={assetEdit !== null && assetEditItem !== undefined}
        titleText={
          assetEdit?.role === 'to'
            ? '选择转入资产'
            : assetEditIsTransfer
              ? '选择转出资产'
              : '选择资产'
        }
        value={assetPickerValue}
      />
      <CalculatorInput.Popup
        onChange={setAmountExpression}
        onOk={handleAmountOk}
        onOpenChange={open => {
          if (!open) {
            setAmountEdit(null);
          }
        }}
        open={amountEdit !== null && amountEditItem !== undefined}
        value={amountExpression}
      />
      <DateTimePicker
        layout="calendar"
        onCancel={() => setTimeEdit(null)}
        onOk={handleTimeOk}
        onOpenChange={open => {
          if (!open) {
            setTimeEdit(null);
          }
        }}
        open={timeEdit !== null && timeEditItem !== undefined}
        precision="minute"
        style={styles.hiddenTrigger}
        titleText="选择记账时间"
        value={timeDraft}
      />
      <DraftBookPicker
        currentKey={targetKey}
        isLoading={isLoadingBookOptions}
        onCancel={() => setBookPickerDraftId(null)}
        onSelect={handleSwitchBook}
        open={bookPickerDraft !== null}
        options={bookOptions}
      />
      <Dialog
        cancelText="取消"
        okDanger
        okDisabled={isDiscarding}
        okText="丢弃"
        onCancel={() => {
          if (!isDiscarding) {
            setDiscardTarget(null);
          }
        }}
        onOk={handleDiscard}
        open={discardTarget !== null}
        titleText="丢弃草稿"
      >
        <Text color="secondary" size="md">
          丢弃后截图与草稿都会删除，已记账的记录不受影响。
        </Text>
      </Dialog>
    </Column>
  );
}
