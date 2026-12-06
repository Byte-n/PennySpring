import {
  QUICK_BOOK_DRAFT_SOURCE,
  RECORD_TYPE_CATEGORY,
  RECORD_TYPE_SPECIAL_BEHAVIOR,
  type AssetRow,
  type DraftItem,
  type TagRow,
  type TypeRow,
} from '@pennyspring/api';

import { beginQuickBookDraftProgress } from './draftProgress';
import type { DraftBookTarget } from './draftBook';
import { quickBookDraftCache } from './draftCacheStorage';

/** 开发预览用占位图，避免依赖设备上的真实截图文件。 */
const PREVIEW_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAUAAAADICAIAAAAWZq/8AAACFklEQVR42u3csQ2AIBRFUUZjDidxHMaxsrZwCApDYeUKJBIDcpIzAcnt3ifE9QQGFTwBCBgQMCBgEDAgYEDAgIBBwICAAQGDgAEBAwIGBAwCBgQMCBgQMAgYEDAgYBAwIGBAwICAQcCAgAEBAwIGAQMCBgQMAgYEDAgYEDAIGBAw0CTgq9zAoAQMAgYEDAgYBAwIGBAwIGAQMCBgQMAgYEDAgIABAYOAAQEDAgYEDLMGvO0HvCQ8ASNgBIyABQwCFjACRsAIWMACRsACBgEbcgACBgEDAgYEDAIGBAwIGBAwCBgQMCBgQMAgYEDAgIBBwDUco+ObAQGDgAUMAhYwCBgELGAQsIBBwAJGwIYcgIABAYOAAQEDAgYBAwIGBAwIGAQMCBgQMCBgEDAgYOCbgJ19O3BHwAgYASNgAQsYAQsYASNgBIyAEbCABSxgDDkAAQMCBgEDAgYEDAIGBAwIGBAwCBgQMCBgQMAgYEDAgIBBwICAAQEDAgYBAwIGBAwIGAQMCBgQMAgYEDAgYEDAIGBAwICAQcCAgAEBAwIGAQMChno5LVMRMAIWMAhYwCBgASNgAQsYAQsYBCxgELCAEbCABYyABQwCFjAIWMAIWMAgYAGDgAWMgAUsYPgnAYOAAQEDAgYBAwIGBAwIGAQMCBgQMAgYEDAgYEDAIGBAwICAAQGDgAEBAwIGAQMCBgQMCBgEDHToARann86m/L0GAAAAAElFTkSuQmCC';

interface PreviewDraftSpec {
  id: string;
  status: 'failed' | 'generating' | 'pending';
  items: readonly DraftItem[];
  /** 需要在草稿级带图之外单独打开「带图」的明细下标。 */
  attachItemIndexes?: readonly number[];
  /** 已记账明细：确认后再标记，用来预览部分完成状态。 */
  confirmedItemIndex?: number;
  errorText?: string;
}

export interface SeedPreviewDraftsInput {
  target: DraftBookTarget;
  types: readonly TypeRow[];
  assets: readonly AssetRow[];
  tags: readonly TagRow[];
}

interface PreviewDraftContext {
  now: number;
  expenseType?: TypeRow;
  incomeType?: TypeRow;
  absorptionType?: TypeRow;
  transferType?: TypeRow;
  primaryAsset?: AssetRow;
  secondaryAsset?: AssetRow;
  tagIds: number[];
}

function pickType(
  types: readonly TypeRow[],
  predicate: (type: TypeRow) => boolean,
): TypeRow | undefined {
  return types.find(predicate);
}

function createContext(input: SeedPreviewDraftsInput): PreviewDraftContext {
  const expenseTypes = input.types.filter(
    type => type.typeCategory === RECORD_TYPE_CATEGORY.expense,
  );
  return {
    now: Date.now(),
    expenseType:
      expenseTypes.find(type => type.parentId > 0) ?? expenseTypes[0],
    incomeType: pickType(
      input.types,
      type => type.typeCategory === RECORD_TYPE_CATEGORY.income,
    ),
    absorptionType: pickType(
      input.types,
      type =>
        type.typeCategory === RECORD_TYPE_CATEGORY.income &&
        (type.specialBehavior ===
          RECORD_TYPE_SPECIAL_BEHAVIOR.refundAbsorption ||
          type.specialBehavior ===
            RECORD_TYPE_SPECIAL_BEHAVIOR.reimbursementAbsorption),
    ),
    transferType: pickType(
      input.types,
      type => type.typeCategory === RECORD_TYPE_CATEGORY.transfer,
    ),
    primaryAsset: input.assets[0],
    secondaryAsset: input.assets[1] ?? input.assets[0],
    tagIds: input.tags.slice(0, 3).map(tag => tag.id),
  };
}

