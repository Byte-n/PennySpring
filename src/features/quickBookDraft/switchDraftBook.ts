import { QUICK_BOOK_DRAFT_STATUS } from '@pennyspring/api';

import { runQuickBookDraft } from '../../agent/headless/runQuickBookDraft';
import { withTimeout } from '../../utils/withTimeout';
import { resolveBookApi } from './bookApi';
import { quickBookDraftCache } from './draftCacheStorage';
import {
  createDraftBookTarget,
  isCrossServerDraftBook,
  isSameDraftBook,
  type DraftBookTarget,
} from './draftBook';
import { remapDraftToBook, type DraftBookCatalog } from './remapDraftToBook';

export interface SwitchQuickBookDraftOptions {
  draftId: string;
  target: DraftBookTarget;
}

export interface SwitchQuickBookDraftResult {
  /** 切换后仍需用户重新选择类型、资产或标签的笔数。 */
  unmatchedItemCount: number;
}

/** 失败草稿没有可用明细，只能按新账本重新生成，预设一并重置。 */
const RESET_PRESET = { assetId: 0, typeId: 0 };
const CATALOG_TIMEOUT_MS = 4_000;

export function formatDraftBookSwitchMessage(
  bookName: string,
  unmatchedItemCount: number,
): string {
  const base = `已移到《${bookName}》`;
  return unmatchedItemCount > 0
    ? `${base}，${unmatchedItemCount} 笔需重新选择类型或标签`
    : base;
}

async function loadBookCatalog(
  target: DraftBookTarget,
  label: '原账本' | '目标账本',
): Promise<DraftBookCatalog> {
  try {
    const api = await resolveBookApi(target);
    const [book, types, tags, assets] = await withTimeout(
      Promise.all([
        api.book.getById(target.booksId),
        api.type.getAll(target.booksId),
        api.tag.getAll(target.booksId),
        api.asset.getByBook(target.booksId),
      ]),
      CATALOG_TIMEOUT_MS,
      `${label}连接超时`,
    );
    if (book === null) {
      throw new Error('账本不存在或无权访问');
    }
    return { types, tags, assets };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${label}读取失败：${message}`);
  }
}

/**
 * 把草稿切换到另一个账本。
 *
 * 待确认草稿保留已有明细，按名称把类型、资产和标签映射到目标账本，
 * 匹配不到才留空；失败草稿没有明细可保留，仍按新账本重新生成。
 * 任何一笔已确认的草稿不允许切换。
 */
export async function switchQuickBookDraftBook(
  options: SwitchQuickBookDraftOptions,
): Promise<SwitchQuickBookDraftResult> {
  const draft = await quickBookDraftCache.getById(options.draftId);
  const target = createDraftBookTarget(options.target);
  if (isSameDraftBook(draft.target, target)) {
    return { unmatchedItemCount: 0 };
  }
  if (
    draft.status === QUICK_BOOK_DRAFT_STATUS.confirmed ||
    draft.status === QUICK_BOOK_DRAFT_STATUS.discarded
  ) {
    throw new Error('草稿状态不允许切换账本');
  }
  if (draft.status === QUICK_BOOK_DRAFT_STATUS.generating) {
    throw new Error('草稿正在生成，请稍后再切换账本');
  }
  if (draft.items.some(item => item.status === 'confirmed')) {
    throw new Error('草稿已有确认的记录，无法切换账本');
  }

  if (draft.status === QUICK_BOOK_DRAFT_STATUS.failed) {
    if (draft.imagePath === '') {
      throw new Error('草稿缺少截图，无法切换账本');
    }
    await runQuickBookDraft({
      draftId: draft.id,
      imagePath: draft.imagePath,
      target,
      preset: RESET_PRESET,
      source: draft.source,
    });
    return { unmatchedItemCount: 0 };
  }

  const [source, targetCatalog] = await Promise.all([
    loadBookCatalog(draft.target, '原账本'),
    loadBookCatalog(target, '目标账本'),
  ]);
  const remapped = remapDraftToBook({
    items: draft.items,
    preset: draft.preset,
    source,
    target: targetCatalog,
  });
  await quickBookDraftCache.retarget({
    id: draft.id,
    target,
    items: remapped.items,
    preset: remapped.preset,
    resetAttachmentRef: isCrossServerDraftBook(draft.target, target),
  });
  return { unmatchedItemCount: remapped.unmatchedItemCount };
}
