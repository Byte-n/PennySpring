import { createUseSheetStyle, toShadowStyle } from '@pennyspring/ui';

const MISS_CHIP_RADIUS = 999;

export const useDraftTabStyles = createUseSheetStyle(token => ({
  container: {
    flex: 1,
    backgroundColor: token.colorBgLayout,
  },
  content: {
    flexGrow: 1,
    gap: token.marginXS,
    padding: token.padding,
    paddingBottom: token.paddingXL,
  },
  state: {
    flexGrow: 1,
    paddingVertical: token.paddingLG,
  },
  summary: {
    paddingHorizontal: token.paddingXXS,
    paddingTop: token.paddingXXS,
  },
  card: {
    gap: token.marginXXS,
    padding: token.paddingSM,
    backgroundColor: token.colorBgContainer,
    borderRadius: token.borderRadiusLG,
    borderWidth: token.lineWidth,
    borderColor: token.colorSplit,
    ...toShadowStyle(token.boxShadowTertiary),
  },
  metaText: {
    flexShrink: 1,
    minWidth: 0,
  },
  cardMetaRight: {
    alignItems: 'center',
    flexShrink: 0,
  },
  bookSwitch: {
    flexShrink: 1,
    minWidth: 0,
  },
  bookSwitchContent: {
    alignItems: 'center',
    flexShrink: 1,
    gap: token.marginXXS / 2,
    minWidth: 0,
  },
  bookName: {
    flexShrink: 1,
    minWidth: 0,
  },
  cardTime: {
    flexShrink: 0,
  },
  progress: {
    flexShrink: 0,
  },
  imageButton: {
    alignItems: 'center',
    backgroundColor: token.colorFillQuaternary,
    borderRadius: token.borderRadius,
    flexDirection: 'row',
    flexShrink: 0,
    gap: token.marginXXS / 2,
    height: token.controlHeightXS,
    paddingHorizontal: token.paddingXXS,
  },
  imageButtonPressed: {
    backgroundColor: token.colorFill,
  },
  items: {
    gap: token.marginXXS,
  },
  itemBlock: {
    gap: token.marginXXS,
    paddingVertical: token.paddingXXS,
  },
  itemDivider: {
    borderTopWidth: token.lineWidth,
    borderTopColor: token.colorSplit,
  },
  itemMain: {
    alignItems: 'stretch',
  },
  itemAmount: {
    alignSelf: 'stretch',
    flexShrink: 0,
    justifyContent: 'center',
  },
  itemInfo: {
    flex: 1,
    minWidth: 0,
  },
  itemRight: {
    flexShrink: 0,
  },
  itemType: {
    flexShrink: 1,
    includeFontPadding: false,
    lineHeight: token.fontSize,
  },
  itemTime: {
    includeFontPadding: false,
    lineHeight: token.fontSizeXS,
  },
  confirmedHint: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: token.marginXXS / 2,
  },
  assetRoute: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  assetText: {
    flexShrink: 1,
    minWidth: 0,
    includeFontPadding: false,
    lineHeight: token.fontSizeXS,
  },
  timePressable: {
    flexShrink: 0,
  },
  num: {
    fontVariant: ['tabular-nums'],
  },
  inlinePressable: {
    flexShrink: 1,
    minWidth: 0,
  },
  textPressed: {
    opacity: token.opacityLoading,
  },
  itemMeta: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: token.marginXXS,
    overflow: 'hidden',
  },
  itemAssetLine: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: token.marginXXS,
    justifyContent: 'space-between',
    minWidth: 0,
  },
  metaCharge: {
    flexShrink: 0,
  },
  metaRemark: {
    flex: 1,
    minWidth: 0,
  },
  metaBadge: {
    alignItems: 'center',
    backgroundColor: token.colorWarningBg,
    borderRadius: MISS_CHIP_RADIUS,
    flexShrink: 0,
    height: token.controlHeightXS,
    justifyContent: 'center',
    paddingHorizontal: token.paddingXXS,
  },
  itemToolbar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: token.marginXXS,
    minWidth: 0,
  },
  itemTags: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: token.marginXXS,
    height: token.controlHeightXS,
    minWidth: 0,
    overflow: 'hidden',
  },
  itemTagsPressed: {
    opacity: token.opacityLoading,
  },
  tagChip: {
    alignItems: 'center',
    backgroundColor: token.colorFillQuaternary,
    borderRadius: token.borderRadius,
    flexShrink: 1,
    height: token.controlHeightXS,
    justifyContent: 'center',
    minWidth: 0,
    paddingHorizontal: token.paddingXXS,
  },
  tagText: {
    flexShrink: 1,
  },
  iconButton: {
    alignItems: 'center',
    borderRadius: token.borderRadiusSM,
    flexShrink: 0,
    height: token.controlHeightXS,
    justifyContent: 'center',
    width: token.controlHeightXS,
  },
  iconButtonPressed: {
    backgroundColor: token.colorFill,
  },
  missChip: {
    height: token.controlHeightXS,
    paddingHorizontal: token.paddingXXS,
    borderRadius: MISS_CHIP_RADIUS,
    justifyContent: 'center',
    backgroundColor: token.colorWarningBg,
  },
  missChipDisabled: {
    opacity: token.opacityLoading,
  },
  missChipPressed: {
    backgroundColor: token.colorWarningBgHover,
  },
  totalRow: {
    alignItems: 'baseline',
    borderTopColor: token.colorSplit,
    borderTopWidth: token.lineWidth,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: token.marginXXS,
    justifyContent: 'space-between',
    marginTop: token.marginXXS,
    paddingTop: token.paddingXXS,
  },
  totalItems: {
    alignItems: 'baseline',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: token.marginXXS,
  },
  totalItem: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: token.marginXXS / 2,
  },
  totalAmount: {
    fontVariant: ['tabular-nums'],
  },
  totalNote: {
    flexShrink: 0,
  },
  actions: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: token.paddingXXS,
  },
  hiddenTrigger: {
    display: 'none',
  },
}));
