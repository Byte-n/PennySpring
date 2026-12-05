import {
  ASSET_TYPE,
  RECORD_TYPE_CATEGORY,
  RECORD_TYPE_SPECIAL_BEHAVIOR,
  type AssetRow,
  type DraftItem,
  type TagRow,
  type TypeRow,
} from '@pennyspring/api';

import { remapDraftToBook } from '../../src/features/quickBookDraft/remapDraftToBook';

const NOW = new Date(2026, 10, 8, 12, 0).getTime();

function createType(overrides: Partial<TypeRow> = {}): TypeRow {
  return {
    id: 1,
    booksId: 1,
    parentId: 0,
    name: '餐饮',
    icon: 'ForkKnife',
    typeCategory: RECORD_TYPE_CATEGORY.expense,
    isSystem: 'custom',
    specialBehavior: RECORD_TYPE_SPECIAL_BEHAVIOR.none,
    sort: 1,
    createdTime: 0,
    updatedTime: 0,
    ...overrides,
  };
}

function createTag(overrides: Partial<TagRow> = {}): TagRow {
  return {
    id: 1,
    booksId: 1,
    name: '工作',
    icon: '',
    invisible: 'visible',
    createdTime: 0,
    updatedTime: 0,
    ...overrides,
  };
}

function createAsset(overrides: Partial<AssetRow> = {}): AssetRow {
  return {
    id: 1,
    booksId: 1,
    name: '招商银行卡',
    balance: 0,
    totalAmount: 0,
    billingDate: 0,
    repaymentDate: 0,
    type: ASSET_TYPE.capitalAccount,
    classification: 'debit_card',
    invisible: 'visible',
    openBank: '',
    cardNo: '',
    remark: '',
    sort: 1,
    createdTime: 0,
    updatedTime: 0,
    ...overrides,
  };
}

function createItem(overrides: Partial<DraftItem> = {}): DraftItem {
  return {
    status: 'pending',
    recordId: 0,
    typeId: 2,
    typeName: '早餐',
    amountCents: 1200,
    recordTime: NOW,
    remark: '豆浆油条',
    assetId: 21,
    assetName: '招商银行卡',
    intoAssetId: 0,
    intoAssetName: '',
    chargeCents: 0,
    tagIds: [],
    reimbursable: false,
    warnings: [],
    ...overrides,
  };
}

const SOURCE_TYPES: TypeRow[] = [
  createType({ id: 1, name: '餐饮' }),
  createType({ id: 2, name: '早餐', parentId: 1 }),
];

const TARGET_TYPES: TypeRow[] = [
  createType({ id: 101, booksId: 2, name: '餐饮' }),
  createType({ id: 102, booksId: 2, name: '早餐', parentId: 101 }),
];

const SOURCE_TAGS: TagRow[] = [createTag({ id: 11, name: '工作' })];

const TARGET_TAGS: TagRow[] = [
  createTag({ id: 111, booksId: 2, name: '工作' }),
];

const SOURCE_ASSETS: AssetRow[] = [createAsset({ id: 21 })];

const TARGET_ASSETS: AssetRow[] = [createAsset({ id: 121, booksId: 2 })];

function remap(
  items: DraftItem[],
  options: {
    sourceTypes?: TypeRow[];
    targetTypes?: TypeRow[];
    sourceTags?: TagRow[];
    targetTags?: TagRow[];
    sourceAssets?: AssetRow[];
    targetAssets?: AssetRow[];
    preset?: { typeId: number; assetId: number };
  } = {},
) {
  return remapDraftToBook({
    items,
    preset: options.preset ?? { typeId: 0, assetId: 0 },
    source: {
      types: options.sourceTypes ?? SOURCE_TYPES,
      tags: options.sourceTags ?? SOURCE_TAGS,
      assets: options.sourceAssets ?? SOURCE_ASSETS,
    },
    target: {
      types: options.targetTypes ?? TARGET_TYPES,
      tags: options.targetTags ?? TARGET_TAGS,
      assets: options.targetAssets ?? TARGET_ASSETS,
    },
  });
}

