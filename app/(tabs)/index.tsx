// Powered by OnSpace.AI
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '@/constants/theme';
import { Button, ThemedText } from '@/components';
import { useSaved } from '@/hooks/useSaved';
import { useBrand } from '@/hooks/useBrand';
import { useAuth } from '@/contexts/AuthContext';
import { useAlert } from '@/template';

const ACTIONS: { title: string; desc: string; icon: keyof typeof Ionicons.glyphMap; route: string; color: string }[] = [
  { title: 'تحليل المنافسين', desc: 'حسابات المنافسين على تيك توك · إنستغرام · يوتيوب', icon: 'search', route: '/spy', color: colors.teal },
  { title: 'دراسة الإعلانات', desc: 'أقوى إعلانات Meta الفائزة على فيسبوك وإنستغرام', icon: 'megaphone', route: '/ads', color: colors.royalBlue },
  { title: 'تحليل سكربتات', desc: 'حلّل نصوص وسكربتات المحتوى بالذكاء الاصطناعي', icon: 'document-text', route: '/script', color: colors.gold },
  { title: 'مقارنة الحسابات', desc: 'قارن حسابين أو أكثر جنبًا إلى جنب', icon: 'stats-chart', route: '/compare', color: colors.teal },
  { title: 'البراند', desc: 'إعداداتك وتوليد السكربتات بصوتك', icon: 'color-palette', route: '/brand', color: colors.primary },
];

const STEPS = [
  'اختر المنصة وحلّل حساب المنافس',
  'اكتشف الفيديوهات والإعلانات الفائزة',
  'حلّل الهوك والبنية واحصل على السكور',
  'حوّل المحتوى الناجح لهوية براندك',
];

export default function DashboardScreen() {
  const router = useRouter();
  const { saved } = useSaved();
  const { isConfigured, brand } = useBrand();
  const { session, trialRemainingMs, logout } = useAuth();
  const { showAlert } = useAlert();

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Image source={require('@/assets/images/hero-dashboard.png')} style={StyleSheet.absoluteFill} contentFit="cover" />
          <LinearGradient colors={['rgba(16,28,54,0.55)', 'rgba(16,28,54,0.92)']} style={StyleSheet.absoluteFill} />
          <View style={styles.heroInner}>
            <View style={styles.logoRow}>
              <View style={styles.logoMark}>
                <Ionicons name="radio" size={18} color={colors.primary} />
              </View>
              <ThemedText style={{ color: '#fff', fontSize: 22 }} variant="title">
                AdSpyer
              </ThemedText>
            </View>
            <ThemedText style={{ color: colors.gold }} variant="label">
              Turn Market Insights Into Impact
            </ThemedText>
            <ThemedText style={{ color: colors.textOnNavy }} variant="body">
              حلّل منافسينك على السوشيال ميديا والإعلانات، واستخرج أفضل الاستراتيجيات لبراندك.
            </ThemedText>
          </View>
        </View>

        <View style={styles.statsRow}>
          <StatCard value={String(saved.length)} label="عنصر محفوظ" icon="bookmark" color={colors.gold} />
          <StatCard value={isConfigured ? '✓' : '—'} label={isConfigured ? brand.name : 'إعداد البراند'} icon="color-palette" color={colors.teal} />
        </View>

        {trialRemainingMs !== null ? (
          <View style={styles.trialCard}>
            <Ionicons name="time-outline" size={18} color={colors.gold} />
            <ThemedText variant="subtle" style={{ flex: 1 }}>
              {`تجربتك المجانية شغّالة — باقي ${Math.floor(trialRemainingMs / 3600000)} ساعة و${Math.floor((trialRemainingMs % 3600000) / 60000)} دقيقة`}
            </ThemedText>
          </View>
        ) : null}

        {session ? (
          <Button
            title={`تسجيل الخروج (${session.email})`}
            variant="ghost"
            icon="log-out-outline"
            onPress={async () => {
              await logout();
              showAlert('تم الخروج', 'يمكنك تسجيل الدخول مرة أخرى في أي وقت');
              router.replace('/login');
            }}
            fullWidth
          />
        ) : (
          <Button title="تسجيل الدخول" variant="primary" icon="log-in-outline" onPress={() => router.push('/login')} fullWidth />
        )}

        <ThemedText variant="section">ابدأ التحليل</ThemedText>
        <View style={styles.grid}>
          {ACTIONS.map((a) => (
            <Pressable
              key={a.route}
              onPress={() => router.push(a.route as any)}
              style={({ pressed }) => [styles.actionCard, pressed ? { opacity: 0.9 } : null]}
            >
              <View style={[styles.actionIcon, { backgroundColor: a.color }]}>
                <Ionicons name={a.icon} size={22} color="#fff" />
              </View>
              <ThemedText variant="label">{a.title}</ThemedText>
              <ThemedText variant="subtle" numberOfLines={1}>
                {a.desc}
              </ThemedText>
            </Pressable>
          ))}
        </View>

        <View style={styles.stepsCard}>
          <ThemedText variant="section">كيف تعمل المنصة</ThemedText>
          {STEPS.map((s, i) => (
            <View key={i} style={styles.stepRow}>
              <View style={styles.stepNum}>
                <ThemedText style={{ color: colors.primary, fontSize: 13 }} variant="label">
                  {i + 1}
                </ThemedText>
              </View>
              <ThemedText variant="body" style={{ flex: 1 }}>
                {s}
              </ThemedText>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function StatCard({ value, label, icon, color }: { value: string; label: string; icon: keyof typeof Ionicons.glyphMap; color: string }) {
  return (
    <View style={styles.statCard}>
      <View style={[styles.statIcon, { backgroundColor: color }]}>
        <Ionicons name={icon} size={16} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <ThemedText style={{ fontSize: 18 }} variant="title">
          {value}
        </ThemedText>
        <ThemedText variant="subtle" numberOfLines={1}>
          {label}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md },
  hero: { borderRadius: radius.xl, overflow: 'hidden', minHeight: 200 },
  heroInner: { padding: spacing.lg, gap: spacing.xs, justifyContent: 'flex-end', flex: 1 },
  logoRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  logoMark: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' },
  statsRow: { flexDirection: 'row-reverse', gap: spacing.sm },
  statCard: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  statIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: spacing.sm },
  actionCard: {
    width: '47.8%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 4,
  },
  actionIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  stepsCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  trialCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.goldSoft,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  stepRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm },
  stepNum: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },
});
