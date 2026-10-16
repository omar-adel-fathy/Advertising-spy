// Powered by OnSpace.AI
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '@/constants/theme';
import { Button, Header, Input, ThemedText } from '@/components';
import { useBrand } from '@/hooks/useBrand';
import { useAlert } from '@/template';
import { Brand } from '@/types';

const SWATCHES = [colors.primary, colors.teal, colors.royalBlue, colors.gold, colors.instagram, '#0F766E'];
const TONES = ['ودود ومباشر', 'احترافي وراقٍ', 'مرح وشبابي', 'ملهم وتحفيزي'];

export default function BrandScreen() {
  const { brand, saveBrand, isConfigured } = useBrand();
  const { showAlert } = useAlert();
  const [draft, setDraft] = useState<Brand>(brand);

  const update = (patch: Partial<Brand>) => setDraft((d) => ({ ...d, ...patch }));

  const onSave = () => {
    if (!draft.name.trim()) {
      showAlert('اسم البراند مطلوب', 'أدخل اسم البراند قبل الحفظ');
      return;
    }
    saveBrand(draft);
    showAlert('تم الحفظ', 'تم تحديث هوية البراند بنجاح');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <Header title="هوية البراند" subtitle="عرّف براندك لتوليد سكربتات بأسلوبك" />

          <View style={[styles.preview, { backgroundColor: draft.primaryColor }]}>
            <View style={[styles.previewDot, { backgroundColor: draft.accentColor }]} />
            <ThemedText style={{ color: '#fff' }} variant="section">
              {draft.name.trim() || 'اسم البراند'}
            </ThemedText>
            <ThemedText style={{ color: 'rgba(255,255,255,0.8)' }} variant="subtle" numberOfLines={2}>
              {draft.niche.trim() || 'مجال البراند'} · {draft.tone}
            </ThemedText>
          </View>

          <Input label="اسم البراند" value={draft.name} onChangeText={(t) => update({ name: t })} placeholder="مثال: Aura Perfumes" />
          <Input label="المجال / النيش" value={draft.niche} onChangeText={(t) => update({ niche: t })} placeholder="مثال: العطور والبرفانات" />
          <Input
            label="وصف البراند"
            value={draft.description}
            onChangeText={(t) => update({ description: t })}
            placeholder="نبذة عن منتجاتك وجمهورك المستهدف"
            multiline
          />

          <View style={{ gap: spacing.xs }}>
            <ThemedText variant="label">نبرة التواصل</ThemedText>
            <View style={styles.toneRow}>
              {TONES.map((t) => (
                <Pressable
                  key={t}
                  onPress={() => update({ tone: t })}
                  style={[styles.tone, draft.tone === t ? styles.toneActive : null]}
                >
                  <ThemedText style={{ color: draft.tone === t ? '#fff' : colors.text, fontSize: 13 }}>{t}</ThemedText>
                </Pressable>
              ))}
            </View>
          </View>

          <ColorPicker label="اللون الأساسي" value={draft.primaryColor} onChange={(c) => update({ primaryColor: c })} />
          <ColorPicker label="لون التمييز" value={draft.accentColor} onChange={(c) => update({ accentColor: c })} />

          <Button title="حفظ هوية البراند" variant="primary" icon="save" onPress={onSave} fullWidth />

          {isConfigured ? (
            <View style={styles.insights}>
              <ThemedText variant="section">رؤى تسويقية لبراندك</ThemedText>
              {[
                'راقب 3 منافسين رئيسيين أسبوعيًا وسجّل أفضل الهوكات.',
                'ابحث عن الثغرات: محتوى يطلبه الجمهور ولا يقدّمه منافسوك.',
                'أعد إنتاج المحتوى الفائز بأسلوب براندك بدل النسخ الحرفي.',
              ].map((s, i) => (
                <View key={i} style={styles.insightRow}>
                  <Ionicons name="bulb-outline" size={16} color={colors.gold} />
                  <ThemedText variant="body" style={{ flex: 1 }}>
                    {s}
                  </ThemedText>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ColorPicker({ label, value, onChange }: { label: string; value: string; onChange: (c: string) => void }) {
  return (
    <View style={{ gap: spacing.xs }}>
      <ThemedText variant="label">{`${label} (${value})`}</ThemedText>
      <View style={styles.swatchRow}>
        {SWATCHES.map((c) => (
          <Pressable
            key={c}
            onPress={() => onChange(c)}
            style={[styles.swatch, { backgroundColor: c }, value === c ? styles.swatchActive : null]}
          >
            {value === c ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md },
  preview: { borderRadius: radius.lg, padding: spacing.lg, gap: 4 },
  previewDot: { width: 28, height: 28, borderRadius: 8, marginBottom: spacing.xs },
  toneRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: spacing.sm },
  tone: {
    paddingHorizontal: spacing.md,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toneActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  swatchRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: spacing.sm },
  swatch: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  swatchActive: { borderWidth: 3, borderColor: '#fff', ...{ shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 4, elevation: 3 } },
  insights: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  insightRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: spacing.sm },
});
