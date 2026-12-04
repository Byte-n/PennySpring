import type { RecordQueryRow } from '@pennyspring/api';

/** 构造记录查询结果行；仅测试使用，生产代码不得 import。 */
export function createQueryRow(
  id: number,
  overrides: Partial<RecordQueryRow> = {},
): RecordQueryRow {
  return {
    record: { id },
    recordTime: new Date(2026, 11, 4, 12, 0).getTime(),
    finalAmount: 1000,
    category: 'expense',
    typeId: 1,
    typeName: `类型${id}`,
    iconValue: null,
    assetId: 1,
    assetName: '招商银行',
    intoAssetId: 0,
    intoAssetName: '',
    tags: [],
    ...overrides,
  };
}
