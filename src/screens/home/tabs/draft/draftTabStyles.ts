import { createUseSheetStyle, toShadowStyle } from '@pennyspring/ui';

const PILL_RADIUS = 999;

export const useDraftTabStyles = createUseSheetStyle(token => ({
  container: {
    flex: 1,
    backgroundColor: token.colorBgLayout,
  },
  content: {
    flexGrow: 1,
    gap: token.marginSM,
    padding: token.padding,
    paddingBottom: token.paddingXL,
  },
  state: {
    flexGrow: 1,
    paddingVertical: token.paddingLG,
  },
  summary: {
    alignItems: 'center',
    paddingHorizontal: token.paddingXXS,
  },
  overview: {
    alignItems: 'center',
    backgroundColor: token.colorBgContainer,
    borderRadius: token.borderRadiusLG,
    paddingHorizontal: token.paddingSM,
    paddingVertical: token.paddingXS,
    ...toShadowStyle(token.boxShadowTertiary),
  },
  overviewBadge: {
    alignItems: 'center',
    backgroundColor: token.colorPrimaryBg,
    borderRadius: token.borderRadius,
    height: token.sizeXL,
    justifyContent: 'center',
    width: token.sizeXL,
  },
  overviewInfo: {
    flex: 1,
    minWidth: 0,
  },
  overviewTitle: {
    flexShrink: 1,
    minWidth: 0,
  },
  card: {
    gap: token.marginXS,
    padding: token.paddingSM,
    backgroundColor: token.colorBgContainer,
    borderRadius: token.borderRadiusLG,
    ...toShadowStyle(token.boxShadowTertiary),
  },
  cardAccent: {
    borderRadius: PILL_RADIUS,
    height: token.sizeXXS,
    width: '100%',
  },
  cardAccentPrimary: {
    backgroundColor: token.colorPrimary,
  },
  cardAccentSuccess: {
    backgroundColor: token.colorSuccess,
  },
  cardAccentError: {
    backgroundColor: token.colorError,
  },
  cardAccentInfo: {
    backgroundColor: token.colorInfo,
  },
  cardHeader: {
    alignItems: 'center',
  },
  headerLeft: {
    alignItems: 'center',
    flex: 1,
    gap: token.marginXS,
    minWidth: 0,
  },
  bookBadge: {
    alignItems: 'center',
    backgroundColor: token.colorPrimaryBg,
    borderRadius: token.borderRadius,
    height: token.sizeXL,
    justifyContent: 'center',
    width: token.sizeXL,
  },
  headerMain: {
    flex: 1,
    minWidth: 0,
  },
  headerTitleRow: {
    alignItems: 'center',
    flexShrink: 1,
    gap: token.marginXXS / 2,
    minWidth: 0,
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
  headerActions: {
    alignItems: 'center',
    flexShrink: 0,
    gap: token.marginXXS,
  },
  statusPill: {
    alignItems: 'center',
    borderRadius: PILL_RADIUS,
    flexDirection: 'row',
    gap: token.marginXXS,
    height: token.controlHeightXS,
    justifyContent: 'center',
    paddingHorizontal: token.paddingXS,
  },
  statusDot: {
    borderRadius: PILL_RADIUS,
    height: token.sizeXXS,
    width: token.sizeXXS,
  },
  statusDotMuted: {
    backgroundColor: token.colorTextTertiary,
  },
  statusDotSuccess: {
    backgroundColor: token.colorSuccess,
  },
  statusDotError: {
    backgroundColor: token.colorError,
  },
  statusDotInfo: {
    backgroundColor: token.colorInfo,
  },
  statusPillMuted: {
    backgroundColor: token.colorFillQuaternary,
  },
  statusPillPrimary: {
    backgroundColor: token.colorPrimaryBg,
  },
  statusPillSuccess: {
    backgroundColor: token.colorSuccessBg,
  },
  statusPillError: {
    backgroundColor: token.colorErrorBg,
  },
  statusPillInfo: {
    backgroundColor: token.colorInfoBg,
  },
  imageButton: {
    alignItems: 'center',
    backgroundColor: token.colorFillQuaternary,
    borderRadius: PILL_RADIUS,
    flexDirection: 'row',
    flexShrink: 0,
    gap: token.marginXXS / 2,
    height: token.controlHeightXS,
    paddingHorizontal: token.paddingXS,
  },
  imageButtonPressed: {
    backgroundColor: token.colorFill,
  },
  errorStrip: {
    alignItems: 'flex-start',
    backgroundColor: token.colorErrorBg,
    borderRadius: token.borderRadius,
    flexDirection: 'row',
    gap: token.marginXXS,
    paddingHorizontal: token.paddingXS,
    paddingVertical: token.paddingXXS,
  },
  errorText: {
    flexShrink: 1,
    minWidth: 0,
  },
  generatingRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: token.marginXXS,
  },
  items: {
    gap: 0,
  },
  itemBlock: {
    gap: token.marginXXS,
    paddingVertical: token.paddingXS,
  },
  itemDivider: {
    borderTopWidth: token.lineWidth,
    borderTopColor: token.colorSplit,
  },
  itemMain: {
    alignItems: 'center',
    gap: token.marginSM,
  },
  itemAmount: {
    flexShrink: 0,
    justifyContent: 'center',
  },
  itemInfo: {
    flex: 1,
    justifyContent: 'center',
    minWidth: 0,
  },
  itemRight: {
    alignItems: 'center',
    flexShrink: 0,
    gap: token.marginXXS,
  },
  itemType: {},
  itemTime: {},
  timePressable: {
    alignSelf: 'flex-start',
  },
  num: {
    fontVariant: ['tabular-nums'],
  },
  confirmedHint: {
    alignItems: 'center',
    backgroundColor: token.colorSuccessBg,
    borderRadius: PILL_RADIUS,
    flexDirection: 'row',
    gap: token.marginXXS / 2,
    height: token.controlHeightXS,
    paddingHorizontal: token.paddingXS,
  },
  iconButton: {
    alignItems: 'center',
    backgroundColor: token.colorBgContainer,
    borderColor: token.colorBorderSecondary,
    borderRadius: token.borderRadiusSM,
    borderWidth: token.lineWidth,
    flexShrink: 0,
    height: token.controlHeightXS + token.paddingXXS,
    justifyContent: 'center',
    width: token.controlHeightXS + token.paddingXXS,
  },
  iconButtonActive: {
    backgroundColor: token.colorPrimaryBg,
    borderColor: token.colorPrimaryBorder,
  },
  iconButtonPressed: {
    backgroundColor: token.colorFillSecondary,
  },
  metaRow: {
    alignItems: 'center',
    gap: token.marginXXS,
    minWidth: 0,
  },
  assetLine: {
    alignItems: 'center',
    flexShrink: 1,
    flexDirection: 'row',
    gap: token.marginXXS,
    minWidth: 0,
  },
  assetText: {
    flexShrink: 1,
    includeFontPadding: false,
    lineHeight: token.fontSizeXS,
    minWidth: 0,
  },
  metaSpacer: {
    flex: 1,
  },
  itemTags: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    gap: token.marginXXS,
    justifyContent: 'flex-end',
    minWidth: 0,
    overflow: 'hidden',
  },
  itemTagsPressed: {
    opacity: token.opacityLoading,
  },
  tagChip: {
    alignItems: 'center',
    backgroundColor: token.colorFillQuaternary,
    borderColor: token.colorBorderSecondary,
    borderRadius: PILL_RADIUS,
    borderWidth: token.lineWidth,
    flexShrink: 1,
    height: token.controlHeightXS,
    justifyContent: 'center',
    minWidth: 0,
    paddingHorizontal: token.paddingXXS,
  },
  tagText: {
    flexShrink: 1,
  },
  inlinePressable: {
    flexShrink: 1,
    minWidth: 0,
  },
  textPressed: {
    opacity: token.opacityLoading,
  },
  missChip: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: token.colorWarningBg,
    borderRadius: PILL_RADIUS,
    height: token.controlHeightXS,
    justifyContent: 'center',
    paddingHorizontal: token.paddingXS,
  },
  missChipDisabled: {
    opacity: token.opacityLoading,
  },
  missChipPressed: {
    backgroundColor: token.colorWarningBgHover,
  },
  itemMeta: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: token.marginXXS,
    overflow: 'hidden',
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
    borderRadius: PILL_RADIUS,
    flexShrink: 0,
    height: token.controlHeightXS,
    justifyContent: 'center',
    paddingHorizontal: token.paddingXXS,
  },
  totalStrip: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: token.marginXS,
  },
  totalItem: {
    alignItems: 'baseline',
    borderRadius: token.borderRadius,
    flexDirection: 'row',
    gap: token.marginXXS / 2,
    paddingHorizontal: token.paddingXS,
    paddingVertical: token.paddingXXS,
  },
  totalItemExpense: {
    backgroundColor: token.colorErrorBg,
  },
  totalItemIncome: {
    backgroundColor: token.colorSuccessBg,
  },
  totalItemTransfer: {
    backgroundColor: token.colorPrimaryBg,
  },
  totalAmount: {
    fontVariant: ['tabular-nums'],
  },
  totalNote: {
    flexShrink: 0,
  },
  actions: {
    alignItems: 'center',
    borderTopColor: token.colorSplit,
    borderTopWidth: token.lineWidth,
    justifyContent: 'space-between',
    paddingTop: token.paddingXS,
  },
  hiddenTrigger: {
    display: 'none',
  },
}));
