// Powered by OnSpace.AI
import React from 'react';
import { Text, TextProps, TextStyle } from 'react-native';
import { colors, fonts, fontSize } from '@/constants/theme';

type Variant = 'display' | 'title' | 'section' | 'body' | 'subtle' | 'label' | 'link';

interface Props extends TextProps {
  variant?: Variant;
  color?: string;
  center?: boolean;
  children: React.ReactNode;
}

const VARIANTS: Record<Variant, TextStyle> = {
  display: { fontFamily: fonts.bold, fontSize: fontSize.display, color: colors.text },
  title: { fontFamily: fonts.bold, fontSize: fontSize.xxl, color: colors.text },
  section: { fontFamily: fonts.semibold, fontSize: fontSize.lg, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: fontSize.md, color: colors.text, lineHeight: fontSize.md * 1.6 },
  subtle: { fontFamily: fonts.regular, fontSize: fontSize.sm, color: colors.textSubtle },
  label: { fontFamily: fonts.semibold, fontSize: fontSize.sm, color: colors.text },
  link: { fontFamily: fonts.semibold, fontSize: fontSize.md, color: colors.teal },
};

export function ThemedText({ variant = 'body', color, center, style, children, ...rest }: Props) {
  return (
    <Text
      {...rest}
      style={[
        VARIANTS[variant],
        { textAlign: center ? 'center' : 'right', writingDirection: 'rtl', includeFontPadding: false },
        color ? { color } : null,
        style,
      ]}
    >
      {children}
    </Text>
  );
}
