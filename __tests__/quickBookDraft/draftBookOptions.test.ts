jest.mock('@pennyspring/api', () => ({
  BOOK_TYPE: { local: 'local', remote: 'remote' },
  localApi: {
    book: {
      getAll: jest.fn(),
    },
  },
}));

jest.mock('../../src/stores/bookStore', () => ({
  getRemoteApi: jest.fn(),
}));

jest.mock('../../src/stores/networkBookStore', () => ({
  rehydrateNetworkBooks: jest.fn(async () => undefined),
  getServerToken: jest.fn(),
  useNetworkBookStore: {
    getState: jest.fn(),
  },
}));

jest.mock('../../src/features/quickBookDraft/draftModelStatus', () => ({
  resolveDraftModelStatus: jest.fn(),
}));

import { localApi } from '@pennyspring/api';
import { getRemoteApi } from '../../src/stores/bookStore';
import {
  getServerToken,
  useNetworkBookStore,
} from '../../src/stores/networkBookStore';
import { resolveDraftModelStatus } from '../../src/features/quickBookDraft/draftModelStatus';
import { loadDraftBookOptions } from '../../src/features/quickBookDraft/draftBookOptions';

const mockGetAll = (localApi as unknown as { book: { getAll: jest.Mock } }).book
  .getAll;
const mockGetRemoteApi = getRemoteApi as jest.Mock;
const mockGetServerToken = getServerToken as jest.Mock;
const mockGetState = useNetworkBookStore.getState as jest.Mock;
const mockModelStatus = resolveDraftModelStatus as jest.Mock;

beforeEach(() => {
  mockGetAll.mockReset();
  mockGetRemoteApi.mockReset();
  mockGetServerToken.mockReset();
  mockGetState.mockReset();
  mockModelStatus.mockReset();
  mockGetAll.mockResolvedValue([]);
  mockGetState.mockReturnValue({ refs: [] });
  mockModelStatus.mockResolvedValue({ ok: true, reason: '' });
});

describe('loadDraftBookOptions', () => {
  it('lists local books with their AI availability reason', async () => {
    mockGetAll.mockResolvedValue([
      { id: 1, name: '默认账本' },
      { id: 2, name: '家庭账本' },
    ]);
    mockModelStatus.mockImplementation(async (_api, booksId: number) =>
      booksId === 1
        ? { ok: true, reason: '' }
        : { ok: false, reason: '请先在 AI 记账设置中选择 AI 提供商。' },
    );

    const options = await loadDraftBookOptions();

    expect(options).toEqual([
      {
        target: {
          kind: 'local',
          serverUrl: '',
          booksId: 1,
          bookName: '默认账本',
        },
        unavailableReason: '',
      },
      {
        target: {
          kind: 'local',
          serverUrl: '',
          booksId: 2,
          bookName: '家庭账本',
        },
        unavailableReason: '请先在 AI 记账设置中选择 AI 提供商。',
      },
    ]);
  });

  it('marks remote books without a server token as unavailable', async () => {
    mockGetState.mockReturnValue({
      refs: [{ serverUrl: 'http://server', bookId: 7 }],
    });
    mockGetServerToken.mockReturnValue('');

    const options = await loadDraftBookOptions();

    expect(options).toEqual([
      {
        target: {
          kind: 'remote',
          serverUrl: 'http://server',
          booksId: 7,
          bookName: '网络账本 #7',
        },
        unavailableReason: '服务器访问令牌未配置',
      },
    ]);
    expect(mockGetRemoteApi).not.toHaveBeenCalled();
  });

  it('resolves the remote book name and AI status', async () => {
    mockGetState.mockReturnValue({
      refs: [{ serverUrl: 'http://server', bookId: 7 }],
    });
    mockGetServerToken.mockReturnValue('token');
    mockGetRemoteApi.mockReturnValue({
      book: { getById: jest.fn(async () => ({ id: 7, name: '旅行账本' })) },
    });
    mockModelStatus.mockResolvedValue({
      ok: false,
      reason: '所选提供商还没有保存 API Key。',
    });

    const options = await loadDraftBookOptions();

    expect(options).toEqual([
      {
        target: {
          kind: 'remote',
          serverUrl: 'http://server',
          booksId: 7,
          bookName: '旅行账本',
        },
        unavailableReason: '所选提供商还没有保存 API Key。',
      },
    ]);
  });

  it('marks unreachable remote servers as unavailable', async () => {
    mockGetState.mockReturnValue({
      refs: [{ serverUrl: 'http://server', bookId: 7 }],
    });
    mockGetServerToken.mockReturnValue('token');
    mockGetRemoteApi.mockReturnValue({
      book: {
        getById: jest.fn(async () => {
          throw new Error('服务器请求超时');
        }),
      },
    });

    const options = await loadDraftBookOptions();

    expect(options[0]?.unavailableReason).toBe('无法连接服务器');
  });

  it('skips AI model checks when the draft does not need regeneration', async () => {
    mockGetAll.mockResolvedValue([{ id: 1, name: '默认账本' }]);
    mockGetState.mockReturnValue({
      refs: [{ serverUrl: 'http://server', bookId: 7 }],
    });
    mockGetServerToken.mockReturnValue('token');
    mockGetRemoteApi.mockReturnValue({
      book: { getById: jest.fn(async () => ({ id: 7, name: '旅行账本' })) },
    });

    const options = await loadDraftBookOptions({ requireModel: false });

    expect(mockModelStatus).not.toHaveBeenCalled();
    expect(options.map(option => option.unavailableReason)).toEqual(['', '']);
  });
});
