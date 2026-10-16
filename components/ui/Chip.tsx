// Powered by OnSpace.AI
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { colors, fonts, fontSize, radius, spacing } from '@/constants/theme';
import { ThemedText } from './ThemedText';

interface Props {
  label: string;
  active?: boolean;
  onPress: () => void;
}

export function Chip({ label, active, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active ? styles.active : styles.default,
        pressed ? { opacity: 0.85 } : null,
      ]}
    >
      <ThemedText
        style={{
          fontFamily: fonts.semibold,
          fontSize: fontSize.sm,
          color: active ? colors.textInverse : colors.text,
        }}
      >
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: 40,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  default: { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  active: { backgroundColor: colors.primary },
});
