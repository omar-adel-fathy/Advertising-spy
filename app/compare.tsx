// Powered by OnSpace.AI
// شاشة مقارنة حسابين أو أكثر جنب بعض:
// متوسط Score · أفضل الهوكات · معدل التفاعل + رسم بياني بالأشرطة.
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '@/constants/theme';
import { Button, EmptyState, ThemedText } from '@/components';
import { useSpy } from '@/hooks/useSpy';
import { useAds } from '@/hooks/useAds';
import { useSaved } from '@/hooks/useSaved';
import { accountStats } from '@/services/accountStatsService';
import { AccountStats, PlatformKey, SourceKey } from '@/types';
import { formatNumber, scoreColor } from '@/lib/format';
import { SourceBadge } from '@/components/feature/SourceBadge';

interface Candidate {
  id: string;
  handle: string;
  platform: PlatformKey;
  items: { id: string; hook: string; metrics: { views: number; likes: number; comments: number; shares: number; saves: number } }[];
}

export default function CompareScreen() {
  const router = useRouter();
  const { lastAnalysis } = useSpy();
  const { allResults } = useAds();
  const { saved } = useSaved();
  const [selected, setSelected] = useState<string[]>([]);

  const candidates = useMemo<Candidate[]>(() => {
    const list: Candidate[] = [];
    // 1) آخر حساب تم تحليله في دراسة المنافسين
    if (lastAnalysis) {
      list.push({
        id: `spy:${lastAnalysis.handle}:${lastAnalysis.platform}`,
        handle: lastAnalysis.handle,
        platform: lastAnalysis.platform,
        items: lastAnalysis.items,
      });
    }
    // 2) مجموعات حسب الحساب من الإعلانات المحفوظة/المتاحة — نستخدم الإعلانات كمصدر ثانٍ للمقارنة
    const adGroups = new Map<string, typeof allResults>();
    for (const ad of allResults) {
      const key = ad.author;
      if (!adGroups.has(key)) adGroups.set(key, []);
      adGroups.get(key)!.push(ad);
    }
    for (const [handle, items] of adGroups) {
      if (items.length >= 3) {
        list.push({
          id: `ads:${handle}`,
          handle,
          platform: 'tiktok',
          items,
        });
      }
    }
    // 3) العناصر المحفوظة كمجموعة "مكتبتي"
    if (saved.length >= 3) {
      list.push({
        id: 'saved:library',
        handle: 'مكتبتي المحفوظة',
        platform: 'instagram',
        items: saved,
      });
    }
    return list.slice(0, 6);
  }, [lastAnalysis, allResults, saved]);

  const stats = useMemo(() => {
    return selected
      .map((id) => candidates.find((c) => c.id === id))
      .filter((c): c is Candidate => !!c)
      .map(
        (c): AccountStats =>
          accountStats(
            c.items.map((i) => ({ ...i, source: 'meta', type: 'video', contentType: 'educational', thumbnail: '', title: '', caption: '', niche: '', author: c.handle, publishedAt: new Date().toISOString() })),
            c.handle,
            c.platform,
          ),
      );
  }, [selected, candidates]);

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 4)));
  };

  const maxViews = Math.max(1, ...stats.map((s) => s.totalViews));
  const maxScore = 100;

  if (candidates.length === 0) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-forward" size={24} color={colors.text} />
          </Pressable>
          <ThemedText variant="section">مقارنة الحسابات</ThemedText>
          <View style={{ width: 24 }} />
        </View>
        <EmptyState
          icon="stats-chart-outline"
          title="لا توجد حسابات للمقارنة بعد"
          subtitle="ابدأ بدراسة منافس من تاب «المنافسين» أو ابحث عن إعلانات، ثم ارجع هنا للمقارنة جنبًا إلى جنب."
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-forward" size={24} color={colors.text} />
          </Pressable>
          <ThemedText variant="section">مقارنة الحسابات</ThemedText>
          <View style={{ width: 24 }} />
        </View>

        <ThemedText variant="subtle">اختر حتى 4 حسابات للمقارنة جنبًا إلى جنب.</ThemedText>

        <View style={styles.candWrap}>
          {candidates.map((c) => {
            const active = selected.includes(c.id);
            return (
              <Pressable
                key={c.id}
                onPress={() => toggle(c.id)}
                style={[styles.cand, active ? styles.candActive : null]}
              >
                <View style={styles.candRow}>
                  <View style={styles.candIcon}>
                    <Ionicons name="person" size={16} color="#fff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ThemedText variant="label" numberOfLines={1}>
                      {c.handle}
                    </ThemedText>
                    <ThemedText variant="subtle">{`${c.items.length} عنصر`}</ThemedText>
                  </View>
                  {active ? <Ionicons name="checkmark-circle" size={20} color={colors.teal} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        {stats.length > 0 ? (
          <>
            {/* الرسم البياني: متوسط Score */}
            <View style={styles.card}>
              <ThemedText variant="section">متوسط Score</ThemedText>
              <View style={styles.chart}>
                {stats.map((s) => (
                  <View key={s.handle} style={styles.chartCol}>
                    <ThemedText style={[styles.chartVal, { color: scoreColor(s.avgScore) }]} variant="label">
                      {s.avgScore}
                    </ThemedText>
                    <View style={styles.chartTrack}>
                      <View
                        style={[
                          styles.chartFill,
                          { height: `${(s.avgScore / maxScore) * 100}%`, backgroundColor: scoreColor(s.avgScore) },
                        ]}
                      />
                    </View>
                    <ThemedText style={styles.chartLabel} variant="subtle" numberOfLines={1}>
                      {s.handle}
                    </ThemedText>
                  </View>
                ))}
              </View>
            </View>

            {/* الرسم البياني: إجمالي المشاهدات */}
            <View style={styles.card}>
              <ThemedText variant="section">إجمالي المشاهدات</ThemedText>
              <View style={styles.chart}>
                {stats.map((s) => (
                  <View key={s.handle} style={styles.chartCol}>
                    <ThemedText style={styles.chartVal} variant="label">
                      {formatNumber(s.totalViews)}
                    </ThemedText>
                    <View style={styles.chartTrack}>
                      <View
                        style={[
                          styles.chartFill,
                          { height: `${(s.totalViews / maxViews) * 100}%`, backgroundColor: colors.royalBlue },
                        ]}
                      />
                    </View>
                    <ThemedText style={styles.chartLabel} variant="subtle" numberOfLines={1}>
                      {s.handle}
                    </ThemedText>
                  </View>
                ))}
              </View>
            </View>

            {/* جدول المقارنة */}
            <View style={styles.card}>
              <ThemedText variant="section">تفاصيل جانبًا إلى جانب</ThemedText>
              <View style={styles.tableHead}>
                <ThemedText style={styles.cellHead} variant="subtle">
                  الحساب
                </ThemedText>
                {stats.map((s) => (
                  <ThemedText key={s.handle} style={styles.cell} variant="label" numberOfLines={1}>
                    {s.handle}
                  </ThemedText>
                ))}
              </View>
              <Row label="عدد المنشورات" values={stats.map((s) => String(s.postCount))} />
              <Row
                label="متوسط Score"
                values={stats.map((s) => String(s.avgScore))}
                colors={stats.map((s) => scoreColor(s.avgScore))}
              />
              <Row
                label="معدل التفاعل"
                values={stats.map((s) => `${s.avgEngagementRate}%`)}
                colors={stats.map((s) => colors.teal)}
              />
              <Row
                label="إجمالي المشاهدات"
                values={stats.map((s) => formatNumber(s.totalViews))}
                colors={stats.map(() => colors.royalBlue)}
              />
            </View>

            {/* أفضل الهوكات لكل حساب */}
            {stats.map((s) => (
              <View key={`hooks-${s.handle}`} style={styles.card}>
                <View style={styles.hookHead}>
                  <ThemedText variant="section">أفضل الهوكات — {s.handle}</ThemedText>
                  <SourceBadge source={'meta' as SourceKey} />
                </View>
                {s.topHooks.map((h, i) => (
                  <View key={i} style={styles.hookRow}>
                    <View style={styles.hookNum}>
                      <ThemedText style={{ color: colors.primary, fontSize: 12 }} variant="label">
                        {i + 1}
                      </ThemedText>
                    </View>
                    <ThemedText variant="body" style={{ flex: 1 }}>
                      {h.text}
                    </ThemedText>
                    <ThemedText style={{ color: scoreColor(h.score) }} variant="label">
                      {h.score}
                    </ThemedText>
                  </View>
                ))}
              </View>
            ))}
          </>
        ) : (
          <EmptyState icon="checkbox-outline" title="اختر حسابين على الأقل" subtitle="اضغط على الحسابات أعلاه لبدء المقارنة." />
        )}

        <Button title="رجوع" variant="secondary" icon="arrow-back" onPress={() => router.back()} fullWidth />
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, values, colors: rowColors }: { label: string; values: string[]; colors?: string[] }) {
  return (
    <View style={styles.tableRow}>
      <ThemedText style={styles.cellHead} variant="subtle">
        {label}
      </ThemedText>
      {values.map((v, i) => (
        <ThemedText key={i} style={[styles.cell, rowColors?.[i] ? { color: rowColors[i] } : null]} variant="label">
          {v}
        </ThemedText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md },
  header: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  candWrap: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: spacing.sm },
  cand: {
    flexGrow: 1,
    width: '47.5%',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: spacing.md,
  },
  candActive: { borderColor: colors.teal, backgroundColor: colors.surfaceAlt },
  candRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm },
  candIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  chart: { flexDirection: 'row-reverse', alignItems: 'flex-end', gap: spacing.md, marginTop: spacing.sm },
  chartCol: { flex: 1, alignItems: 'center', gap: 6 },
  chartTrack: {
    width: 34,
    height: 130,
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  chartFill: { width: '100%', borderRadius: 10 },
  chartVal: { fontSize: 13 },
  chartLabel: { fontSize: 11, maxWidth: 80 },
  tableHead: {
    flexDirection: 'row-reverse',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.sm,
  },
  tableRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  cellHead: { width: 110, textAlign: 'right' },
  cell: { flex: 1, textAlign: 'center' },
  hookHead: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  hookRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  hookNum: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
