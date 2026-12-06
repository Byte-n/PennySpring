import { genFontSizes } from './genFontSizes';

function round(value: number): number {
  return Math.round(value);
}

export function genFontMapToken(base: number): Record<string, number> {
  const fontSizes = genFontSizes(base);
  const fontSizeXS = 12; // 最小字号固定为 12px
  const fontSizeSM = fontSizes[0];
  const fontSize = fontSizes[1];
  const fontSizeLG = fontSizes[2];
  const fontSizeXL = fontSizes[3];

  const fontSizeHeading1 = fontSizes[6];
  const fontSizeHeading2 = fontSizes[5];
  const fontSizeHeading3 = fontSizes[4];
  const fontSizeHeading4 = fontSizes[3];
  const fontSizeHeading5 = fontSizes[2];

  // 行高 = 字号 + 固定像素：正文/辅助档收紧到 +4，标题维持原有的 +10 不变。
  // 输出为像素值，可直接用于 RN lineHeight 样式。
  const lineHeightXSRatio = (((fontSizeXS + 4) / fontSizeXS) * 1000) / 1000;
  const lineHeightSMRatio = (((fontSizeSM + 4) / fontSizeSM) * 1000) / 1000;
  const lineHeightRatio = (((fontSize + 4) / fontSize) * 1000) / 1000;
  const lineHeightLGRatio = (((fontSizeLG + 4) / fontSizeLG) * 1000) / 1000;
  const lineHeightXLRatio = (((fontSizeXL + 4) / fontSizeXL) * 1000) / 1000;
  const lineHeightHeading1Ratio =
    (((fontSizeHeading1 + 10) / fontSizeHeading1) * 1000) / 1000;
  const lineHeightHeading2Ratio =
    (((fontSizeHeading2 + 10) / fontSizeHeading2) * 1000) / 1000;
  const lineHeightHeading3Ratio =
    (((fontSizeHeading3 + 10) / fontSizeHeading3) * 1000) / 1000;
  const lineHeightHeading4Ratio =
    (((fontSizeHeading4 + 10) / fontSizeHeading4) * 1000) / 1000;
  const lineHeightHeading5Ratio =
    (((fontSizeHeading5 + 10) / fontSizeHeading5) * 1000) / 1000;

  const lineHeightXS = round(lineHeightXSRatio * fontSizeXS);
  const lineHeightSM = round(lineHeightSMRatio * fontSizeSM);
  const lineHeight = round(lineHeightRatio * fontSize);
  const lineHeightLG = round(lineHeightLGRatio * fontSizeLG);
  const lineHeightXL = round(lineHeightXLRatio * fontSizeXL);
  const lineHeightHeading1 = round(lineHeightHeading1Ratio * fontSizeHeading1);
  const lineHeightHeading2 = round(lineHeightHeading2Ratio * fontSizeHeading2);
  const lineHeightHeading3 = round(lineHeightHeading3Ratio * fontSizeHeading3);
  const lineHeightHeading4 = round(lineHeightHeading4Ratio * fontSizeHeading4);
  const lineHeightHeading5 = round(lineHeightHeading5Ratio * fontSizeHeading5);

  return {
    fontSizeXS,
    fontSizeSM,
    fontSize,
    fontSizeLG,
    fontSizeXL,
    fontSizeHeading1,
    fontSizeHeading2,
    fontSizeHeading3,
    fontSizeHeading4,
    fontSizeHeading5,
    lineHeightXS,
    lineHeightSM,
    lineHeight,
    lineHeightLG,
    lineHeightXL,
    lineHeightHeading1,
    lineHeightHeading2,
    lineHeightHeading3,
    lineHeightHeading4,
    lineHeightHeading5,
  };
}
