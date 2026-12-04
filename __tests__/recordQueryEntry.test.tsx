import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

const mockNavigate = jest.fn();
const mockGetListByBook = jest.fn();

jest.mock('@pennyspring/ui', () => {
  const ReactLib = require('react');
  const { Text: RNText, View } = require('react-native');

  const passthrough =
    (Component: React.ComponentType) =>
    ({ children, ...props }: { children?: React.ReactNode }) =>
      ReactLib.createElement(Component, props, children);

  return {
    Button: ({
      children,
      icon,
      onPress,
    }: {
      children?: React.ReactNode;
      icon?: string;
      onPress?: () => void;
    }) =>
      ReactLib.createElement(
        'MockButton',
        { icon, onPress },
        ReactLib.createElement(RNText, null, children),
      ),
    Column: passthrough(View),
    Dialog: () => null,
    Empty: () => null,
    Loading: () => null,
    Row: passthrough(View),
    Segmented: () => null,
    Text: passthrough(RNText),
    createUseSheetStyle: () => () => ({}),
    useToast: () => ({ show: jest.fn() }),
  };
});

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: () => undefined,
}));

jest.mock('../src/navigation', () => ({
  ROOT_ROUTES: { AddRecord: 'AddRecord', RecordQuery: 'RecordQuery' },
  useNavigation: () => ({ navigate: mockNavigate }),
}));

jest.mock('../src/stores/bookStore', () => ({
  useBookKey: () => 'local:5',
  useCurrentBookId: () => 5,
  useGlobalApi: () => ({ record: { getListByBook: mockGetListByBook } }),
}));

jest.mock('../src/stores/syncVersionStore', () => ({
  bumpRecordVersion: jest.fn(),
  useRecordVersion: () => 0,
}));

jest.mock('../src/screens/home/tabs/detail/MonthSummaryCard', () => ({
  MonthSummaryCard: () => null,
}));

jest.mock('../src/screens/home/tabs/detail/DayGroupCard', () => ({
  DayGroupCard: () => null,
  DayGroupHeader: () => null,
}));

jest.mock('../src/screens/home/tabs/detail/RecordDetailPanel', () => ({
  RecordDetailPanel: () => null,
}));

import '../src/utils/prototype';
import { DetailTabScreen } from '../src/screens/home/tabs/DetailTabScreen';

function findButtons(
  renderer: TestRenderer.ReactTestRenderer,
): TestRenderer.ReactTestInstance[] {
  return renderer.root.findAll(node => String(node.type) === 'MockButton');
}

function findButtonByText(
  renderer: TestRenderer.ReactTestRenderer,
  label: string,
): TestRenderer.ReactTestInstance | undefined {
  return findButtons(renderer).find(button =>
    button.findAllByType(Text).some(node => node.props.children === label),
  );
}

describe('DetailTabScreen 查询页入口', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockGetListByBook.mockReset();
    mockGetListByBook.mockResolvedValue([]);
  });

  it('navigates to the record query screen with the selected month', async () => {
    const before = new Date();

    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<DetailTabScreen />);
    });
    await act(async () => undefined);

    const entryButton = findButtonByText(renderer, '更多筛选');
    expect(entryButton).toBeDefined();
    expect(entryButton?.props.icon).toBe('filter');

    const previousMonthButton = findButtons(renderer).find(
      button => button.props.icon === 'caret-left',
    );
    await act(async () => {
      previousMonthButton?.props.onPress();
    });
    await act(async () => undefined);

    const movedEntryButton = findButtonByText(renderer, '更多筛选');
    await act(async () => {
      movedEntryButton?.props.onPress();
    });

    expect(mockNavigate).toHaveBeenCalledWith('RecordQuery', {
      initialMonth: new Date(
        before.getFullYear(),
        before.getMonth() - 1,
        1,
      ).getTime(),
    });
  });
});
