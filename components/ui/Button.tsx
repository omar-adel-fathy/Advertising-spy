// Powered by OnSpace.AI
import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, fontSize, radius, spacing } from '@/constants/theme';
import { ThemedText } from './ThemedText';

type Variant = 'primary' | 'analysis' | 'secondary' | 'ghost';

interface Props {
  title: string;
  onPress: () => void;
  variant?: Variant;
  icon?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}

const BG: Record<Variant, string> = {
  primary: colors.primary,
  analysis: colors.teal,
  secondary: colors.surface,
  ghost: 'transparent',
};
const BG_PRESSED: Record<Variant, string> = {
  primary: colors.primaryHover,
  analysis: colors.tealHover,
  secondary: colors.surfaceAlt,
  ghost: colors.surfaceAlt,
};
const FG: Record<Variant, string> = {
  primary: colors.textInverse,
  analysis: colors.primary,
  secondary: colors.text,
  ghost: colors.primary,
};

export function Button({ title, onPress, variant = 'primary', icon, loading, disabled, fullWidth, style }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: pressed ? BG_PRESSED[variant] : BG[variant] },
        variant === 'secondary' ? styles.bordered : null,
        fullWidth ? { alignSelf: 'stretch' } : null,
        pressed ? { transform: [{ scale: 0.98 }] } : null,
        disabled ? { opacity: 0.5 } : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={FG[variant]} />
      ) : (
        <View style={styles.content}>
          {icon ? <Ionicons name={icon} size={18} color={FG[variant]} /> : null}
          <ThemedText style={{ fontFamily: fonts.semibold, fontSize: fontSize.md, color: FG[variant] }}>
            {title}
          </ThemedText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 52,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  bordered: { borderWidth: 1, borderColor: colors.border },
  content: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm },
});
