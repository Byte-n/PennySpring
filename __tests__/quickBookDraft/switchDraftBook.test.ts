jest.mock('../../src/features/quickBookDraft/draftCacheStorage', () => ({
  quickBookDraftCache: {
    getById: jest.fn(),
    retarget: jest.fn(),
  },
}));

jest.mock('../../src/agent/headless/runQuickBookDraft', () => ({
  runQuickBookDraft: jest.fn(async () => undefined),
}));

jest.mock('../../src/features/quickBookDraft/bookApi', () => ({
  resolveBookApi: jest.fn(),
}));

jest.mock('../../src/features/quickBookDraft/remapDraftToBook', () => ({
  remapDraftToBook: jest.fn(),
}));

import { runQuickBookDraft } from '../../src/agent/headless/runQuickBookDraft';
import { resolveBookApi } from '../../src/features/quickBookDraft/bookApi';
import { quickBookDraftCache } from '../../src/features/quickBookDraft/draftCacheStorage';
import type { DraftBookTarget } from '../../src/features/quickBookDraft/draftBook';
import { remapDraftToBook } from '../../src/features/quickBookDraft/remapDraftToBook';
import {
  formatDraftBookSwitchMessage,
  switchQuickBookDraftBook,
} from '../../src/features/quickBookDraft/switchDraftBook';

const mockGetById = quickBookDraftCache.getById as jest.Mock;
const mockRetarget = quickBookDraftCache.retarget as jest.Mock;
const mockRunQuickBookDraft = runQuickBookDraft as jest.Mock;
const mockResolveBookApi = resolveBookApi as jest.Mock;
const mockRemap = remapDraftToBook as jest.Mock;

const defaultTarget: DraftBookTarget = {
  kind: 'local',
  serverUrl: '',
  booksId: 1,
  bookName: '默认账本',
};

const familyTarget: DraftBookTarget = {
  kind: 'local',
  serverUrl: '',
  booksId: 2,
  bookName: '家庭账本',
};

const remoteTarget: DraftBookTarget = {
  kind: 'remote',
  serverUrl: 'https://example.com',
  booksId: 2,
  bookName: '网络账本',
};

const SOURCE_TYPES = [{ id: 11, booksId: 1, name: '午餐' }];
const TARGET_TYPES = [{ id: 111, booksId: 2, name: '午餐' }];
const SOURCE_TAGS = [{ id: 21, booksId: 1, name: '工作' }];
const TARGET_TAGS = [{ id: 121, booksId: 2, name: '工作' }];
const SOURCE_ASSETS = [{ id: 31, booksId: 1, name: '现金' }];
const TARGET_ASSETS = [{ id: 131, booksId: 2, name: '现金' }];

const REMAP_ITEMS = [{ status: 'pending', typeId: 111 }];
const REMAP_PRESET = { assetId: 0, typeId: 0 };

function makeApi(
  booksId: number,
  bookName: string,
  overrides: {
    types?: unknown[];
    tags?: unknown[];
    assets?: unknown[];
    bookMissing?: boolean;
  } = {},
) {
  return {
    book: {
      getById: jest.fn(async () =>
        overrides.bookMissing === true ? null : { id: booksId, name: bookName },
      ),
    },
    type: { getAll: jest.fn(async () => overrides.types ?? []) },
    tag: { getAll: jest.fn(async () => overrides.tags ?? []) },
    asset: { getByBook: jest.fn(async () => overrides.assets ?? []) },
  };
}

function makeDraft(
  overrides: Partial<{
    target: DraftBookTarget;
    status: string;
    items: Array<{ status: string }>;
    imagePath: string;
    source: string;
    preset: { assetId: number; typeId: number };
  }> = {},
) {
  return {
    id: 'draft-1',
    target: defaultTarget,
    status: 'pending',
    items: [{ status: 'pending' }],
    preset: { assetId: 31, typeId: 11 },
    imagePath: 'file:///data/user/0/app/files/draft-1.jpg',
    source: 'share',
    ...overrides,
  };
}

