// Powered by OnSpace.AI
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { colors, radius, spacing } from '@/constants/theme';
import { Button, EmptyState, FactRow, MetricPill, ScoreRing, SourceBadge, ThemedText } from '@/components';
import { useMediaItem } from '@/hooks/useMediaItem';
import { useSaved } from '@/hooks/useSaved';
import { useHooksContext } from '@/contexts/HooksContext';
import { useAlert } from '@/template';
import { analyzeMedia } from '@/services/analysisService';
import { exportAnalysisText } from '@/services/exportService';
import { exportAnalysisPdf } from '@/services/pdfService';
import { formatDate, scoreColor, timeAgo } from '@/lib/format';

export default function AnalysisScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const item = useMediaItem(id);
  const { isSaved, toggleSave } = useSaved();
  const { isSavedHook, toggleHook } = useHooksContext();
  const { showAlert } = useAlert();
  const [exporting, setExporting] = React.useState(false);

  const analysis = useMemo(() => (item ? analyzeMedia(item) : null), [item]);

  if (!item || !analysis) {
    return (
      <View style={styles.notFound}>
        <EmptyState icon="alert-circle-outline" title="العنصر غير متاح" subtitle="ارجع وأعد التحليل لعرض هذا المحتوى." />
      </View>
    );
  }

  const saved = isSaved(item.id);
  const isAd = item.source === 'meta';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.headerCard}>
        <Image source={{ uri: item.thumbnail }} style={styles.thumb} contentFit="cover" transition={200} />
        <View style={styles.headerInfo}>
          <View style={styles.rowBetween}>
            <SourceBadge source={item.source} showLabel />
            {isAd ? (
              <View style={[styles.statusPill, { backgroundColor: item.adActive ? colors.goldSoft : colors.surfaceAlt }]}>
                <ThemedText style={{ color: item.adActive ? colors.primary : colors.textSubtle, fontSize: 12 }} variant="label">
                  {item.adActive ? 'نشط الآن' : 'متوقف'}
                </ThemedText>
              </View>
            ) : (
              <ThemedText variant="subtle">{timeAgo(item.publishedAt)}</ThemedText>
            )}
          </View>
          <ThemedText variant="section" numberOfLines={3}>
            {item.title}
          </ThemedText>
          <ThemedText variant="subtle">{item.author}</ThemedText>
        </View>
      </View>

      <View style={styles.scoreCard}>
        <ScoreRing score={analysis.score} />
        <View style={{ flex: 1, gap: 4 }}>
          <ThemedText variant="label" style={{ color: scoreColor(analysis.score) }}>
            {analysis.grade}
          </ThemedText>
          <ThemedText variant="subtle">{analysis.recommendation}</ThemedText>
        </View>
      </View>

      <SectionCard title="نوع المحتوى">
        <View style={styles.typeRow}>
          <View style={styles.typeBadge}>
            <Ionicons name="pricetag" size={14} color={colors.primary} />
            <ThemedText style={{ color: colors.primary, fontSize: 13 }} variant="label">
              {analysis.contentType}
            </ThemedText>
          </View>
        </View>
        <ThemedText variant="subtle">{analysis.contentTypeNote}</ThemedText>
      </SectionCard>

      {isAd ? (
        <SectionCard title="معلومات الإعلان">
          <InfoRow
            icon="ellipse"
            color={item.adActive ? colors.teal : colors.textSubtle}
            label="الحالة"
            value={item.adActive ? 'نشط الآن' : 'متوقف'}
          />
          <InfoRow icon="rocket-outline" color={colors.royalBlue} label="تاريخ الإطلاق" value={formatDate(item.publishedAt)} />
          <InfoRow
            icon="time-outline"
            color={colors.gold}
            label="مدة التشغيل"
            value={item.adActive ? `يعمل منذ ${item.adRunningDays} يوم` : `اشتغل ${item.adRunningDays} يوم ثم توقف`}
          />
          {item.adPlacements?.length ? (
            <View style={styles.placementWrap}>
              <ThemedText variant="subtle">أماكن الظهور:</ThemedText>
              <View style={styles.placementRow}>
                {item.adPlacements.map((p) => (
                  <View key={p} style={styles.placement}>
                    <ThemedText style={{ fontSize: 12, color: colors.text }}>{p}</ThemedText>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </SectionCard>
      ) : null}

      <SectionCard title="المؤشرات (بمصدر ودرجة ثقة)">
        <View style={styles.metricsGrid}>
          <MetricBox icon="eye" label="مشاهدات" value={item.metrics.views} />
          <MetricBox icon="heart" label="إعجابات" value={item.metrics.likes} />
          <MetricBox icon="chatbubble" label="تعليقات" value={item.metrics.comments} />
          <MetricBox icon="arrow-redo" label="مشاركات" value={item.metrics.shares} />
          <MetricBox icon="bookmark" label="حفظ" value={item.metrics.saves} />
        </View>
        <View style={styles.accuracyNote}>
          <Ionicons name="shield-checkmark-outline" size={14} color={colors.teal} />
          <ThemedText variant="subtle" style={{ flex: 1 }}>
            محرك الدقة: كل رقم بمصدره ودرجة ثقته — «غير متاح» تعني لا توجد بيانات، وليست صفر.
          </ThemedText>
        </View>
        <FactRow label="مشاهدات" fact={analysis.facts.views} />
        <FactRow label="إعجابات" fact={analysis.facts.likes} />
        <FactRow label="تعليقات" fact={analysis.facts.comments} />
        <FactRow label="مشاركات" fact={analysis.facts.shares} />
        <FactRow label="حفظ" fact={analysis.facts.saves} />
        <FactRow label="معدل التفاعل" fact={analysis.facts.engagementRate} />
      </SectionCard>

      <SectionCard title="الهوك (Hook)">
        <View style={styles.hookRow}>
          <View style={styles.hookTag}>
            <ThemedText style={{ color: colors.primary, fontSize: 12 }} variant="label">
              {analysis.hookType}
            </ThemedText>
          </View>
          <Pressable
            onPress={() =>
              toggleHook({
                id: `hook_${item.id}`,
                text: analysis.hookText,
                hookType: analysis.hookType,
                source: item.source,
                author: item.author,
                savedAt: new Date().toISOString(),
              })
            }
            style={styles.saveHookBtn}
          >
            <Ionicons
              name={isSavedHook(`hook_${item.id}`) ? 'flash' : 'flash-outline'}
              size={15}
              color={isSavedHook(`hook_${item.id}`) ? colors.gold : colors.royalBlue}
            />
            <ThemedText style={{ color: colors.royalBlue, fontSize: 12 }} variant="label">
              {isSavedHook(`hook_${item.id}`) ? 'محفوظ في المكتبة' : 'حفظ الهوك'}
            </ThemedText>
          </Pressable>
        </View>
        <ThemedText variant="body" style={{ fontFamily: 'IBMPlexSansArabic_600SemiBold' }}>
          “{analysis.hookText}”
        </ThemedText>
        <View style={styles.openerRow}>
          <Ionicons name="flag-outline" size={15} color={colors.royalBlue} />
          <ThemedText variant="subtle" style={{ flex: 1 }}>
            {`كيف بدأ ليشد المشاهد: ${analysis.hookOpener}`}
          </ThemedText>
        </View>
      </SectionCard>

      <SectionCard title="تفصيل السكور">
        {analysis.breakdown.map((b) => (
          <View key={b.label} style={{ gap: 4, marginBottom: spacing.sm }}>
            <View style={styles.rowBetween}>
              <ThemedText variant="subtle">{b.label}</ThemedText>
              <ThemedText variant="label" style={{ color: scoreColor(b.value) }}>
                {b.value}
              </ThemedText>
            </View>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${b.value}%`, backgroundColor: scoreColor(b.value) }]} />
            </View>
          </View>
        ))}
      </SectionCard>

      <SectionCard title="إشارات قد تفسر الأداء">
        <View style={styles.noteBox}>
          <Ionicons name="information-circle-outline" size={15} color={colors.textSubtle} />
          <ThemedText variant="subtle" style={{ flex: 1 }}>
            ملاحظات محتملة مبنية على المؤشرات، وليست أسباب نجاح مؤكدة.
          </ThemedText>
        </View>
        {analysis.signals.map((s, i) => (
          <Bullet key={i} icon="pulse" color={colors.royalBlue} text={s} />
        ))}
      </SectionCard>

      <SectionCard title="البنية المستخدمة">
        {analysis.structure.map((s) => (
          <View key={s.step} style={styles.structRow}>
            <View style={styles.structNum}>
              <ThemedText style={{ color: '#fff', fontSize: 13 }} variant="label">
                {s.step}
              </ThemedText>
            </View>
            <View style={{ flex: 1 }}>
              <ThemedText variant="label">{s.label}</ThemedText>
              <ThemedText variant="subtle">{s.detail}</ThemedText>
            </View>
          </View>
        ))}
      </SectionCard>

      <SectionCard title="نقاط القوة">
        {analysis.pros.map((p, i) => (
          <Bullet key={i} icon="checkmark-circle" color={colors.teal} text={p} />
        ))}
      </SectionCard>

      <SectionCard title="نقاط الضعف">
        {analysis.cons.map((c, i) => (
          <Bullet key={i} icon="alert-circle" color={colors.danger} text={c} />
        ))}
      </SectionCard>

      <SectionCard title="اعتراضات لا يعالجها">
        {analysis.objections.map((o, i) => (
          <Bullet key={i} icon="help-circle" color={colors.gold} text={o} />
        ))}
      </SectionCard>

      <SectionCard title="ما يمكن تعلمه">
        {analysis.whatToLearn.map((w, i) => (
          <Bullet key={i} icon="bulb" color={colors.gold} text={w} />
        ))}
      </SectionCard>

      <View style={styles.competeCard}>
        <View style={styles.competeHead}>
          <Ionicons name="trophy" size={18} color={colors.gold} />
          <ThemedText variant="section" style={{ color: '#fff' }}>
            كيف تنافسه وتكسب وتوصل لجمهور أكبر
          </ThemedText>
        </View>
        {analysis.howToCompete.map((h, i) => (
          <View key={i} style={styles.competeRow}>
            <Ionicons name="arrow-forward-circle" size={17} color={colors.teal} />
            <ThemedText variant="body" style={{ flex: 1, color: colors.textOnNavy }}>
              {h}
            </ThemedText>
          </View>
        ))}
      </View>

      <View style={styles.actions}>
        <Button title="حوّل لبراندك" variant="analysis" icon="sparkles" onPress={() => router.push(`/remix/${item.id}`)} fullWidth />
        <Button
          title={exporting ? 'جارِ إنشاء الـ PDF...' : 'تصدير PDF بتوقيع AdSpyer'}
          variant="primary"
          icon="document-text"
          loading={exporting}
          onPress={async () => {
            if (!item || !analysis) return;
            setExporting(true);
            try {
              await exportAnalysisPdf(item, analysis);
              showAlert('تم التصدير', 'تم إنشاء ملف PDF — اختر مكان المشاركة من القائمة');
            } catch {
              showAlert('تعذّر التصدير', 'حدث خطأ أثناء إنشاء ملف PDF، حاول مرة أخرى');
            } finally {
              setExporting(false);
            }
          }}
          fullWidth
        />
        <Button
          title="نسخ الملخص كنص"
          variant="secondary"
          icon="copy-outline"
          onPress={async () => {
            if (!item || !analysis) return;
            await exportAnalysisText(item, analysis);
            showAlert('تم النسخ', 'تم نسخ نقاط القوة والضعف وخطة المنافسة كنص قابل للصق');
          }}
          fullWidth
        />
        <Button
          title={saved ? 'إزالة من المحفوظات' : 'حفظ في المكتبة'}
          variant="secondary"
          icon={saved ? 'bookmark' : 'bookmark-outline'}
          onPress={() => toggleSave(item)}
          fullWidth
        />
      </View>
    </ScrollView>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <ThemedText variant="section" style={{ marginBottom: spacing.sm }}>
        {title}
      </ThemedText>
      {children}
    </View>
  );
}

function InfoRow({
  icon,
  color,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoLabel}>
        <Ionicons name={icon} size={15} color={color} />
        <ThemedText variant="subtle">{label}</ThemedText>
      </View>
      <ThemedText variant="label">{value}</ThemedText>
    </View>
  );
}

function MetricBox({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: number }) {
  return (
    <View style={styles.metricBox}>
      <MetricPill icon={icon} value={value} color={colors.primary} />
      <ThemedText variant="subtle">{label}</ThemedText>
    </View>
  );
}

function Bullet({ icon, color, text }: { icon: keyof typeof Ionicons.glyphMap; color: string; text: string }) {
  return (
    <View style={styles.bullet}>
      <Ionicons name={icon} size={17} color={color} />
      <ThemedText variant="body" style={{ flex: 1 }}>
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md },
  notFound: { flex: 1, backgroundColor: colors.background, justifyContent: 'center' },
  headerCard: {
    flexDirection: 'row-reverse',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  thumb: { width: 90, height: 120, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  headerInfo: { flex: 1, gap: 6, justifyContent: 'center' },
  rowBetween: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  statusPill: { paddingHorizontal: spacing.sm, height: 24, borderRadius: radius.sm, justifyContent: 'center' },
  scoreCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md },
  typeRow: { flexDirection: 'row-reverse', marginBottom: spacing.xs },
  typeBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing.sm,
    height: 30,
    borderRadius: radius.sm,
  },
  infoRow: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  infoLabel: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6 },
  placementWrap: { gap: spacing.xs, marginTop: spacing.xs },
  placementRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: spacing.xs },
  placement: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metricsGrid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: spacing.sm },
  metricBox: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: spacing.sm,
    alignItems: 'center',
    gap: 2,
  },
  hookRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  hookTag: { backgroundColor: colors.goldSoft, paddingHorizontal: spacing.sm, height: 26, borderRadius: radius.sm, justifyContent: 'center' },
  saveHookBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    height: 26,
    backgroundColor: colors.surface,
  },
  openerRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.sm },
  noteBox: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  structRow: { flexDirection: 'row-reverse', gap: spacing.sm, marginBottom: spacing.md, alignItems: 'flex-start' },
  structNum: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  bullet: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.sm },
  accuracyNote: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginVertical: spacing.sm,
  },
  competeCard: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  competeHead: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  competeRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.sm },
  actions: { gap: spacing.sm },
});
