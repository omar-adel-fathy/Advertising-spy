// Powered by OnSpace.AI
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { colors, radius, spacing } from '@/constants/theme';
import { Button, EmptyState, ThemedText } from '@/components';
import { useMediaItem } from '@/hooks/useMediaItem';
import { useBrand } from '@/hooks/useBrand';
import { remixForBrand } from '@/services/remixService';
import { useAlert } from '@/template';

export default function RemixScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const item = useMediaItem(id);
  const { brand, isConfigured } = useBrand();
  const { showAlert } = useAlert();

  const remix = useMemo(() => (item ? remixForBrand(item, brand) : null), [item, brand]);

  if (!item) {
    return (
      <View style={styles.center}>
        <EmptyState icon="alert-circle-outline" title="العنصر غير متاح" subtitle="ارجع وأعد التحليل." />
      </View>
    );
  }

  if (!isConfigured) {
    return (
      <View style={styles.center}>
        <EmptyState
          icon="color-palette-outline"
          title="أعدّ هوية براندك أولًا"
          subtitle="نحتاج اسم البراند والمجال لتوليد سكربت مخصص بأسلوبك."
        />
        <View style={{ padding: spacing.md }}>
          <Button title="الذهاب لإعداد البراند" variant="primary" icon="arrow-back" onPress={() => router.replace('/brand')} fullWidth />
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={[styles.brandCard, { backgroundColor: brand.primaryColor }]}>
        <View style={[styles.dot, { backgroundColor: brand.accentColor }]} />
        <ThemedText style={{ color: '#fff' }} variant="section">
          {brand.name}
        </ThemedText>
        <ThemedText style={{ color: 'rgba(255,255,255,0.8)' }} variant="subtle">
          نسخة مخصصة مستوحاة من محتوى فائز · {brand.tone}
        </ThemedText>
      </View>

      <Card title="الهوك الجديد" icon="flash">
        <ThemedText variant="body" style={{ fontFamily: 'IBMPlexSansArabic_600SemiBold' }}>
          {remix!.hook}
        </ThemedText>
      </Card>

      <Card title="السكربت الكامل" icon="document-text">
        {remix!.script.map((line, i) => (
          <View key={i} style={styles.line}>
            <View style={styles.num}>
              <ThemedText style={{ color: colors.primary, fontSize: 12 }} variant="label">
                {i + 1}
              </ThemedText>
            </View>
            <ThemedText variant="body" style={{ flex: 1 }}>
              {line}
            </ThemedText>
          </View>
        ))}
      </Card>

      <Card title="الدعوة لاتخاذ إجراء (CTA)" icon="megaphone">
        <View style={styles.ctaBox}>
          <ThemedText style={{ color: colors.primary }} variant="label">
            {remix!.cta}
          </ThemedText>
        </View>
      </Card>

      <Card title="نصائح للتنفيذ" icon="bulb">
        {remix!.tips.map((t, i) => (
          <View key={i} style={styles.bullet}>
            <Ionicons name="checkmark-circle" size={16} color={colors.teal} />
            <ThemedText variant="body" style={{ flex: 1 }}>
              {t}
            </ThemedText>
          </View>
        ))}
      </Card>

      <Button
        title="تم — إغلاق"
        variant="analysis"
        icon="checkmark-done"
        onPress={() => {
          showAlert('جاهز للنشر', 'انسخ السكربت وابدأ التنفيذ لبراندك');
          router.back();
        }}
        fullWidth
      />
    </ScrollView>
  );
}

function Card({ title, icon, children }: { title: string; icon: keyof typeof Ionicons.glyphMap; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Ionicons name={icon} size={18} color={colors.teal} />
        <ThemedText variant="section">{title}</ThemedText>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md },
  center: { flex: 1, backgroundColor: colors.background, justifyContent: 'center' },
  brandCard: { borderRadius: radius.lg, padding: spacing.lg, gap: 4 },
  dot: { width: 26, height: 26, borderRadius: 8, marginBottom: spacing.xs },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  cardHead: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  line: { flexDirection: 'row-reverse', gap: spacing.sm, alignItems: 'flex-start' },
  num: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },
  ctaBox: { backgroundColor: colors.goldSoft, borderRadius: radius.md, padding: spacing.md },
  bullet: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: spacing.sm },
});
