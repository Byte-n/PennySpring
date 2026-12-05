import React from 'react';
import { Pressable } from 'react-native';
import {
  Column,
  Empty,
  Loading,
  Popup,
  Row,
  Text,
  createUseSheetStyle,
} from '@pennyspring/ui';

import {
  getDraftBookKey,
  type DraftBookTarget,
} from '../../../../features/quickBookDraft/draftBook';
import type { DraftBookOption } from '../../../../features/quickBookDraft/draftBookOptions';

const SWITCH_HINT =
  '切换账本会按名称匹配新账本的类型、标签和资产，匹配不到的内容留空。';

const useStyles = createUseSheetStyle(token => ({
  body: {
    gap: token.marginXXS,
  },
  hint: {
    paddingBottom: token.marginXS,
  },
  option: {
    borderRadius: token.borderRadiusSM,
    gap: token.marginXXS / 2,
    paddingHorizontal: token.paddingSM,
    paddingVertical: token.paddingSM / 2,
  },
  optionPressed: {
    backgroundColor: token.colorFillQuaternary,
  },
  optionDisabled: {
    opacity: token.opacityLoading,
  },
  optionTitleRow: {
    alignItems: 'center',
    gap: token.marginXS,
  },
  optionName: {
    flex: 1,
    minWidth: 0,
  },
  state: {
    paddingVertical: token.paddingLG,
  },
}));

interface DraftBookPickerProps {
  open: boolean;
  isLoading: boolean;
  options: readonly DraftBookOption[];
  currentKey: string;
  onCancel: () => void;
  onSelect: (target: DraftBookTarget) => void;
}

export function DraftBookPicker({
  open,
  isLoading,
  options,
  currentKey,
  onCancel,
  onSelect,
}: DraftBookPickerProps): React.ReactElement {
  const styles = useStyles();

  function renderBody(): React.ReactNode {
    if (isLoading) {
      return (
        <Row justify="center" style={styles.state}>
          <Loading size="small" />
        </Row>
      );
    }
    if (options.length === 0) {
      return (
        <Empty
          descriptionText="请先在账本管理中创建或连接账本。"
          size="small"
          style={styles.state}
          titleText="没有可选账本"
        />
      );
    }
    return options.map(option => {
      const isCurrent = getDraftBookKey(option.target) === currentKey;
      const isUnavailable = option.unavailableReason !== '';
      const isDisabled = isCurrent || isUnavailable;
      return (
        <Pressable
          accessibilityRole="button"
          disabled={isDisabled}
          key={getDraftBookKey(option.target)}
          onPress={() => onSelect(option.target)}
          style={({ pressed }) => [
            styles.option,
            pressed && !isDisabled ? styles.optionPressed : null,
            isUnavailable ? styles.optionDisabled : null,
          ]}
        >
          <Row style={styles.optionTitleRow}>
            <Text
              numberOfLines={1}
              size="sm"
              style={styles.optionName}
              weight={isCurrent ? 'semibold' : undefined}
            >
              {option.target.bookName}
            </Text>
            {isCurrent ? (
              <Text color="primary" size="xs">
                当前
              </Text>
            ) : null}
          </Row>
          {isUnavailable ? (
            <Text color="tertiary" size="xs">
              {option.unavailableReason}
            </Text>
          ) : null}
        </Pressable>
      );
    });
  }

  return (
    <Popup.FloatingPanel
      closeOnMaskClick
      height="52%"
      onCancel={onCancel}
      onOpenChange={nextOpen => {
        if (!nextOpen) {
          onCancel();
        }
      }}
      open={open}
      scrollEnabled
      titleText="记入哪个账本"
    >
      <Column style={styles.body}>
        <Text color="tertiary" size="xs" style={styles.hint}>
          {SWITCH_HINT}
        </Text>
        {renderBody()}
      </Column>
    </Popup.FloatingPanel>
  );
}
