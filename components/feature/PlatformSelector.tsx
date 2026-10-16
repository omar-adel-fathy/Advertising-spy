// Powered by OnSpace.AI
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '@/constants/theme';
import { PlatformKey } from '@/types';
import { ThemedText } from '../ui/ThemedText';

const PLATFORMS: { key: PlatformKey; label: string; icon: keyof typeof Ionicons.glyphMap; color: string }[] = [
  { key: 'tiktok', label: 'تيك توك', icon: 'logo-tiktok', color: colors.tiktok },
  { key: 'instagram', label: 'إنستغرام', icon: 'logo-instagram', color: colors.instagram },
  { key: 'youtube', label: 'يوتيوب', icon: 'logo-youtube', color: colors.youtube },
];

interface Props {
  selected: PlatformKey | null;
  onSelect: (p: PlatformKey) => void;
}

export function PlatformSelector({ selected, onSelect }: Props) {
  return (
    <View style={styles.row}>
      {PLATFORMS.map((p) => {
        const active = selected === p.key;
        return (
          <Pressable
            key={p.key}
            onPress={() => onSelect(p.key)}
            style={({ pressed }) => [
              styles.item,
              { borderColor: active ? p.color : colors.border, backgroundColor: active ? colors.surface : colors.surfaceAlt },
              active ? styles.activeShadow : null,
              pressed ? { opacity: 0.9 } : null,
            ]}
          >
            <View style={[styles.iconWrap, { backgroundColor: p.color }]}>
              <Ionicons name={p.icon} size={22} color="#fff" />
            </View>
            <ThemedText style={{ color: active ? colors.text : colors.textSubtle }} variant="label">
              {p.label}
            </ThemedText>
            {active ? <Ionicons name="checkmark-circle" size={18} color={colors.teal} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row-reverse', gap: spacing.sm },
  item: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    paddingVertical: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconWrap: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  activeShadow: {
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
  },
});
