// Powered by OnSpace.AI
import { StyleSheet, TextStyle } from 'react-native';
import { colors, fonts, fontSize, radius, spacing, shadow } from './theme';

// Base RTL text style used across the app
export const rtlText: TextStyle = {
  textAlign: 'right',
  writingDirection: 'rtl',
  includeFontPadding: false,
};

export const sharedStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...shadow.card,
  },
  rowReverse: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSize.xl,
    color: colors.text,
    ...rtlText,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: fontSize.md,
    lineHeight: fontSize.md * 1.6,
    color: colors.text,
    ...rtlText,
  },
  subtle: {
    fontFamily: fonts.regular,
    fontSize: fontSize.sm,
    color: colors.textSubtle,
    ...rtlText,
  },
});

export default sharedStyles;
