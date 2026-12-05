import {
  RECORD_TYPE_CATEGORY,
  type AssetRow,
  type DraftItem,
  type QuickBookDraftPreset,
  type TagRow,
  type TypeRow,
} from '@pennyspring/api';

export interface DraftBookCatalog {
  types: readonly TypeRow[];
  tags: readonly TagRow[];
  assets: readonly AssetRow[];
}

export interface RemapDraftToBookParams {
  items: readonly DraftItem[];
  preset: QuickBookDraftPreset;
  source: DraftBookCatalog;
  target: DraftBookCatalog;
}

export interface RemapDraftToBookResult {
  items: DraftItem[];
  preset: QuickBookDraftPreset;
  /** 存在未匹配类型、资产或标签，仍需用户补全的笔数。 */
  unmatchedItemCount: number;
}

interface MatchResult<T> {
  value: T | undefined;
  multiple: boolean;
}

interface RemapContext {
  sourceTypesById: ReadonlyMap<number, TypeRow>;
  sourceAssetsById: ReadonlyMap<number, AssetRow>;
  sourceTagsById: ReadonlyMap<number, TagRow>;
  targetTypeIndex: ReadonlyMap<string, TypeRow[]>;
  targetAssetIndex: ReadonlyMap<string, AssetRow[]>;
  targetTagsByName: ReadonlyMap<string, TagRow[]>;
}

interface RemapAssetResult {
  id: number;
  name: string;
  unmatched: boolean;
  warnings: string[];
}

const KEY_SEPARATOR = '\u0000';

/** resolveEntity 产生的旧账本实体警告；换账本后已失效。 */
function isBookScopedWarning(warning: string): boolean {
  return (
    warning.includes('不属于当前账本') ||
    warning.includes('在当前账本中不存在') ||
    /^(?:类型|资产|转入资产)无效，已留空待确认$/.test(warning)
  );
}

function mapById<T extends { id: number }>(rows: readonly T[]): Map<number, T> {
  return new Map(rows.map(row => [row.id, row]));
}

function buildTypePath(
  type: TypeRow,
  typesById: ReadonlyMap<number, TypeRow>,
): string {
  const names: string[] = [];
  const visited = new Set<number>();
  let current: TypeRow | undefined = type;
  while (current !== undefined && !visited.has(current.id)) {
    visited.add(current.id);
    names.unshift(current.name);
    current =
      current.parentId > 0 ? typesById.get(current.parentId) : undefined;
  }
  return names.join('/');
}

function typeKey(type: TypeRow, path: string): string {
  return [type.typeCategory, type.specialBehavior, path].join(KEY_SEPARATOR);
}

function assetKey(asset: AssetRow): string {
  return `${asset.name}${KEY_SEPARATOR}${asset.type}`;
}

function indexTypes(
  types: readonly TypeRow[],
  typesById: ReadonlyMap<number, TypeRow>,
): Map<string, TypeRow[]> {
  const index = new Map<string, TypeRow[]>();
  types.forEach(type => {
    const key = typeKey(type, buildTypePath(type, typesById));
    const list = index.get(key);
    if (list === undefined) {
      index.set(key, [type]);
    } else {
      list.push(type);
    }
  });
  return index;
}

function indexAssets(assets: readonly AssetRow[]): Map<string, AssetRow[]> {
  const index = new Map<string, AssetRow[]>();
  assets.forEach(asset => {
    const key = assetKey(asset);
    const list = index.get(key);
    if (list === undefined) {
      index.set(key, [asset]);
    } else {
      list.push(asset);
    }
  });
  return index;
}

function indexTagsByName(tags: readonly TagRow[]): Map<string, TagRow[]> {
  const index = new Map<string, TagRow[]>();
  tags.forEach(tag => {
    const list = index.get(tag.name);
    if (list === undefined) {
      index.set(tag.name, [tag]);
    } else {
      list.push(tag);
    }
  });
  return index;
}

function toMatchResult<T>(list: readonly T[] | undefined): MatchResult<T> {
  if (list === undefined || list.length === 0) {
    return { value: undefined, multiple: false };
  }
  if (list.length > 1) {
    return { value: undefined, multiple: true };
  }
  return { value: list[0], multiple: false };
}

function matchType(
  sourceType: TypeRow,
  context: RemapContext,
): MatchResult<TypeRow> {
  const path = buildTypePath(sourceType, context.sourceTypesById);
  return toMatchResult(context.targetTypeIndex.get(typeKey(sourceType, path)));
}

function matchAsset(
  sourceAsset: AssetRow,
  context: RemapContext,
): MatchResult<AssetRow> {
  return toMatchResult(context.targetAssetIndex.get(assetKey(sourceAsset)));
}

function remapAsset(
  assetId: number,
  label: '资产' | '转出资产' | '转入资产',
  isRequired: boolean,
  context: RemapContext,
): RemapAssetResult {
  if (assetId <= 0) {
    return { id: 0, name: '', unmatched: false, warnings: [] };
  }
  const sourceAsset = context.sourceAssetsById.get(assetId);
  if (sourceAsset === undefined) {
    return {
      id: 0,
      name: '',
      unmatched: true,
      warnings: [`原${label}已无法识别，已留空`],
    };
  }
  const match = matchAsset(sourceAsset, context);
  if (match.value !== undefined) {
    return {
      id: match.value.id,
      name: match.value.name,
      unmatched: false,
      warnings: [],
    };
  }
  const suffix = isRequired ? '，请重新选择' : '';
  return {
    id: 0,
    name: '',
    unmatched: true,
    warnings: [
      match.multiple
        ? `目标账本存在多个同名${label}「${sourceAsset.name}」，已留空${suffix}`
        : `原${label}「${sourceAsset.name}」在目标账本不存在，已留空${suffix}`,
    ],
  };
}

