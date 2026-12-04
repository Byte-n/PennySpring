import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import type {
  RecordQueryFilter,
  RecordQueryPage,
  RecordQueryResult,
  RecordStatsResult,
} from '@pennyspring/api';

const mockGetQuery = jest.fn();
const mockGetStats = jest.fn();
const mockDelete = jest.fn();
const mockGetAllTypes = jest.fn().mockResolvedValue([]);
const mockGetAllTags = jest.fn().mockResolvedValue([]);
const mockGetByBookAssets = jest.fn().mockResolvedValue([]);
const mockGlobalApi = {
  record: {
    delete: mockDelete,
    getQuery: mockGetQuery,
    getStats: mockGetStats,
  },
  type: { getAll: mockGetAllTypes },
  tag: { getAll: mockGetAllTags },
  asset: { getByBook: mockGetByBookAssets },
};
const mockNavigate = jest.fn();
const mockSetOptions = jest.fn();
let mockBookId: number | null = 5;
let mockBookKind = 'local';
let mockRouteParams: { initialMonth?: number } | undefined;

jest.mock('@pennyspring/ui', () => {
  const ReactLib = require('react');
  const { Text: RNText, View, TextInput, Pressable } = require('react-native');

  const passthrough =
    (Component: React.ComponentType) =>
    ({ children, ...props }: { children?: React.ReactNode }) =>
      ReactLib.createElement(Component, props, children);

  return {
    Button: ({
      children,
      disabled,
      onPress,
      testID,
    }: {
      children?: React.ReactNode;
      disabled?: boolean;
      onPress?: () => void;
      testID?: string;
    }) =>
      ReactLib.createElement(
        'MockButton',
        { disabled, onPress, testID },
        ReactLib.createElement(RNText, null, children),
      ),
    CalendarPicker: { Range: () => null },
    CalendarPickerRange: () => null,
    Card: passthrough(View),
    Column: passthrough(View),
    Dialog: () => null,
    Divider: () => null,
    Empty: ({
      action,
      descriptionText,
      titleText,
    }: {
      action?: React.ReactNode;
      descriptionText?: string;
      titleText?: string;
    }) =>
      ReactLib.createElement(
        View,
        null,
        titleText ? ReactLib.createElement(RNText, null, titleText) : null,
        descriptionText
          ? ReactLib.createElement(RNText, null, descriptionText)
          : null,
        action,
      ),
    Icon: () => null,
    Input: ({
      onChange,
      testID,
      value,
    }: {
      onChange?: (value: string) => void;
      testID?: string;
      value?: string;
    }) =>
      ReactLib.createElement(TextInput, {
        testID,
        value,
        onChangeText: onChange,
      }),
    Loading: () => null,
    Popup: {
      FloatingPanel: ({
        children,
        open,
        renderFooter,
        titleText,
      }: {
        children?: React.ReactNode;
        open?: boolean;
        renderFooter?: (params: {
          cancel: () => void;
          confirm: () => void;
          okDisabled: boolean;
          okLoading: boolean;
        }) => React.ReactNode;
        titleText?: string;
      }) => {
        if (!open) return null;
        return ReactLib.createElement(
          View,
          { testID: 'floating-panel' },
          titleText ? ReactLib.createElement(RNText, null, titleText) : null,
          children,
          renderFooter
            ? renderFooter({
                cancel: jest.fn(),
                confirm: jest.fn(),
                okDisabled: false,
                okLoading: false,
              })
            : null,
        );
      },
    },
    Row: passthrough(View),
    Segmented: ({
      options,
      onChange,
    }: {
      options?: Array<{ value: string; labelText?: string }>;
      onChange?: (value: string) => void;
    }) =>
      ReactLib.createElement(
        View,
        null,
        (options ?? []).map(option =>
          ReactLib.createElement(
            Pressable,
            {
              key: option.value,
              testID: `segmented-${option.value}`,
              onPress: () => onChange?.(option.value),
            },
            ReactLib.createElement(RNText, null, option.labelText),
          ),
        ),
      ),
    Text: passthrough(RNText),
    createUseSheetStyle: () => () => ({}),
    useTheme: () => ({
      token: {
        blue6: '#1677ff',
        cyan6: '#13c2c2',
        gold6: '#faad14',
        magenta6: '#eb2f96',
        orange6: '#fa8c16',
        purple6: '#722ed1',
        colorBgContainer: '#ffffff',
        colorBorderSecondary: '#f0f0f0',
        colorFillTertiary: '#f5f5f5',
        colorPrimary: '#1677ff',
        colorSplit: 'rgba(5,5,5,0.06)',
        colorSuccess: '#52c41a',
        colorTextHeading: 'rgba(0,0,0,0.88)',
        colorTextSecondary: '#666666',
        colorTextTertiary: 'rgba(0,0,0,0.45)',
        fontFamily: 'System',
        fontSizeLG: 16,
        fontSizeSM: 14,
        fontSizeXS: 12,
        borderRadiusSM: 4,
        borderRadiusXS: 2,
        lineWidth: 1,
        marginXXS: 4,
        paddingXXS: 4,
      },
    }),
    useToast: () => ({ show: jest.fn() }),
  };
});

jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: mockRouteParams }),
}));

jest.mock('../src/navigation', () => ({
  ROOT_ROUTES: { AddRecord: 'AddRecord', RecordQuery: 'RecordQuery' },
  useNavigation: () => ({ navigate: mockNavigate, setOptions: mockSetOptions }),
}));

jest.mock('../src/stores/bookStore', () => ({
  useBookKey: () => (mockBookId === null ? null : `local:${mockBookId}`),
  useBookStore: (
    selector: (state: { currentBook: { kind: string } }) => unknown,
  ) => selector({ currentBook: { kind: mockBookKind } }),
  useCurrentBookId: () => mockBookId,
  useGlobalApi: () => mockGlobalApi,
}));

jest.mock('../src/stores/syncVersionStore', () => ({
  bumpRecordVersion: jest.fn(),
  useRecordVersion: () => 0,
}));

jest.mock('../src/screens/home/tabs/detail/RecordDetailPanel', () => ({
  RecordDetailPanel: () => null,
}));

jest.mock('../src/component/EChartView', () => ({
  EChartView: () => null,
}));

import '../src/utils/prototype';
import { RecordQueryScreen } from '../src/screens/recordQuery/RecordQueryScreen';
import { presetRange } from '../src/screens/recordQuery/queryFilter';

function createScope(total: number, count: number) {
  return {
    total,
    count,
    types: [],
    tags: [],
    assets: { out: [], in: [] },
    trend: { day: [], week: [], month: [] },
  };
}

const STATS: RecordStatsResult = {
  expense: {
    ...createScope(123456, 1),
    types: [{ key: '7', name: '餐饮', amount: 123456, count: 1 }],
    trend: {
      day: [],
      week: [],
      month: [{ key: '2026-12', amount: 123456, count: 1 }],
    },
  },
  income: createScope(50000, 1),
  transfer: createScope(100000, 1),
};

const QUERY_ROWS = [
  {
    record: { id: 11 },
    recordTime: new Date(2026, 11, 4, 12, 30).getTime(),
    finalAmount: 123456,
    category: 'expense' as const,
    typeId: 1,
    typeName: '午餐',
    iconValue: null,
    assetId: 1,
    assetName: '招商银行',
    intoAssetId: 0,
    intoAssetName: '',
    tags: [{ id: 1, name: '日常' }],
  },
  {
    record: { id: 12 },
    recordTime: new Date(2026, 11, 3, 9, 0).getTime(),
    finalAmount: 50000,
    category: 'income' as const,
    typeId: 2,
    typeName: '工资',
    iconValue: null,
    assetId: 1,
    assetName: '招商银行',
    intoAssetId: 0,
    intoAssetName: '',
    tags: [],
  },
];

const QUERY_RESULT: RecordQueryResult = { rows: QUERY_ROWS, total: 2 };

function flattenText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(flattenText).join('');
  }
  if (React.isValidElement(node)) {
    return flattenText((node.props as { children?: React.ReactNode }).children);
  }
  return '';
}

function collectText(renderer: TestRenderer.ReactTestRenderer): string {
  return renderer.root
    .findAllByType(Text)
    .map(node => flattenText(node.props.children))
    .join('\n');
}

