// Powered by OnSpace.AI
// شاشة تحليل النصوص والسكربتات بالذكاء الاصطناعي:
// - عند توفر GEMINI_API_KEY: تحليل حقيقي عبر Gemini مع ملاحظة شفافية واضحة.
// - عند غيابه: تحليل محلي هيورستك مُعلن (لا يُقدَّم كتحليل AI).
// يلتزم محرك الدقة: حكم AI = مصدر ai_analysis وثقة منخفضة (تقدير يحتاج تحقق بشري).

import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '@/constants/theme';
import { Button, EmptyState, Header, Input, ThemedText } from '@/components';
import { ScoreRing } from '@/components/ui/ScoreRing';
import { useAlert } from '@/template';
import { ScriptAnalysis } from '@/types';
import { scoreColor } from '@/lib/format';
import { analyzeScript } from '@/services/scriptAnalysisService';
import { aiStatus } from '@/services/aiService';
import { copyScriptAnalysisText } from '@/services/exportService';

export default function ScriptScreen() {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScriptAnalysis | null>(null);
  const { showAlert } = useAlert();

  const status = aiStatus();

  const run = async () => {
    if (!text.trim() || loading) return;
    setLoading(true);
    setResult(null);
    try {
      const r = await analyzeScript(text);
      setResult(r);
    } catch {
      showAlert('تعذّر التحليل', 'حدث خطأ أثناء تحليل النص. حاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  };

  const isAI = result?.judgedBy === 'gemini_ai';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Header title="تحليل النصوص والسكربتات" subtitle="الصق سكربت فيديو أو إعلان واحصل على تحليل فوري" />

        {!status.geminiConfigured ? (
          <View style={styles.warnCard}>
            <Ionicons name="key-outline" size={16} color={colors.gold} />
            <ThemedText variant="subtle" style={{ flex: 1 }}>
              تحليل Gemini غير مفعل — أضف المفتاح EXPO_PUBLIC_GEMINI_API_KEY من إعدادات المفاتيح. الآن سيعمل تحليل محلي مبسّط بدلًا منه.
            </ThemedText>
          </View>
        ) : null}

        <Input
          label="النص أو السكربت"
          value={text}
          onChangeText={setText}
          placeholder="الصق السكربت كاملًا هنا... (هوك + متن + دعوة للإجراء)"
          multiline
        />
        <Button
          title={loading ? 'جارِ التحليل...' : 'حلّل السكربت'}
          variant="analysis"
          icon="sparkles"
          onPress={run}
          loading={loading}
          disabled={!text.trim()}
          fullWidth
        />

        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.teal} size="large" />
            <ThemedText variant="subtle" center>
              {status.geminiConfigured ? 'Gemini يحلّل السكربت...' : 'التحليل المحلي جارٍ...'}
            </ThemedText>
          </View>
        ) : null}

        {result && !loading ? (
          <>
            <View style={styles.scoreCard}>
              <ScoreRing score={result.score} />
              <View style={{ flex: 1, gap: 4 }}>
                <ThemedText variant="label" style={{ color: scoreColor(result.score) }}>
                  {result.grade}
                </ThemedText>
                <ThemedText variant="subtle">{result.recommendation}</ThemedText>
              </View>
            </View>

            <View style={styles.sourceNote}>
              <Ionicons name={isAI ? 'sparkles' : 'hardware-chip-outline'} size={15} color={isAI ? colors.royalBlue : colors.textSubtle} />
              <ThemedText variant="subtle" style={{ flex: 1 }}>
                {result.sourceNote}
              </ThemedText>
            </View>

            <SectionCard title="نوع المحتوى والهوك">
              <ThemedText variant="body">النوع: {result.contentType}</ThemedText>
              <ThemedText variant="body">نوع الهوك: {result.hookType}</ThemedText>
              {result.hookText ? (
                <ThemedText variant="body" style={styles.hookText}>
                  “{result.hookText}”
                </ThemedText>
              ) : null}
              {result.hookOpener ? <ThemedText variant="subtle">كيف بدأ: {result.hookOpener}</ThemedText> : null}
            </SectionCard>

            <SectionCard title="البنية المستخرجة">
              {result.structure.map((s) => (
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

            {result.signals.length ? (
              <SectionCard title="إشارات محتملة (ليست أسبابًا مؤكدة)">
                {result.signals.map((s, i) => (
                  <Bullet key={i} icon="pulse" color={colors.royalBlue} text={s} />
                ))}
              </SectionCard>
            ) : null}

            {result.pros.length ? (
              <SectionCard title="نقاط القوة">
                {result.pros.map((p, i) => (
                  <Bullet key={i} icon="checkmark-circle" color={colors.teal} text={p} />
                ))}
              </SectionCard>
            ) : null}

            {result.cons.length ? (
              <SectionCard title="نقاط الضعف">
                {result.cons.map((c, i) => (
                  <Bullet key={i} icon="alert-circle" color={colors.danger} text={c} />
                ))}
              </SectionCard>
            ) : null}

            {result.objections.length ? (
              <SectionCard title="اعتراضات لا يعالجها النص">
                {result.objections.map((o, i) => (
                  <Bullet key={i} icon="help-circle" color={colors.gold} text={o} />
                ))}
              </SectionCard>
            ) : null}

            {result.whatToLearn.length ? (
              <SectionCard title="ما يمكن تعلمه وتطبيقه">
                {result.whatToLearn.map((w, i) => (
                  <Bullet key={i} icon="bulb" color={colors.gold} text={w} />
                ))}
              </SectionCard>
            ) : null}

            {result.howToCompete.length ? (
              <View style={styles.competeCard}>
                <View style={styles.competeHead}>
                  <Ionicons name="trophy" size={18} color={colors.gold} />
                  <ThemedText variant="section" style={{ color: '#fff' }}>
                    كيف تتقدم على هذا المحتوى
                  </ThemedText>
                </View>
                {result.howToCompete.map((h, i) => (
                  <View key={i} style={styles.competeRow}>
                    <Ionicons name="arrow-forward-circle" size={17} color={colors.teal} />
                    <ThemedText variant="body" style={{ flex: 1, color: colors.textOnNavy }}>
                      {h}
                    </ThemedText>
                  </View>
                ))}
              </View>
            ) : null}

            <Button
              title="نسخ التحليل كنص"
              variant="secondary"
              icon="copy-outline"
              onPress={async () => {
                await copyScriptAnalysisText(text, result);
                showAlert('تم النسخ', 'تم نسخ تحليل السكربت كنص قابل للصق');
              }}
              fullWidth
            />
          </>
        ) : null}

        {!result && !loading ? (
          <EmptyState
            icon="document-text-outline"
            title="ابدأ بتحليل سكربت"
            subtitle="الصق نص فيديو ناجح أو سكربت برواندك، وسيُحلّل النوع والهوك والبنية ونقاط القوة والضعف."
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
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
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md },
  warnCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.goldSoft,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  loading: { paddingVertical: spacing.xl, gap: spacing.md, alignItems: 'center' },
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
  sourceNote: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  hookText: { fontFamily: 'IBMPlexSansArabic_600SemiBold', marginTop: spacing.xs },
  structRow: { flexDirection: 'row-reverse', gap: spacing.sm, marginBottom: spacing.sm, alignItems: 'flex-start' },
  structNum: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  bullet: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.sm },
  competeCard: { backgroundColor: colors.primary, borderRadius: radius.lg, padding: spacing.md },
  competeHead: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  competeRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.sm },
});
