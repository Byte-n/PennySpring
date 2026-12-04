import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import type { RecordScopeStats, RecordStatsResult } from '@pennyspring/api';

jest.mock('@pennyspring/ui', () => {
  const ReactLib = require('react');
  const { Text: RNText, View } = require('react-native');

  const passthrough =
    (Component: React.ComponentType) =>
    ({ children, ...props }: { children?: React.ReactNode }) =>
      ReactLib.createElement(Component, props, children);

  const token = {
    blue6: '#1677ff',
    cyan6: '#13c2c2',
    gold6: '#faad14',
    purple6: '#722ed1',
    orange6: '#fa8c16',
    magenta6: '#eb2f96',
    colorBgContainer: '#ffffff',
    colorBorderSecondary: '#f0f0f0',
    colorFillTertiary: '#f5f5f5',
    colorSplit: 'rgba(5,5,5,0.06)',
    colorTextHeading: 'rgba(0,0,0,0.88)',
    colorTextTertiary: 'rgba(0,0,0,0.45)',
    fontFamily: 'System',
    fontSizeSM: 14,
    fontSizeXS: 12,
    borderRadiusSM: 4,
    borderRadiusXS: 2,
    lineWidth: 1,
    marginXXS: 4,
    paddingXXS: 4,
  };

  return {
    Card: passthrough(View),
    Column: passthrough(View),
    Empty: ({
      descriptionText,
      titleText,
    }: {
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
      ),
    Row: passthrough(View),
    Text: passthrough(RNText),
    createUseSheetStyle: () => () => ({}),
    useTheme: () => ({ token }),
  };
});

jest.mock('../src/component/EChartView', () => ({
  EChartView: () => null,
}));

import { QueryDistributionView } from '../src/screens/recordQuery/components/QueryDistributionView';

function createScope(
  overrides: Partial<RecordScopeStats> = {},
): RecordScopeStats {
  return {
    total: 0,
    count: 0,
    types: [],
    tags: [],
    assets: { out: [], in: [] },
    trend: { day: [], week: [], month: [] },
    ...overrides,
  };
}

const STATS: RecordStatsResult = {
  expense: createScope({
    total: 50000,
    count: 2,
    types: [{ key: '1', name: '餐饮', amount: 50000, count: 2 }],
  }),
  income: createScope(),
  transfer: createScope({
    total: 100000,
    count: 3,
    assets: {
      out: [
        { key: '3', name: '招商银行', amount: 90000, count: 2 },
        { key: '4', name: '零钱', amount: 10000, count: 1 },
      ],
      in: [{ key: '5', name: '工商银行', amount: 100000, count: 3 }],
    },
  }),
};

/** 一笔多标签：切片合计（¥1,000.00）与口径总额（¥500.00）不同。 */
const OVERLAPPING_TAG_STATS: RecordStatsResult = {
  expense: createScope({
    total: 50000,
    count: 2,
    tags: [
      { key: '1', name: '旅行', amount: 50000, count: 1 },
      { key: '2', name: '出差', amount: 50000, count: 1 },
    ],
  }),
  income: createScope(),
  transfer: createScope(),
};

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

function renderView(
  overrides: Partial<React.ComponentProps<typeof QueryDistributionView>> = {},
): {
  renderer: TestRenderer.ReactTestRenderer;
  props: React.ComponentProps<typeof QueryDistributionView>;
} {
  const props: React.ComponentProps<typeof QueryDistributionView> = {
    stats: STATS,
    scope: 'transfer',
    groupDim: 'asset',
    transferDirection: 'out',
    onScopeChange: jest.fn(),
    onGroupDimChange: jest.fn(),
    onTransferDirectionChange: jest.fn(),
    onDrill: jest.fn(),
    ...overrides,
  };
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(<QueryDistributionView {...props} />);
  });
  return { renderer, props };
}

describe('QueryDistributionView', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders the transfer out-asset legend with amounts and percentages', () => {
    const { renderer } = renderView();
    const text = collectText(renderer);

    expect(text).toContain('转账 · 资产占比');
    expect(text).toContain('招商银行');
    expect(text).toContain('¥900.00');
    expect(text).toContain('90%');
    expect(text).toContain('零钱');
    expect(text).toContain('10%');
    expect(text).toContain('3 笔');
    expect(text).toContain('¥1,000.00');
  });

  it('shows the tag slice total in the card footer, not the scope total', () => {
    const { renderer } = renderView({
      stats: OVERLAPPING_TAG_STATS,
      scope: 'expense',
      groupDim: 'tag',
    });
    const text = collectText(renderer);

    expect(text).toContain('#旅行');
    expect(text).toContain('#出差');
    expect(text).toContain('2 笔 · 合计 ¥1,000.00');
  });

  it('drills into the out asset that the legend row represents', () => {
    const { renderer, props } = renderView();

    act(() => {
      findPressable(renderer, 'distribution-legend-3').props.onPress();
    });

    expect(props.onDrill).toHaveBeenCalledWith({ kind: 'asset', value: 3 });
  });

  it('switches the transfer asset direction and the analysis scope', () => {
    const { renderer, props } = renderView();

    act(() => {
      findPressable(renderer, 'distribution-direction-in').props.onPress();
      findPressable(renderer, 'distribution-scope-expense').props.onPress();
      findPressable(renderer, 'distribution-dim-type').props.onPress();
    });

    expect(props.onTransferDirectionChange).toHaveBeenCalledWith('in');
    expect(props.onScopeChange).toHaveBeenCalledWith('expense');
    expect(props.onGroupDimChange).toHaveBeenCalledWith('type');
  });

  it('shows the direction switch only for transfer assets', () => {
    const expenseAsset = renderView({ scope: 'expense', groupDim: 'asset' });
    const transferType = renderView({ scope: 'transfer', groupDim: 'type' });

    expect(
      expenseAsset.renderer.root.findAll(
        node => node.props.testID === 'distribution-direction-out',
      ),
    ).toHaveLength(0);
    expect(
      transferType.renderer.root.findAll(
        node => node.props.testID === 'distribution-direction-out',
      ),
    ).toHaveLength(0);
  });

  it('shows an empty state when the selected scope has no records', () => {
    const { renderer } = renderView({ scope: 'income' });

    expect(collectText(renderer)).toContain('当前筛选下没有收入记录');
  });
});
