jest.mock('../../src/features/quickBookDraft/draftCacheStorage', () => ({
  quickBookDraftCache: {
    getById: jest.fn(),
  },
}));

jest.mock('../../src/agent/headless/runQuickBookDraft', () => ({
  runQuickBookDraft: jest.fn(async () => undefined),
}));

import { runQuickBookDraft } from '../../src/agent/headless/runQuickBookDraft';
import { quickBookDraftCache } from '../../src/features/quickBookDraft/draftCacheStorage';
import type { DraftBookTarget } from '../../src/features/quickBookDraft/draftBook';
import { switchQuickBookDraftBook } from '../../src/features/quickBookDraft/switchDraftBook';

const mockGetById = quickBookDraftCache.getById as jest.Mock;
const mockRunQuickBookDraft = runQuickBookDraft as jest.Mock;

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

function makeDraft(
  overrides: Partial<{
    target: DraftBookTarget;
    status: string;
    items: Array<{ status: string }>;
    imagePath: string;
    source: string;
  }> = {},
) {
  return {
    id: 'draft-1',
    target: defaultTarget,
    status: 'pending',
    items: [{ status: 'pending' }],
    imagePath: 'file:///data/user/0/app/files/draft-1.jpg',
    source: 'share',
    ...overrides,
  };
}

beforeEach(() => {
  mockGetById.mockReset();
  mockRunQuickBookDraft.mockReset();
  mockRunQuickBookDraft.mockResolvedValue(undefined);
});

describe('switchQuickBookDraftBook', () => {
  it('regenerates the draft under the new book with a reset preset', async () => {
    mockGetById.mockResolvedValue(makeDraft());

    await switchQuickBookDraftBook({
      draftId: 'draft-1',
      target: familyTarget,
    });

    expect(mockRunQuickBookDraft).toHaveBeenCalledWith({
      draftId: 'draft-1',
      imagePath: 'file:///data/user/0/app/files/draft-1.jpg',
      target: familyTarget,
      preset: { assetId: 0, typeId: 0 },
      source: 'share',
    });
  });

  it('does nothing when the draft already belongs to the target book', async () => {
    mockGetById.mockResolvedValue(makeDraft({ target: familyTarget }));

    await switchQuickBookDraftBook({
      draftId: 'draft-1',
      target: familyTarget,
    });

    expect(mockRunQuickBookDraft).not.toHaveBeenCalled();
  });

  it('rejects when any item was already confirmed', async () => {
    mockGetById.mockResolvedValue(
      makeDraft({ items: [{ status: 'confirmed' }, { status: 'pending' }] }),
    );

    await expect(
      switchQuickBookDraftBook({ draftId: 'draft-1', target: familyTarget }),
    ).rejects.toThrow('草稿已有确认的记录，无法切换账本');
    expect(mockRunQuickBookDraft).not.toHaveBeenCalled();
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

  it('rejects drafts without a screenshot', async () => {
    mockGetById.mockResolvedValue(makeDraft({ imagePath: '' }));

    await expect(
      switchQuickBookDraftBook({ draftId: 'draft-1', target: familyTarget }),
    ).rejects.toThrow('草稿缺少截图，无法切换账本');
    expect(mockRunQuickBookDraft).not.toHaveBeenCalled();
  });
});
