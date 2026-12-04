import React, { useEffect } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { RecordQueryFilter, RecordQueryResult } from '@pennyspring/api';

const mockGetQuery = jest.fn();
const mockGetStats = jest.fn();
const mockGlobalApi = {
  record: { getQuery: mockGetQuery, getStats: mockGetStats },
};
let mockBookId: number | null = 5;

jest.mock('../src/stores/bookStore', () => ({
  useBookKey: () => (mockBookId === null ? null : `local:${mockBookId}`),
  useCurrentBookId: () => mockBookId,
  useGlobalApi: () => mockGlobalApi,
}));

jest.mock('../src/stores/syncVersionStore', () => ({
  useRecordVersion: () => 0,
}));

import {
  useRecordQuery,
  type RecordQueryState,
} from '../src/screens/recordQuery/useRecordQuery';
import { createQueryRow } from './helpers';

const FILTER: RecordQueryFilter = { startTime: 0, endTime: 1 };

function createResult(ids: number[], total: number): RecordQueryResult {
  return { rows: ids.map(id => createQueryRow(id)), total };
}

function listIds(state: RecordQueryState): number[] {
  return state.records.map(row => row.record.id);
}

interface HookHarnessProps {
  onState: (state: RecordQueryState) => void;
}

function HookHarness({ onState }: HookHarnessProps) {
  const state = useRecordQuery(FILTER);
  useEffect(() => {
    onState(state);
  });
  return null;
}

async function renderHook(): Promise<{ getState: () => RecordQueryState }> {
  let latest!: RecordQueryState;
  await act(async () => {
    TestRenderer.create(
      <HookHarness
        onState={state => {
          latest = state;
        }}
      />,
    );
  });
  await act(async () => undefined);
  return { getState: () => latest };
}

describe('useRecordQuery 分页', () => {
  beforeEach(() => {
    mockBookId = 5;
    mockGetQuery.mockReset();
    mockGetStats.mockReset();
    mockGetStats.mockResolvedValue(undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('drops duplicated rows when loading more overlaps the first page', async () => {
    mockGetQuery
      .mockResolvedValueOnce(createResult([1, 2], 3))
      .mockResolvedValueOnce(createResult([2, 3], 3));

    const hook = await renderHook();
    expect(listIds(hook.getState())).toEqual([1, 2]);

    await act(async () => {
      await hook.getState().loadMore();
    });
    await act(async () => undefined);

    expect(listIds(hook.getState())).toEqual([1, 2, 3]);
    expect(mockGetQuery).toHaveBeenLastCalledWith(5, FILTER, {
      limit: 50,
      offset: 2,
    });
  });

  it('clears the appended page and returns to the first page after refresh', async () => {
    mockGetQuery
      .mockResolvedValueOnce(createResult([1, 2], 3))
      .mockResolvedValueOnce(createResult([2, 3], 3))
      .mockResolvedValueOnce(createResult([1, 2], 3));

    const hook = await renderHook();
    await act(async () => {
      await hook.getState().loadMore();
    });
    await act(async () => undefined);
    expect(listIds(hook.getState())).toEqual([1, 2, 3]);

    await act(async () => {
      hook.getState().refresh();
    });
    await act(async () => undefined);

    expect(listIds(hook.getState())).toEqual([1, 2]);
    expect(hook.getState().hasMore).toBe(true);
  });
});
