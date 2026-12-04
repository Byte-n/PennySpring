import React, { type ReactNode } from 'react';
import { Pressable } from 'react-native';
import { Icon, Row, Text } from '@pennyspring/ui';
import { createUseSheetStyle } from '@pennyspring/ui';

const CHIP_HEIGHT = 32;
const CHIP_RADIUS = 999;
/** 视觉高度 32 时补足到 44 的上下点击区。 */
const CHIP_HIT_SLOP = 6;
const BADGE_MIN_WIDTH = 16;

const useStyles = createUseSheetStyle(
  (token, { selected }: { selected: boolean }) => ({
    chip: {
      alignItems: 'center',
      backgroundColor: selected
        ? token.colorPrimaryBg
        : token.colorFillQuaternary,
      borderColor: selected ? token.colorPrimaryBorder : 'transparent',
      borderRadius: CHIP_RADIUS,
      borderWidth: token.lineWidth,
      flexDirection: 'row',
      gap: token.marginXXS,
      height: CHIP_HEIGHT,
      paddingHorizontal: token.paddingSM,
    },
    chipPressed: {
      backgroundColor: selected
        ? token.colorPrimaryBgHover
        : token.colorFillTertiary,
    },
    conditionChip: {
      alignItems: 'center',
      backgroundColor: token.colorFillQuaternary,
      borderRadius: CHIP_RADIUS,
      flexDirection: 'row',
      gap: token.marginXXS,
      height: CHIP_HEIGHT,
      paddingHorizontal: token.paddingSM,
    },
    conditionChipPressed: {
      backgroundColor: token.colorFillTertiary,
    },
    badge: {
      alignItems: 'center',
      backgroundColor: token.colorPrimary,
      borderRadius: CHIP_RADIUS,
      justifyContent: 'center',
      minWidth: BADGE_MIN_WIDTH,
      paddingHorizontal: token.paddingXXS,
    },
    badgeText: {
      fontVariant: ['tabular-nums'],
    },
    numeric: {
      fontVariant: ['tabular-nums'],
    },
  }),
);

interface QueryChipProps {
  labelText: string;
  selected?: boolean;
  prefix?: ReactNode;
  suffix?: ReactNode;
  badgeCount?: number;
  onPress: () => void;
  testID?: string;
}

/** 筛选条与筛选浮层的可选项 chip：点击打开浮层或在浮层内切换选中。 */
export function QueryChip({
  labelText,
  selected = false,
  prefix,
  suffix,
  badgeCount,
  onPress,
  testID,
}: QueryChipProps) {
  const styles = useStyles({ selected });

  return (
    <Pressable
      hitSlop={CHIP_HIT_SLOP}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
    >
      {prefix}
      <Text size="sm" weight={selected ? 'semibold' : 'regular'} color="base">
        {labelText}
      </Text>
      {badgeCount !== undefined && badgeCount > 0 ? (
        <Row align="center" justify="center" style={styles.badge}>
          <Text
            size="xs"
            weight="semibold"
            color="lightSolid"
            style={styles.badgeText}
          >
            {badgeCount}
          </Text>
        </Row>
      ) : null}
      {suffix}
    </Pressable>
  );
}

interface ConditionChipProps {
  labelText: string;
  onRemove: () => void;
  testID?: string;
}

/** 已生效条件 chip：点击整体移除该条件。 */
export function ConditionChip({
  labelText,
  onRemove,
  testID,
}: ConditionChipProps) {
  const styles = useStyles({ selected: false });

  return (
    <Pressable
      hitSlop={CHIP_HIT_SLOP}
      onPress={onRemove}
      testID={testID}
      style={({ pressed }) => [
        styles.conditionChip,
        pressed && styles.conditionChipPressed,
      ]}
    >
      <Text size="xs" color="secondary" style={styles.numeric}>
        {labelText}
      </Text>
      <Icon icon="close" size="small" color="tertiary" />
    </Pressable>
  );
}
