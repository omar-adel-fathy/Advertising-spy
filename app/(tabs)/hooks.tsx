// Powered by OnSpace.AI
// مكتبة الهوكات المفضلة — للاستلهام السريع عند كتابة محتوى جديد.
import React, { useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '@/constants/theme';
import { EmptyState, Header, ThemedText } from '@/components';
import { Input } from '@/components';
import { useHooksContext } from '@/contexts/HooksContext';
import { SavedHook, SourceKey } from '@/types';
import { SourceBadge } from '@/components/feature/SourceBadge';
import { formatDate } from '@/lib/format';

export default function HooksScreen() {
  const { hooks, removeHook, toggleHook } = useHooksContext();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return hooks;
    return hooks.filter((h) => h.text.toLowerCase().includes(q) || h.hookType.includes(q));
  }, [hooks, query]);

  const confirmRemove = (h: SavedHook) => {
    Alert.alert('إزالة الهوك', 'هل تريد إزالة هذا الهوك من المكتبة؟', [
      { text: 'إلغاء', style: 'cancel' },
      { text: 'إزالة', style: 'destructive', onPress: () => removeHook(h.id) },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={filtered}
        keyExtractor={(h) => h.id}
        ListHeaderComponent={
          <View style={{ gap: spacing.md, marginBottom: spacing.md }}>
            <Header title="مكتبة الهوكات" subtitle={`${hooks.length} هوك مفضل للاستلهام`} />
            <Input value={query} onChangeText={setQuery} placeholder="ابحث في الهوكات..." autoCapitalize="none" />
          </View>
        }
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.top}>
              <View style={styles.typeChip}>
                <ThemedText style={styles.typeTxt}>{item.hookType}</ThemedText>
              </View>
              <SourceBadge source={item.source as SourceKey} />
            </View>
            <ThemedText variant="body" style={styles.hookText}>
              “{item.text}”
            </ThemedText>
            <View style={styles.bottom}>
              <ThemedText variant="subtle">{`${item.author} · ${formatDate(item.savedAt)}`}</ThemedText>
              <View style={{ flexDirection: 'row-reverse', gap: spacing.sm }}>
                <Pressable onPress={() => toggleHook(item)} hitSlop={8}>
                  <Ionicons name="copy-outline" size={18} color={colors.royalBlue} />
                </Pressable>
                <Pressable onPress={() => confirmRemove(item)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                </Pressable>
              </View>
            </View>
          </View>
        )}
        ListEmptyComponent={
          <EmptyState
            icon="flash-outline"
            title="لا هوكات محفوظة بعد"
            subtitle="عند تحليل أي محتوى، اضغط «حفظ الهوك» لإضافته لمكتبة الاستلهام الخاصة بك."
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xxl },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  top: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  typeChip: { backgroundColor: colors.goldSoft, paddingHorizontal: spacing.sm, height: 26, borderRadius: radius.sm, justifyContent: 'center' },
  typeTxt: { color: colors.primary, fontSize: 12, fontFamily: 'IBMPlexSansArabic_600SemiBold' },
  hookText: { fontFamily: 'IBMPlexSansArabic_600SemiBold' },
  bottom: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
});
