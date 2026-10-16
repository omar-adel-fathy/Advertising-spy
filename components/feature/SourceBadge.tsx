// Powered by OnSpace.AI
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontSize, radius } from '@/constants/theme';
import { SourceKey } from '@/types';
import { ThemedText } from '../ui/ThemedText';

const CONFIG: Record<SourceKey, { icon: keyof typeof Ionicons.glyphMap; color: string; label: string }> = {
  tiktok: { icon: 'logo-tiktok', color: colors.tiktok, label: 'تيك توك' },
  instagram: { icon: 'logo-instagram', color: colors.instagram, label: 'إنستغرام' },
  youtube: { icon: 'logo-youtube', color: colors.youtube, label: 'يوتيوب' },
  meta: { icon: 'logo-facebook', color: colors.meta, label: 'Meta' },
};

export function SourceBadge({ source, showLabel }: { source: SourceKey; showLabel?: boolean }) {
  const c = CONFIG[source];
  return (
    <View style={[styles.badge, { backgroundColor: c.color }]}>
      <Ionicons name={c.icon} size={14} color="#fff" />
      {showLabel ? (
        <ThemedText style={{ color: '#fff', fontSize: fontSize.xs, marginRight: 4 }}>{c.label}</ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 6,
    height: 24,
    borderRadius: radius.sm,
  },
});
