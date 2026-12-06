import React from 'react';
import { Pressable } from 'react-native';
import {
  ASSET_CLASSIFICATION,
  ASSET_TYPE,
  type AssetRow,
} from '@pennyspring/api';
import {
  Column,
  Empty,
  Popup,
  Row,
  Text,
  createUseSheetStyle,
} from '@pennyspring/ui';

import { formatCurrency } from '../detail/detailData';

const useStyles = createUseSheetStyle(token => ({
  body: {
    gap: token.marginXXS,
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

interface DraftAssetPickerProps {
  open: boolean;
  titleText: string;
  assets: readonly AssetRow[];
  value: number;
  disabledAssetId: number;
  onCancel: () => void;
  onSelect: (asset: AssetRow) => void;
}

function getAssetDescription(asset: AssetRow): string {
  return [
    ASSET_TYPE.label(asset.type),
    ASSET_CLASSIFICATION.label(asset.classification),
    formatCurrency(asset.balance),
  ]
    .filter(Boolean)
    .join(' · ');
}

export function DraftAssetPicker({
  open,
  titleText,
  assets,
  value,
  disabledAssetId,
  onCancel,
  onSelect,
}: DraftAssetPickerProps): React.ReactElement {
  const styles = useStyles();

  return (
    <Popup.FloatingPanel
      closeOnMaskClick
      height="60%"
      onCancel={onCancel}
      onOpenChange={nextOpen => {
        if (!nextOpen) {
          onCancel();
        }
      }}
      open={open}
      scrollEnabled
      titleText={titleText}
    >
      <Column style={styles.body}>
        {assets.length === 0 ? (
          <Empty
            descriptionText="请先在资产管理中添加可用资产。"
            size="small"
            style={styles.state}
            titleText="没有可选资产"
          />
        ) : (
          assets.map(asset => {
            const isDisabled = asset.id === disabledAssetId;
            const isCurrent = asset.id === value;
            return (
              <Pressable
                accessibilityRole="button"
                disabled={isDisabled}
                key={asset.id}
                onPress={() => onSelect(asset)}
                style={({ pressed }) => [
                  styles.option,
                  pressed && !isDisabled ? styles.optionPressed : null,
                  isDisabled ? styles.optionDisabled : null,
                ]}
              >
                <Row style={styles.optionTitleRow}>
                  <Text
                    numberOfLines={1}
                    size="sm"
                    style={styles.optionName}
                    weight={isCurrent ? 'semibold' : undefined}
                  >
                    {asset.name}
                  </Text>
                  {isCurrent ? (
                    <Text color="primary" size="xs">
                      当前
                    </Text>
                  ) : null}
                </Row>
                <Text color="tertiary" size="xs">
                  {getAssetDescription(asset)}
                </Text>
              </Pressable>
            );
          })
        )}
      </Column>
    </Popup.FloatingPanel>
  );
}