function createItem(
  context: PreviewDraftContext,
  overrides: Partial<DraftItem>,
): DraftItem {
  return {
    status: 'pending',
    recordId: 0,
    typeId: 0,
    typeName: '',
    amountCents: null,
    recordTime: context.now,
    remark: '',
    assetId: 0,
    assetName: '',
    intoAssetId: 0,
    intoAssetName: '',
    chargeCents: 0,
    tagIds: [],
    reimbursable: false,
    attachImage: false,
    warnings: [],
    ...overrides,
  };
}

function buildPendingItems(context: PreviewDraftContext): DraftItem[] {
  const expense = context.expenseType;
  const transfer = context.transferType;
  const primary = context.primaryAsset;
  const secondary = context.secondaryAsset;
  const transferAssets =
    primary !== undefined &&
    secondary !== undefined &&
    primary.id !== secondary.id
      ? { from: primary, to: secondary }
      : undefined;

  return [
    createItem(context, {
      typeId: expense?.id ?? 0,
      typeName: expense?.name ?? '',
      amountCents: 2580,
      recordTime: context.now - 30 * 60 * 1000,
      remark: '团队加班晚餐',
      assetId: primary?.id ?? 0,
      assetName: primary?.name ?? '',
      chargeCents: 50,
      tagIds: context.tagIds,
      reimbursable: true,
      attachImage: true,
    }),
    createItem(context, {
      typeId: expense?.id ?? 0,
      typeName: expense?.name ?? '',
      amountCents: null,
      recordTime: context.now - 20 * 60 * 1000,
      remark: '小票金额被手指遮挡',
      assetId: secondary?.id ?? 0,
      assetName: secondary?.name ?? '',
      warnings: ['小票金额被遮挡，请手动输入'],
    }),
    createItem(context, {
      typeId: 0,
      typeName: '',
      amountCents: 1200,
      recordTime: context.now - 10 * 60 * 1000,
      assetId: primary?.id ?? 0,
      assetName: primary?.name ?? '',
    }),
    createItem(context, {
      typeId: transfer?.id ?? 0,
      typeName: transfer?.name ?? '',
      amountCents: 50000,
      recordTime: context.now - 5 * 60 * 1000,
      assetId: transferAssets?.from.id ?? 0,
      assetName: transferAssets?.from.name ?? '',
      intoAssetId: transferAssets?.to.id ?? 0,
      intoAssetName: transferAssets?.to.name ?? '',
      chargeCents: 100,
    }),
    createItem(context, {
      typeId: transfer?.id ?? 0,
      typeName: transfer?.name ?? '',
      amountCents: 30000,
      recordTime: context.now,
    }),
  ];
}

function buildPartialConfirmedItems(context: PreviewDraftContext): DraftItem[] {
  const expense = context.expenseType;
  const income = context.incomeType;
  return [
    createItem(context, {
      typeId: expense?.id ?? 0,
      typeName: expense?.name ?? '',
      amountCents: 12800,
      recordTime: context.now - 40 * 60 * 1000,
      remark: '打车去客户现场',
      assetId: context.primaryAsset?.id ?? 0,
      assetName: context.primaryAsset?.name ?? '',
      tagIds: context.tagIds.slice(0, 1),
    }),
    createItem(context, {
      typeId: expense?.id ?? 0,
      typeName: expense?.name ?? '',
      amountCents: 6600,
      recordTime: context.now - 25 * 60 * 1000,
      assetId: context.secondaryAsset?.id ?? 0,
      assetName: context.secondaryAsset?.name ?? '',
      tagIds: context.tagIds.slice(0, 2),
      attachImage: true,
    }),
    createItem(context, {
      typeId: income?.id ?? 0,
      typeName: income?.name ?? '',
      amountCents: 5000,
      recordTime: context.now - 15 * 60 * 1000,
      assetId: context.primaryAsset?.id ?? 0,
      assetName: context.primaryAsset?.name ?? '',
    }),
  ];
}

