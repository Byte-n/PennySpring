import React from 'react';
import { Text as RNText } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { ThemeProvider } from '@pennyspring/ui';
import {
  BOOK_TYPE,
  QUICK_BOOK_DRAFT_SOURCE,
  QUICK_BOOK_DRAFT_STATUS,
  type QuickBookDraftRow,
} from '@pennyspring/api';

const mockLoadDraftBookOptions = jest.fn();
const mockListDrafts = jest.fn();

jest.mock('../../src/features/quickBookDraft/draftBookOptions', () => ({
  loadDraftBookOptions: (options: unknown) => mockLoadDraftBookOptions(options),
}));

jest.mock('../../src/features/quickBookDraft/switchDraftBook', () => ({
  switchQuickBookDraftBook: jest.fn(async () => ({
    unmatchedItemCount: 0,
  })),
}));

jest.mock('../../src/features/quickBookDraft/draftCacheStorage', () => ({
  quickBookDraftCache: {
    list: (...args: unknown[]) => mockListDrafts(...args),
  },
}));

jest.mock('../../src/features/quickBookDraft/bookApi', () => ({
  draftTargetFromBookRef: (ref: { id: number }, bookName: string) => ({
    kind: 'local',
    serverUrl: '',
    booksId: ref.id,
    bookName,
  }),
  resolveBookApi: jest.fn(async () => ({
    asset: { getByBook: async () => [] },
    book: { getById: async () => ({ id: 1, name: '本地账本' }) },
    tag: { getAll: async () => [] },
    type: { getAll: async () => [] },
  })),
  resolveBookMedia: jest.fn(async () => ({})),
}));

jest.mock(
  '../../src/features/quickBookDraft/reconcileInterruptedDrafts',
  () => ({
    reconcileInterruptedQuickBookDrafts: jest.fn(async () => undefined),
  }),
);

jest.mock('../../src/features/quickBookDraft/deleteDraftImages', () => ({
  deleteDraftImageFiles: jest.fn(async () => undefined),
  deleteDraftImageIfConfirmed: jest.fn(async () => undefined),
}));

jest.mock('../../src/agent/headless/runQuickBookDraft', () => ({
  runQuickBookDraft: jest.fn(async () => undefined),
}));

jest.mock('../../src/stores/bookStore', () => ({
  getBookKey: (ref: { id: number } | null) =>
    ref === null ? null : `local:${ref.id}`,
  getRemoteApi: jest.fn(),
  useBookStore: (selector: (state: unknown) => unknown) =>
    selector({
      currentBook: { id: 1, kind: 'local', name: '本地账本' },
      currentBookRef: { id: 1, kind: 'local' },
    }),
}));

jest.mock('../../src/constants/typeIconTree', () => ({
  getPhosphorIconComponent: () => undefined,
}));

jest.mock('../../src/navigation', () => ({
  ROOT_ROUTES: { AddRecord: 'AddRecord' },
  useNavigation: () => ({ navigate: jest.fn() }),
}));

jest.mock('@react-navigation/native', () => {
  const ReactLib = require('react');

  return {
    useFocusEffect: (callback: () => void) => {
      ReactLib.useEffect(() => callback(), [callback]);
    },
  };
});

jest.mock('../../src/features/quickBookDraft/draftProgress', () => ({
  useQuickBookDraftProgress: () => ({ parts: [], updatedTime: 0 }),
}));

import { DraftTabScreen } from '../../src/screens/home/tabs/DraftTabScreen';

const NOW = new Date(2026, 10, 4, 12, 34).getTime();

const DRAFT: QuickBookDraftRow & {
  target: {
    kind: string;
    serverUrl: string;
    booksId: number;
    bookName: string;
  };
  attachmentRef: string;
} = {
  agentModelId: '',
  agentProviderId: 0,
  agentSummary: '',
  attachImage: false,
  attachmentRef: '',
  booksId: 1,
  confirmedAt: 0,
  confirmedCount: 0,
  createdTime: NOW,
  errorText: '',
  id: 'draft-1',
  imagePath: 'file:///tmp/draft.jpg',
  items: [
    {
      amountCents: 1200,
      assetId: 0,
      assetName: '',
      attachImage: false,
      chargeCents: 0,
      intoAssetId: 0,
      intoAssetName: '',
      recordId: 0,
      recordTime: NOW,
      reimbursable: false,
      remark: '',
      status: 'pending',
      tagIds: [],
      typeId: 0,
      typeName: '',
      warnings: [],
    },
  ],
  preset: { assetId: 0, typeId: 0 },
  recordIds: [],
  source: QUICK_BOOK_DRAFT_SOURCE.floatingCapture,
  status: QUICK_BOOK_DRAFT_STATUS.pending,
  target: {
    bookName: '本地账本',
    booksId: 1,
    kind: BOOK_TYPE.local,
    serverUrl: '',
  },
  updatedTime: NOW,
};

const BOOK_OPTIONS = [
  {
    target: {
      bookName: '本地账本',
      booksId: 1,
      kind: BOOK_TYPE.local,
      serverUrl: '',
    },
    unavailableReason: '',
  },
  {
    target: {
      bookName: '备用账本',
      booksId: 2,
      kind: BOOK_TYPE.local,
      serverUrl: '',
    },
    unavailableReason: '',
  },
];

function collectTexts(renderer: TestRenderer.ReactTestRenderer): string[] {
  return renderer.root
    .findAllByType(RNText)
    .map(node => node.props.children)
    .filter((child): child is string => typeof child === 'string');
}

async function renderScreen(): Promise<TestRenderer.ReactTestRenderer> {
  let renderer: TestRenderer.ReactTestRenderer;

  await act(async () => {
    renderer = TestRenderer.create(
      <ThemeProvider>
        <DraftTabScreen />
      </ThemeProvider>,
    );
    await new Promise(resolve => setTimeout(resolve, 0));
  });

  return renderer!;
}

describe('DraftTabScreen book switch', () => {
  beforeEach(() => {
    mockLoadDraftBookOptions.mockReset();
    mockLoadDraftBookOptions.mockResolvedValue(BOOK_OPTIONS);
    mockListDrafts.mockReset();
    mockListDrafts.mockResolvedValue([DRAFT]);
  });

  it('loads book options once when opening the switcher', async () => {
    const renderer = await renderScreen();

    const switchButton = renderer.root.findAll(
      node =>
        node.props.accessibilityLabel === '更换账本，当前记入本地账本' &&
        typeof node.props.onPress === 'function',
    )[0];

    await act(async () => {
      switchButton!.props.onPress();
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(mockLoadDraftBookOptions).toHaveBeenCalledTimes(1);
    expect(mockLoadDraftBookOptions).toHaveBeenCalledWith({
      requireModel: false,
    });
    const texts = collectTexts(renderer);
    expect(texts).toContain('记入哪个账本');
    expect(texts).toContain('备用账本');
  });
});
