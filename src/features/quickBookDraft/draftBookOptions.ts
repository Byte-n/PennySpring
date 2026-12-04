import { BOOK_TYPE, localApi } from '@pennyspring/api';

import { getRemoteApi } from '../../stores/bookStore';
import {
  getServerToken,
  rehydrateNetworkBooks,
  useNetworkBookStore,
  type NetworkBookRef,
} from '../../stores/networkBookStore';
import { resolveDraftModelStatus } from './draftModelStatus';
import type { DraftBookTarget } from './draftBook';

export interface DraftBookOption {
  target: DraftBookTarget;
  /** 空串表示可选；非空为不可选原因。 */
  unavailableReason: string;
}

async function localOption(
  bookId: number,
  bookName: string,
): Promise<DraftBookOption> {
  const status = await resolveDraftModelStatus(localApi, bookId);
  return {
    target: {
      kind: BOOK_TYPE.local,
      serverUrl: '',
      booksId: bookId,
      bookName,
    },
    unavailableReason: status.ok ? '' : status.reason,
  };
}

async function remoteOption(ref: NetworkBookRef): Promise<DraftBookOption> {
  const fallbackName = `网络账本 #${ref.bookId}`;
  const fallbackTarget: DraftBookTarget = {
    kind: BOOK_TYPE.remote,
    serverUrl: ref.serverUrl,
    booksId: ref.bookId,
    bookName: fallbackName,
  };
  const token = getServerToken(ref.serverUrl);
  if (token === '') {
    return {
      target: fallbackTarget,
      unavailableReason: '服务器访问令牌未配置',
    };
  }
  const api = getRemoteApi(ref.serverUrl, token);
  let bookName = fallbackName;
  try {
    const book = await api.book.getById(ref.bookId);
    if (book === null) {
      return {
        target: fallbackTarget,
        unavailableReason: '账本不存在或无权访问',
      };
    }
    bookName = book.name;
  } catch {
    return { target: fallbackTarget, unavailableReason: '无法连接服务器' };
  }
  const status = await resolveDraftModelStatus(api, ref.bookId);
  return {
    target: { ...fallbackTarget, bookName },
    unavailableReason: status.ok ? '' : status.reason,
  };
}

async function loadRemoteOptions(): Promise<DraftBookOption[]> {
  await rehydrateNetworkBooks();
  const refs = useNetworkBookStore.getState().refs;
  return Promise.all(refs.map(remoteOption));
}

/** 草稿换账本的候选列表：本地账本在前、网络账本在后，附带不可用原因。 */
export async function loadDraftBookOptions(): Promise<DraftBookOption[]> {
  const [localBooks, remoteOptions] = await Promise.all([
    localApi.book.getAll().catch(() => []),
    loadRemoteOptions(),
  ]);
  const localOptions = await Promise.all(
    localBooks.map(book => localOption(book.id, book.name)),
  );
  return [...localOptions, ...remoteOptions];
}
