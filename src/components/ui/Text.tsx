import React from 'react';
import {Text as NativeText, TextProps} from 'react-native';
import {FONT_FAMILIES, M3_TYPE, M3TypeRole} from '../../theme/typography';

export const RawText = NativeText;

interface AppTextProps extends Omit<TextProps, 'role'> {
  role?: M3TypeRole;
}

const AppText = ({
  role = 'bodyMedium',
  style,
  maxFontSizeMultiplier = 1.12,
  ...props
}: AppTextProps) => (
  <NativeText
    maxFontSizeMultiplier={maxFontSizeMultiplier}
    {...props}
    style={[M3_TYPE[role], {fontFamily: M3_TYPE[role].fontFamily ?? FONT_FAMILIES.brand}, style]}
  />
);

export default AppText;
