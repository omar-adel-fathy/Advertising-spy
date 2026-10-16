// Powered by OnSpace.AI
import React from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '@/constants/theme';
import { Button, EmptyState, FilterBar, Header, Input, MediaCard, ThemedText } from '@/components';
import { useAds } from '@/hooks/useAds';
import { AdsFilters } from '@/contexts/AdsContext';

const TYPE_OPTIONS: { key: AdsFilters['type']; label: string }[] = [
  { key: 'all', label: 'كل الأنواع' },
  { key: 'video', label: 'فيديو' },
  { key: 'image', label: 'صورة' },
];
const STATUS_OPTIONS: { key: AdsFilters['status']; label: string }[] = [
  { key: 'all', label: 'كل الحالات' },
  { key: 'active', label: 'نشط الآن' },
  { key: 'inactive', label: 'متوقف' },
];
const PLACEMENT_OPTIONS: { key: AdsFilters['placement']; label: string }[] = [
  { key: 'all', label: 'كل المنصات' },
  { key: 'instagram', label: 'إنستغرام' },
  { key: 'facebook', label: 'فيسبوك' },
];

export default function AdsScreen() {
  const { keyword, setKeyword, search, loading, results, hasSearched, filters, setFilters } = useAds();

  const header = (
    <View style={{ gap: spacing.md }}>
      <Header title="دراسة الإعلانات" subtitle="أقوى إعلانات Meta (فيسبوك + إنستغرام) في مجالك" />
      <Input
        label="الكلمة المفتاحية للمجال"
        value={keyword}
        onChangeText={setKeyword}
        placeholder="مثال: perfume · عطور · سكن كير"
        autoCapitalize="none"
      />
      <Button
        title={loading ? 'جارِ البحث...' : 'بحث عن الإعلانات الفائزة'}
        variant="analysis"
        icon="megaphone"
        onPress={search}
        loading={loading}
        disabled={!keyword.trim()}
        fullWidth
      />
      {results.length > 0 || (hasSearched && !loading) ? (
        <View style={{ gap: spacing.sm }}>
          <FilterBar options={TYPE_OPTIONS} value={filters.type} onChange={(v) => setFilters({ ...filters, type: v })} />
          <FilterBar
            options={STATUS_OPTIONS}
            value={filters.status}
            onChange={(v) => setFilters({ ...filters, status: v })}
          />
          <FilterBar
            options={PLACEMENT_OPTIONS}
            value={filters.placement}
            onChange={(v) => setFilters({ ...filters, placement: v })}
          />
          <ThemedText variant="subtle">{`عدد الإعلانات: ${results.length}`}</ThemedText>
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
                جارِ جلب الإعلانات الفائزة...
              </ThemedText>
            </View>
          ) : hasSearched ? (
            <EmptyState icon="funnel-outline" title="لا توجد نتائج بهذه الفلاتر" subtitle="جرّب تغيير النوع أو الحالة أو المنصة." />
          ) : (
            <EmptyState
              icon="megaphone-outline"
              title="ابدأ بدراسة الإعلانات"
              subtitle="اكتب الكلمة المفتاحية لمجالك (مثل perfume) لعرض إعلانات Meta الأكثر نجاحًا على فيسبوك وإنستغرام."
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