beforeEach(() => {
  mockGetById.mockReset();
  mockRetarget.mockReset();
  mockRunQuickBookDraft.mockReset();
  mockResolveBookApi.mockReset();
  mockRemap.mockReset();

  mockRetarget.mockResolvedValue(undefined);
  mockRunQuickBookDraft.mockResolvedValue(undefined);
  mockRemap.mockReturnValue({
    items: REMAP_ITEMS,
    preset: REMAP_PRESET,
    unmatchedItemCount: 0,
  });

  const defaultApi = makeApi(1, '默认账本', {
    types: SOURCE_TYPES,
    tags: SOURCE_TAGS,
    assets: SOURCE_ASSETS,
  });
  const familyApi = makeApi(2, '家庭账本', {
    types: TARGET_TYPES,
    tags: TARGET_TAGS,
    assets: TARGET_ASSETS,
  });
  const remoteApi = makeApi(2, '网络账本', {
    types: TARGET_TYPES,
    tags: TARGET_TAGS,
    assets: TARGET_ASSETS,
  });
  mockResolveBookApi.mockImplementation(async (target: DraftBookTarget) => {
    if (target.kind === 'remote') {
      return remoteApi;
    }
    return target.booksId === 1 ? defaultApi : familyApi;
  });
});

describe('switchQuickBookDraftBook', () => {
  it('remaps a pending draft into the target book without regenerating', async () => {
    mockGetById.mockResolvedValue(makeDraft());
    mockRemap.mockReturnValue({
      items: REMAP_ITEMS,
      preset: REMAP_PRESET,
      unmatchedItemCount: 2,
    });

    const result = await switchQuickBookDraftBook({
      draftId: 'draft-1',
      target: familyTarget,
    });

    expect(mockRunQuickBookDraft).not.toHaveBeenCalled();
    expect(mockRemap).toHaveBeenCalledWith({
      items: [{ status: 'pending' }],
      preset: { assetId: 31, typeId: 11 },
      source: {
        types: SOURCE_TYPES,
        tags: SOURCE_TAGS,
        assets: SOURCE_ASSETS,
      },
      target: {
        types: TARGET_TYPES,
        tags: TARGET_TAGS,
        assets: TARGET_ASSETS,
      },
    });
    expect(mockRetarget).toHaveBeenCalledWith({
      id: 'draft-1',
      target: familyTarget,
      items: REMAP_ITEMS,
      preset: REMAP_PRESET,
      resetAttachmentRef: false,
    });
    expect(result).toEqual({ unmatchedItemCount: 2 });
  });

  it('clears the attachment ref when switching across servers', async () => {
    mockGetById.mockResolvedValue(makeDraft());

    await switchQuickBookDraftBook({
      draftId: 'draft-1',
      target: remoteTarget,
    });

    expect(mockRetarget).toHaveBeenCalledWith(
      expect.objectContaining({ resetAttachmentRef: true }),
    );
  });

  it('regenerates a failed draft under the new book with a reset preset', async () => {
    mockGetById.mockResolvedValue(makeDraft({ status: 'failed' }));

    const result = await switchQuickBookDraftBook({
      draftId: 'draft-1',
      target: familyTarget,
    });

    expect(mockRemap).not.toHaveBeenCalled();
    expect(mockRetarget).not.toHaveBeenCalled();
    expect(mockRunQuickBookDraft).toHaveBeenCalledWith({
      draftId: 'draft-1',
      imagePath: 'file:///data/user/0/app/files/draft-1.jpg',
      target: familyTarget,
      preset: { assetId: 0, typeId: 0 },
      source: 'share',
    });
    expect(result).toEqual({ unmatchedItemCount: 0 });
  });

  it('reports a readable error when the source book cannot be read', async () => {
    mockGetById.mockResolvedValue(makeDraft());
    mockResolveBookApi.mockImplementation(async (target: DraftBookTarget) => {
      if (target.booksId === 1) {
        throw new Error('服务器访问令牌未配置');
      }
      return makeApi(2, '家庭账本');
    });

    await expect(
      switchQuickBookDraftBook({ draftId: 'draft-1', target: familyTarget }),
    ).rejects.toThrow('原账本读取失败：服务器访问令牌未配置');
    expect(mockRetarget).not.toHaveBeenCalled();
  });

  it('reports a readable error when the target book no longer exists', async () => {
    mockGetById.mockResolvedValue(makeDraft());
    mockResolveBookApi.mockImplementation(async (target: DraftBookTarget) =>
      target.booksId === 1
        ? makeApi(1, '默认账本')
        : makeApi(2, '家庭账本', { bookMissing: true }),
    );

    await expect(
      switchQuickBookDraftBook({ draftId: 'draft-1', target: familyTarget }),
    ).rejects.toThrow('目标账本读取失败：账本不存在或无权访问');
    expect(mockRetarget).not.toHaveBeenCalled();
  });

  it('does nothing when the draft already belongs to the target book', async () => {
    mockGetById.mockResolvedValue(makeDraft({ target: familyTarget }));

    await switchQuickBookDraftBook({
      draftId: 'draft-1',
      target: familyTarget,
    });

    expect(mockRunQuickBookDraft).not.toHaveBeenCalled();
    expect(mockRetarget).not.toHaveBeenCalled();
  });

  it('rejects when any item was already confirmed', async () => {
    mockGetById.mockResolvedValue(
      makeDraft({ items: [{ status: 'confirmed' }, { status: 'pending' }] }),
    );

    await expect(
      switchQuickBookDraftBook({ draftId: 'draft-1', target: familyTarget }),
    ).rejects.toThrow('草稿已有确认的记录，无法切换账本');
    expect(mockRunQuickBookDraft).not.toHaveBeenCalled();
    expect(mockRetarget).not.toHaveBeenCalled();
  });

  it('rejects while the draft is generating', async () => {
    mockGetById.mockResolvedValue(makeDraft({ status: 'generating' }));

    await expect(
      switchQuickBookDraftBook({ draftId: 'draft-1', target: familyTarget }),
    ).rejects.toThrow('草稿正在生成，请稍后再切换账本');
    expect(mockRunQuickBookDraft).not.toHaveBeenCalled();
  });

  it('rejects confirmed and discarded drafts', async () => {
    mockGetById.mockResolvedValue(makeDraft({ status: 'confirmed' }));

    await expect(
      switchQuickBookDraftBook({ draftId: 'draft-1', target: familyTarget }),
    ).rejects.toThrow('草稿状态不允许切换账本');

    mockGetById.mockResolvedValue(makeDraft({ status: 'discarded' }));

    await expect(
      switchQuickBookDraftBook({ draftId: 'draft-1', target: familyTarget }),
    ).rejects.toThrow('草稿状态不允许切换账本');
    expect(mockRunQuickBookDraft).not.toHaveBeenCalled();
  });

  it('requires a screenshot only when a failed draft needs regeneration', async () => {
    mockGetById.mockResolvedValue(
      makeDraft({ status: 'failed', imagePath: '' }),
    );

    await expect(
      switchQuickBookDraftBook({ draftId: 'draft-1', target: familyTarget }),
    ).rejects.toThrow('草稿缺少截图，无法切换账本');
    expect(mockRunQuickBookDraft).not.toHaveBeenCalled();
  });

  it('formats the switch message with the unmatched item count', () => {
    expect(formatDraftBookSwitchMessage('家庭账本', 0)).toBe(
      '已移到《家庭账本》',
    );
    expect(formatDraftBookSwitchMessage('家庭账本', 2)).toBe(
      '已移到《家庭账本》，2 笔需重新选择类型或标签',
    );
  });
});