interface RemapTagsResult {
  ids: number[];
  unmatched: boolean;
  warnings: string[];
}

function remapTags(
  tagIds: readonly number[],
  context: RemapContext,
): RemapTagsResult {
  const ids: number[] = [];
  const warnings: string[] = [];
  new Set(tagIds).forEach(tagId => {
    const sourceTag = context.sourceTagsById.get(tagId);
    if (sourceTag === undefined) {
      warnings.push(`标签 #${tagId} 已无法识别，已移除`);
      return;
    }
    const match = toMatchResult(context.targetTagsByName.get(sourceTag.name));
    if (match.value !== undefined) {
      ids.push(match.value.id);
      return;
    }
    warnings.push(
      match.multiple
        ? `标签「${sourceTag.name}」在目标账本存在多个同名标签，已移除`
        : `标签「${sourceTag.name}」在目标账本不存在，已移除`,
    );
  });
  return {
    ids: Array.from(new Set(ids)),
    unmatched: warnings.length > 0,
    warnings,
  };
}

function remapItem(
  item: DraftItem,
  context: RemapContext,
): { item: DraftItem; unmatched: boolean } {
  const warnings = item.warnings.filter(
    warning => !isBookScopedWarning(warning),
  );
  let unmatched = false;

  const sourceType =
    item.typeId > 0 ? context.sourceTypesById.get(item.typeId) : undefined;
  let nextType: TypeRow | undefined;
  if (item.typeId > 0) {
    if (sourceType === undefined) {
      unmatched = true;
      warnings.push('原类型已无法识别，已留空，请重新选择');
    } else {
      const match = matchType(sourceType, context);
      nextType = match.value;
      if (nextType === undefined) {
        unmatched = true;
        const path = buildTypePath(sourceType, context.sourceTypesById);
        warnings.push(
          match.multiple
            ? `目标账本存在多个同名类型「${path}」，已留空，请重新选择`
            : `原类型「${path}」在目标账本不存在，已留空，请重新选择`,
        );
      }
    }
  }

  const sourceIsTransfer =
    sourceType?.typeCategory === RECORD_TYPE_CATEGORY.transfer;
  const nextIsTransfer =
    nextType?.typeCategory === RECORD_TYPE_CATEGORY.transfer;
  // 目标类型确定不是转账时，与手动换类型一致地清空转入资产。
  const keepIntoAsset =
    nextIsTransfer || (nextType === undefined && sourceIsTransfer);

  const asset = remapAsset(
    item.assetId,
    keepIntoAsset ? '转出资产' : '资产',
    keepIntoAsset,
    context,
  );
  const intoAsset = keepIntoAsset
    ? remapAsset(item.intoAssetId, '转入资产', true, context)
    : { id: 0, name: '', unmatched: false, warnings: [] };
  const tags = remapTags(item.tagIds, context);

  warnings.push(...asset.warnings, ...intoAsset.warnings, ...tags.warnings);
  unmatched =
    unmatched || asset.unmatched || intoAsset.unmatched || tags.unmatched;

  return {
    item: {
      ...item,
      status: 'pending',
      recordId: 0,
      confirmAttemptId: undefined,
      typeId: nextType?.id ?? 0,
      typeName: nextType?.name ?? item.typeName,
      assetId: asset.id,
      assetName: asset.name,
      intoAssetId: intoAsset.id,
      intoAssetName: intoAsset.name,
      tagIds: tags.ids,
      warnings: Array.from(new Set(warnings)),
    },
    unmatched,
  };
}

function remapPreset(
  preset: QuickBookDraftPreset,
  context: RemapContext,
): QuickBookDraftPreset {
  const sourceType =
    preset.typeId > 0 ? context.sourceTypesById.get(preset.typeId) : undefined;
  const nextType =
    sourceType === undefined ? undefined : matchType(sourceType, context).value;
  const sourceAsset =
    preset.assetId > 0
      ? context.sourceAssetsById.get(preset.assetId)
      : undefined;
  const nextAsset =
    sourceAsset === undefined
      ? undefined
      : matchAsset(sourceAsset, context).value;
  return {
    typeId: nextType?.id ?? 0,
    assetId: nextAsset?.id ?? 0,
  };
}

/**
 * 把草稿逐笔内容从旧账本映射到目标账本。
 *
 * 类型按「完整路径 + 收支分类 + 特殊行为」匹配，标签与资产按名称匹配；
 * 匹配不到或存在多个同名候选时留空并写入中文警告，交给用户补全。
 */
export function remapDraftToBook(
  params: RemapDraftToBookParams,
): RemapDraftToBookResult {
  const context: RemapContext = {
    sourceTypesById: mapById(params.source.types),
    sourceAssetsById: mapById(params.source.assets),
    sourceTagsById: mapById(params.source.tags),
    targetTypeIndex: indexTypes(
      params.target.types,
      mapById(params.target.types),
    ),
    targetAssetIndex: indexAssets(params.target.assets),
    targetTagsByName: indexTagsByName(params.target.tags),
  };

  let unmatchedItemCount = 0;
  const items = params.items.map(item => {
    const result = remapItem(item, context);
    if (result.unmatched) {
      unmatchedItemCount += 1;
    }
    return result.item;
  });

  return {
    items,
    preset: remapPreset(params.preset, context),
    unmatchedItemCount,
  };
}
