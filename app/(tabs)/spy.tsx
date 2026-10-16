// Powered by OnSpace.AI
import React from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '@/constants/theme';
import { Button, EmptyState, FilterBar, Header, Input, MediaCard, PlatformSelector, ThemedText } from '@/components';
import { useSpy } from '@/hooks/useSpy';
import { SortKey } from '@/types';

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'top', label: 'الأشهر (تفاعل)' },
  { key: 'views_desc', label: 'المشاهدات: الأعلى' },
  { key: 'views_asc', label: 'المشاهدات: الأقل' },
];

export default function SpyScreen() {
  const { platform, url, setPlatform, setUrl, analyze, loading, results, hasAnalyzed, sortKey, setSortKey } =
    useSpy();

  const header = (
    <View style={{ gap: spacing.md }}>
      <Header title="تحليل المنافسين" subtitle="حلّل حساب منافس على المنصات الثلاث" />
      <PlatformSelector selected={platform} onSelect={setPlatform} />
      <Input
        label="رابط حساب المنافس (URL)"
        value={url}
        onChangeText={setUrl}
        placeholder="مثال: tiktok.com/@brand"
        autoCapitalize="none"
        keyboardType="url"
      />
      <Button
        title={loading ? 'جارِ التحليل...' : 'تحليل الحساب'}
        variant="analysis"
        icon="analytics"
        onPress={analyze}
        loading={loading}
        disabled={!platform}
        fullWidth
      />
      {results.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <ThemedText variant="label">{`آخر ${results.length} منشور · مرتبة حسب:`}</ThemedText>
          <FilterBar options={SORT_OPTIONS} value={sortKey} onChange={setSortKey} />
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={loading ? [] : results}
        keyExtractor={(i) => i.id}
        numColumns={2}
        renderItem={({ item }) => <MediaCard item={item} />}
        ListHeaderComponent={header}
        columnWrapperStyle={styles.columns}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          loading ? (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.teal} size="large" />
              <ThemedText variant="subtle" center>
                جارِ سحب وتحليل المنشورات...
              </ThemedText>
            </View>
          ) : hasAnalyzed ? null : (
            <EmptyState
              icon="search"
              title="ابدأ بدراسة منافس"
              subtitle="اختر المنصة وأدخل رابط الحساب ثم اضغط تحليل لعرض أفضل منشوراته."
            />
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md },
  columns: { gap: spacing.sm, marginBottom: spacing.sm },
  loading: { paddingVertical: spacing.xxl, gap: spacing.md, alignItems: 'center' },
});