describe('remapDraftToBook', () => {
  it('matches types by full path, category and special behavior', () => {
    const result = remap([createItem()]);

    expect(result.items[0]?.typeId).toBe(102);
    expect(result.items[0]?.typeName).toBe('早餐');
    expect(result.items[0]?.warnings).toEqual([]);
    expect(result.unmatchedItemCount).toBe(0);
  });

  it('leaves the type empty and keeps the original name when the category differs', () => {
    const result = remap([createItem()], {
      targetTypes: [
        createType({ id: 101, booksId: 2, name: '餐饮' }),
        createType({
          id: 102,
          booksId: 2,
          name: '早餐',
          parentId: 101,
          typeCategory: RECORD_TYPE_CATEGORY.income,
        }),
      ],
    });

    const item = result.items[0];
    expect(item?.typeId).toBe(0);
    expect(item?.typeName).toBe('早餐');
    expect(
      item?.warnings.some(warning =>
        warning.includes('原类型「餐饮/早餐」在目标账本不存在'),
      ),
    ).toBe(true);
    expect(result.unmatchedItemCount).toBe(1);
  });

  it('leaves the type empty when multiple candidates share the same key', () => {
    const result = remap([createItem()], {
      targetTypes: [
        createType({ id: 101, booksId: 2, name: '餐饮' }),
        createType({ id: 102, booksId: 2, name: '早餐', parentId: 101 }),
        createType({ id: 103, booksId: 2, name: '早餐', parentId: 101 }),
      ],
    });

    const item = result.items[0];
    expect(item?.typeId).toBe(0);
    expect(
      item?.warnings.some(warning =>
        warning.includes('目标账本存在多个同名类型「餐饮/早餐」'),
      ),
    ).toBe(true);
  });

  it('remaps tags by name and drops tags missing from the target book', () => {
    const result = remap([createItem({ tagIds: [11, 12] })], {
      sourceTags: [
        createTag({ id: 11, name: '工作' }),
        createTag({ id: 12, name: '旅行' }),
      ],
    });

    const item = result.items[0];
    expect(item?.tagIds).toEqual([111]);
    expect(
      item?.warnings.some(warning =>
        warning.includes('标签「旅行」在目标账本不存在'),
      ),
    ).toBe(true);
  });

  it('remaps assets by name and asset type', () => {
    const result = remap([createItem()]);

    expect(result.items[0]?.assetId).toBe(121);
    expect(result.items[0]?.assetName).toBe('招商银行卡');
  });

  it('leaves a missing asset empty and warns', () => {
    const result = remap([createItem()], { targetAssets: [] });

    const item = result.items[0];
    expect(item?.assetId).toBe(0);
    expect(item?.assetName).toBe('');
    expect(
      item?.warnings.some(warning =>
        warning.includes('原资产「招商银行卡」在目标账本不存在'),
      ),
    ).toBe(true);
  });

  it('clears the incoming asset when the matched type is not a transfer', () => {
    const sourceTypes = [
      ...SOURCE_TYPES,
      createType({ id: 3, name: '微信零钱', booksId: 1, parentId: 0 }),
    ];
    const result = remap(
      [
        createItem({
          typeId: 2,
          intoAssetId: 22,
          intoAssetName: '微信零钱',
        }),
      ],
      {
        sourceTypes,
        sourceAssets: [
          createAsset({ id: 21 }),
          createAsset({
            id: 22,
            name: '微信零钱',
            classification: 'online_wallet',
          }),
        ],
      },
    );

    const item = result.items[0];
    expect(item?.intoAssetId).toBe(0);
    expect(item?.intoAssetName).toBe('');
  });

  it('keeps transfer assets and warns when they are missing in the target book', () => {
    const transferSourceTypes = [
      createType({
        id: 5,
        name: '转账',
        typeCategory: RECORD_TYPE_CATEGORY.transfer,
      }),
    ];
    const transferTargetTypes = [
      createType({
        id: 105,
        booksId: 2,
        name: '转账',
        typeCategory: RECORD_TYPE_CATEGORY.transfer,
      }),
    ];
    const result = remap(
      [
        createItem({
          typeId: 5,
          typeName: '转账',
          assetId: 21,
          assetName: '招商银行卡',
          intoAssetId: 22,
          intoAssetName: '微信零钱',
        }),
      ],
      {
        sourceTypes: transferSourceTypes,
        targetTypes: transferTargetTypes,
        sourceAssets: [
          createAsset({ id: 21 }),
          createAsset({
            id: 22,
            name: '微信零钱',
            classification: 'online_wallet',
          }),
        ],
        targetAssets: [],
      },
    );

    const item = result.items[0];
    expect(item?.typeId).toBe(105);
    expect(item?.assetId).toBe(0);
    expect(item?.intoAssetId).toBe(0);
    expect(
      item?.warnings.some(warning =>
        warning.includes('原转出资产「招商银行卡」'),
      ),
    ).toBe(true);
    expect(
      item?.warnings.some(warning =>
        warning.includes('原转入资产「微信零钱」'),
      ),
    ).toBe(true);
  });

  it('drops book-scoped warnings and keeps model warnings', () => {
    const result = remap([
      createItem({
        warnings: ['未识别到商家', '类型 2 不属于当前账本，已留空待确认'],
      }),
    ]);

    const item = result.items[0];
    expect(item?.warnings).toEqual(['未识别到商家']);
  });

  it('remaps preset type and asset ids', () => {
    const result = remap([], {
      preset: { typeId: 2, assetId: 21 },
    });

    expect(result.preset).toEqual({ typeId: 102, assetId: 121 });
  });

  it('counts items that still need manual completion', () => {
    const result = remap([
      createItem(),
      createItem({ typeId: 99, typeName: '不存在的类型' }),
    ]);

    expect(result.unmatchedItemCount).toBe(1);
  });
});
