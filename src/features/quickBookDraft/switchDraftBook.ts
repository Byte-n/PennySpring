import { QUICK_BOOK_DRAFT_STATUS } from '@pennyspring/api';

import { runQuickBookDraft } from '../../agent/headless/runQuickBookDraft';
import { quickBookDraftCache } from './draftCacheStorage';
import {
  createDraftBookTarget,
  isSameDraftBook,
  type DraftBookTarget,
} from './draftBook';

export interface SwitchQuickBookDraftOptions {
  draftId: string;
  target: DraftBookTarget;
}

/** 旧账本的类型/资产预设在新账本里无效，切换时一并重置。 */
const RESET_PRESET = { assetId: 0, typeId: 0 };

/**
 * 把草稿切换到另一个账本：按新账本重新生成。
 * 原有明细与手工修改会被覆盖；任何一笔已确认的草稿不允许切换。
 */
export async function switchQuickBookDraftBook(
  options: SwitchQuickBookDraftOptions,
): Promise<void> {
  const draft = await quickBookDraftCache.getById(options.draftId);
  const target = createDraftBookTarget(options.target);
  if (isSameDraftBook(draft.target, target)) {
    return;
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
}
