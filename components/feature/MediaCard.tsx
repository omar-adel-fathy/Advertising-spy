// Powered by OnSpace.AI
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { colors, radius, spacing } from '@/constants/theme';
import { MediaItem } from '@/types';
import { CONTENT_TYPE_META } from '@/services/mediaService';
import { useSaved } from '@/hooks/useSaved';
import { ThemedText } from '../ui/ThemedText';
import { SourceBadge } from './SourceBadge';
import { MetricPill } from './MetricPill';

export function MediaCard({ item }: { item: MediaItem }) {
  const router = useRouter();
  const { isSaved, toggleSave } = useSaved();
  const saved = isSaved(item.id);
  const isAd = item.source === 'meta';

  return (
    <Pressable
      onPress={() => router.push(`/analysis/${item.id}`)}
      style={({ pressed }) => [styles.card, pressed ? { opacity: 0.9 } : null]}
    >
      <View style={styles.thumbWrap}>
        <Image source={{ uri: item.thumbnail }} style={styles.thumb} contentFit="cover" transition={200} />
        <View style={styles.topRow}>
          <Pressable onPress={() => toggleSave(item)} hitSlop={8} style={styles.saveBtn}>
            <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={16} color={saved ? colors.gold : '#fff'} />
          </Pressable>
          <SourceBadge source={item.source} />
        </View>
        <View style={styles.typeTag}>
          <Ionicons name={item.type === 'video' ? 'play' : 'image'} size={11} color="#fff" />
        </View>
        {isAd ? (
          <View style={[styles.statusTag, { backgroundColor: item.adActive ? colors.teal : 'rgba(16,28,54,0.7)' }]}>
            <ThemedText style={[styles.statusTxt, { color: item.adActive ? colors.primary : '#fff' }]}>
              {item.adActive ? 'نشط' : 'متوقف'}
            </ThemedText>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <View style={styles.tagRow}>
          <View style={styles.typeChip}>
            <ThemedText style={styles.typeChipTxt}>{CONTENT_TYPE_META[item.contentType].label}</ThemedText>
          </View>
        </View>
        <ThemedText variant="label" numberOfLines={2}>
          {item.title}
        </ThemedText>
        <ThemedText variant="subtle" numberOfLines={1}>
          {item.author}
        </ThemedText>
        <View style={styles.metrics}>
          <MetricPill icon="eye-outline" value={item.metrics.views} />
          <MetricPill icon="heart-outline" value={item.metrics.likes} color={colors.instagram} />
          <MetricPill icon="chatbubble-outline" value={item.metrics.comments} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  thumbWrap: { width: '100%', aspectRatio: 3 / 4, backgroundColor: colors.surfaceAlt },
  thumb: { width: '100%', height: '100%' },
  topRow: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    right: spacing.sm,
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  saveBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(16,28,54,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeTag: {
    position: 'absolute',
    bottom: spacing.sm,
    left: spacing.sm,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(16,28,54,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTag: {
    position: 'absolute',
    bottom: spacing.sm,
    right: spacing.sm,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: radius.sm,
    justifyContent: 'center',
  },
  statusTxt: { fontSize: 11 },
  body: { padding: spacing.sm, gap: 4 },
  tagRow: { flexDirection: 'row-reverse' },
  typeChip: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  typeChipTxt: { fontSize: 11, color: colors.royalBlue, fontFamily: 'IBMPlexSansArabic_600SemiBold' },
  metrics: { flexDirection: 'row-reverse', justifyContent: 'space-between', marginTop: 2 },
});