function buildAbsorptionItems(context: PreviewDraftContext): DraftItem[] {
  const absorption = context.absorptionType ?? context.incomeType;
  return [
    createItem(context, {
      typeId: absorption?.id ?? 0,
      typeName: absorption?.name ?? '',
      amountCents: 3200,
      recordTime: context.now - 35 * 60 * 1000,
      remark: '退款需关联原支出',
      assetId: context.primaryAsset?.id ?? 0,
      assetName: context.primaryAsset?.name ?? '',
      warnings: ['退款/报销类收入必须关联一笔支出'],
    }),
    createItem(context, {
      typeId: context.expenseType?.id ?? 0,
      typeName: context.expenseType?.name ?? '',
      amountCents: 9900,
      recordTime: context.now - 8 * 60 * 1000,
      assetId: context.primaryAsset?.id ?? 0,
      assetName: context.primaryAsset?.name ?? '',
    }),
  ];
}

function buildSpecs(context: PreviewDraftContext): PreviewDraftSpec[] {
  return [
    {
      id: 'preview-draft-mixed',
      status: 'pending',
      items: buildPendingItems(context),
      attachItemIndexes: [0],
    },
    {
      id: 'preview-draft-partial',
      status: 'pending',
      items: buildPartialConfirmedItems(context),
      attachItemIndexes: [1],
      confirmedItemIndex: 0,
    },
    {
      id: 'preview-draft-absorption',
      status: 'pending',
      items: buildAbsorptionItems(context),
    },
    {
      id: 'preview-draft-generating',
      status: 'generating',
      items: [],
    },
    {
      id: 'preview-draft-failed',
      status: 'failed',
      items: [],
      errorText: '未能识别截图中的记账信息，请重新截图或点击重试。',
    },
  ];
}

async function seedPendingSpec(
  spec: PreviewDraftSpec,
  input: SeedPreviewDraftsInput,
  context: PreviewDraftContext,
): Promise<void> {
  await quickBookDraftCache.createPlaceholder({
    id: spec.id,
    target: input.target,
    imagePath: PREVIEW_IMAGE,
    source: QUICK_BOOK_DRAFT_SOURCE.share,
    preset: {
      assetId: context.primaryAsset?.id ?? 0,
      typeId: context.expenseType?.id ?? 0,
    },
  });
  await quickBookDraftCache.updateItems(spec.id, spec.items, {
    assetId: context.primaryAsset?.id ?? 0,
    typeId: context.expenseType?.id ?? 0,
  });
  await quickBookDraftCache.markReady(spec.id);
  for (const index of spec.attachItemIndexes ?? []) {
    await quickBookDraftCache.updateItem(spec.id, index, {
      attachImage: true,
    });
  }
  if (spec.confirmedItemIndex !== undefined) {
    await quickBookDraftCache.markItemConfirmed(
      spec.id,
      spec.confirmedItemIndex,
      Date.now(),
    );
  }
}

async function seedSpec(
  spec: PreviewDraftSpec,
  input: SeedPreviewDraftsInput,
  context: PreviewDraftContext,
): Promise<void> {
  if (spec.status === 'pending') {
    await seedPendingSpec(spec, input, context);
    return;
  }
  await quickBookDraftCache.createPlaceholder({
    id: spec.id,
    target: input.target,
    imagePath: PREVIEW_IMAGE,
    source: QUICK_BOOK_DRAFT_SOURCE.share,
  });
  if (spec.status === 'failed') {
    await quickBookDraftCache.markFailed(spec.id, spec.errorText ?? '');
    return;
  }
  // 登记为进行中，避免草稿 Tab 聚焦时被中断校准改成失败。
  beginQuickBookDraftProgress(spec.id);
}

/**
 * 开发预览：向草稿缓存写入覆盖各状态的示例草稿。
 *
 * - 固定草稿 id，重复调用只会覆盖示例，不会堆积；
 * - 使用当前账本的类型、资产与标签，尽量展示真实字段；
 * - 已全部确认的示例无法覆盖，会被跳过并计入失败。
 */
export async function seedPreviewDrafts(
  input: SeedPreviewDraftsInput,
): Promise<{ createdCount: number; skippedCount: number }> {
  const context = createContext(input);
  // 逆序写入，让展示顺序与 specs 顺序一致（后写入的 updatedTime 更大）。
  const specs = buildSpecs(context).reverse();
  let createdCount = 0;
  let skippedCount = 0;
  for (const spec of specs) {
    try {
      await seedSpec(spec, input, context);
      createdCount += 1;
    } catch {
      skippedCount += 1;
    }
  }
  return { createdCount, skippedCount };
}
