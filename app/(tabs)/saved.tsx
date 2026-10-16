// Powered by OnSpace.AI
import React from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '@/constants/theme';
import { EmptyState, Header, MediaCard } from '@/components';
import { useSaved } from '@/hooks/useSaved';

export default function SavedScreen() {
  const { saved } = useSaved();

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={saved}
        keyExtractor={(i) => i.id}
        numColumns={2}
        renderItem={({ item }) => <MediaCard item={item} />}
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.md }}>
            <Header title="المحفوظات" subtitle={`${saved.length} عنصر في مكتبة الإلهام`} />
          </View>
        }
        columnWrapperStyle={styles.columns}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <EmptyState
            icon="bookmark-outline"
            title="مكتبتك فارغة"
            subtitle="احفظ الفيديوهات والإعلانات الفائزة بالضغط على أيقونة الحفظ لتجدها هنا."
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xxl },
  columns: { gap: spacing.sm, marginBottom: spacing.sm },
});