function findPressable(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
) {
  const node = renderer.root.findAll(
    candidate =>
      candidate.props.testID === testID &&
      typeof candidate.props.onPress === 'function',
  )[0];
  if (!node) throw new Error(`missing pressable ${testID}`);
  return node;
}

function findButton(renderer: TestRenderer.ReactTestRenderer, testID: string) {
  const node = renderer.root
    .findAll(candidate => String(candidate.type) === 'MockButton')
    .find(candidate => candidate.props.testID === testID);
  if (!node) throw new Error(`missing button ${testID}`);
  return node;
}

async function renderScreen(): Promise<TestRenderer.ReactTestRenderer> {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(<RecordQueryScreen />);
  });
  await act(async () => undefined);
  return renderer;
}

describe('RecordQueryScreen', () => {
  beforeEach(() => {
    mockBookId = 5;
    mockBookKind = 'local';
    mockRouteParams = undefined;
    mockNavigate.mockReset();
    mockSetOptions.mockReset();
    mockGetQuery.mockReset();
    mockGetStats.mockReset();
    mockDelete.mockReset();
    mockGetQuery.mockResolvedValue(QUERY_RESULT);
    mockGetStats.mockResolvedValue(STATS);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders the overview amounts and the transfer line', async () => {
    const renderer = await renderScreen();
    const text = collectText(renderer);

    expect(mockGetQuery).toHaveBeenCalledWith(5, expect.any(Object), {
      limit: 50,
      offset: 0,
    });
    expect(text).toContain('¥1,234.56');
    expect(text).toContain('收入');
    expect(text).toContain('¥500.00');
    expect(text).toContain('结余');
    expect(text).toContain('−¥734.56');
    expect(text).toContain('另有转账 1 笔');
    expect(text).toContain('¥1,000.00');
    expect(text).toContain('不计入收支');
  });

  it('renders records grouped by day', async () => {
    const renderer = await renderScreen();
    const text = collectText(renderer);

    expect(text).toContain('12月4日');
    expect(text).toContain('12月3日');
    expect(text).toContain('午餐');
    expect(text).toContain('工资');
    expect(text).toContain('#日常');
    expect(text).not.toContain('没有符合条件的记录');
  });

  it('shows a local retry state when loading fails', async () => {
    mockGetQuery.mockRejectedValue(new Error('网络不可达'));
    mockGetStats.mockRejectedValue(new Error('网络不可达'));

    const renderer = await renderScreen();
    const text = collectText(renderer);

    expect(text).toContain('查询数据加载失败');
    expect(text).toContain('请检查网络或稍后重试。');
    expect(text).not.toContain(
      '请检查网络，并确认服务端已升级到支持查询的版本。',
    );
  });

  it('asks to upgrade the server when a remote query fails', async () => {
    mockBookKind = 'remote';
    mockGetQuery.mockRejectedValue(new Error('方法不存在'));
    mockGetStats.mockRejectedValue(new Error('方法不存在'));

    const renderer = await renderScreen();
    const text = collectText(renderer);

    expect(text).toContain('查询数据加载失败');
    expect(text).toContain('请检查网络，并确认服务端已升级到支持查询的版本。');
  });

  it('refreshes the list with the applied filter from the filter panel', async () => {
    const renderer = await renderScreen();
    const initialListCalls = mockGetQuery.mock.calls.filter(
      call => (call[2] as RecordQueryPage).limit === 50,
    ).length;

    await act(async () => {
      findPressable(renderer, 'query-filter-open').props.onPress();
    });
    await act(async () => {
      findPressable(renderer, 'panel-category-expense').props.onPress();
    });
    await act(async () => {
      findButton(renderer, 'filter-apply').props.onPress();
    });
    await act(async () => undefined);

    const listCalls = mockGetQuery.mock.calls.filter(
      call => (call[2] as RecordQueryPage).limit === 50,
    );
    const lastCall = listCalls[listCalls.length - 1];
    if (!lastCall) throw new Error('expected a first page query call');
    const appliedFilter = lastCall[1] as RecordQueryFilter;
    expect(appliedFilter.categories).toEqual(['expense']);
    expect(listCalls.length).toBe(initialListCalls + 1);
    expect(collectText(renderer)).toContain('分类：支出');
  });

  it('switches to the distribution view and drills the type into the filter', async () => {
    const renderer = await renderScreen();

    await act(async () => {
      findPressable(renderer, 'segmented-group').props.onPress();
    });

    expect(collectText(renderer)).toContain('支出 · 类型占比');
    expect(collectText(renderer)).toContain('餐饮');

    await act(async () => {
      findPressable(renderer, 'distribution-legend-7').props.onPress();
    });
    await act(async () => undefined);

    const listCalls = mockGetQuery.mock.calls.filter(
      call => (call[2] as RecordQueryPage).limit === 50,
    );
    const lastCall = listCalls[listCalls.length - 1];
    if (!lastCall) throw new Error('expected a first page query call');
    const drilledFilter = lastCall[1] as RecordQueryFilter;
    expect(drilledFilter.categories).toEqual(['expense']);
    expect(drilledFilter.typeIds).toEqual([7]);

    const statsCalls = mockGetStats.mock.calls;
    const lastStatsCall = statsCalls[statsCalls.length - 1] as
      [number, { filter: RecordQueryFilter }] | undefined;
    if (!lastStatsCall) throw new Error('expected a stats call');
    expect(lastStatsCall[1].filter.categories).toEqual(['expense']);
    expect(lastStatsCall[1].filter.typeIds).toEqual([7]);

    const text = collectText(renderer);
    expect(text).not.toContain('支出 · 类型占比');
    expect(text).toContain('午餐');
  });

  it('renders the trend view for the current scope', async () => {
    const renderer = await renderScreen();

    await act(async () => {
      findPressable(renderer, 'segmented-trend').props.onPress();
    });

    const text = collectText(renderer);
    expect(text).toContain('全部合计');
    expect(text).toContain('¥1,234.56');
    expect(text).toContain('口径：支出');
    expect(text).toContain('1 个月');
  });

  it('notes that the trend chart only shows the latest twelve buckets', async () => {
    const monthTrend = Array.from({ length: 14 }, (_, index) => {
      const date = new Date(2025, index, 1);
      const month = String(date.getMonth() + 1).padStart(2, '0');
      return {
        key: `${date.getFullYear()}-${month}`,
        amount: 1000,
        count: 1,
      };
    });
    mockGetStats.mockResolvedValue({
      ...STATS,
      expense: {
        ...STATS.expense,
        trend: { day: [], week: [], month: monthTrend },
      },
    });

    const renderer = await renderScreen();
    await act(async () => {
      findPressable(renderer, 'segmented-trend').props.onPress();
    });

    const text = collectText(renderer);
    expect(text).toContain('图表仅展示最近 12 个桶（共 14 个）');
    expect(text).toContain('全部合计');
  });

  it('resets to the recent three months instead of the entry month', async () => {
    mockRouteParams = { initialMonth: new Date(2020, 0, 15).getTime() };

    await renderScreen();
    const firstListCall = mockGetQuery.mock.calls.find(
      call => (call[2] as RecordQueryPage).limit === 50,
    );
    if (!firstListCall) throw new Error('expected a first page query call');
    expect((firstListCall[1] as RecordQueryFilter).startTime).toBe(
      new Date(2020, 0, 1).getTime(),
    );

    await act(async () => {
      const headerOptions = mockSetOptions.mock.calls[0][0] as {
        headerRight: () => React.ReactElement<{ onPress: () => void }>;
      };
      headerOptions.headerRight().props.onPress();
    });
    await act(async () => undefined);

    const listCalls = mockGetQuery.mock.calls.filter(
      call => (call[2] as RecordQueryPage).limit === 50,
    );
    const lastCall = listCalls[listCalls.length - 1];
    if (!lastCall) throw new Error('expected a first page query call');
    const resetFilter = lastCall[1] as RecordQueryFilter;
    const recentRange = presetRange('last3Months');
    expect(resetFilter.startTime).toBe(recentRange.startTime);
    expect(resetFilter.endTime).toBe(recentRange.endTime);
    expect(resetFilter.categories).toBeUndefined();
  });
});
