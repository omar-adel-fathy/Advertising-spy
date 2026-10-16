// Powered by OnSpace.AI
// صف عرض لمحرك الدقة: يظهر القيمة + المصدر + درجة الثقة،
// ويميّز بصريًا بين "غير متاح" و"صفر".
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { Fact, UNAVAILABLE } from '@/types';
import { CONFIDENCE_COLORS, CONFIDENCE_LABELS } from '@/services/accuracyService';
import { formatNumber } from '@/lib/format';
import { ThemedText } from '../ui/ThemedText';

interface Props {
  label: string;
  fact: Fact;
}

export function FactRow({ label, fact }: Props) {
  const unavailable = fact.value === UNAVAILABLE;
  const display = unavailable ? UNAVAILABLE : formatNumber(fact.value as number);
  const c = CONFIDENCE_COLORS[fact.confidence];

  return (
    <View style={styles.row}>
      <View style={styles.right}>
        <ThemedText variant="label">{label}</ThemedText>
        <View style={styles.sourceRow}>
          <Ionicons name="link-outline" size={11} color={colors.textSubtle} />
          <ThemedText style={styles.sourceTxt} numberOfLines={1}>
            {fact.sourceLabel}
          </ThemedText>
        </View>
      </View>
      <View style={styles.left}>
        <ThemedText
          style={[styles.value, unavailable ? styles.unavailable : null]}
          variant="section"
        >
          {display}
        </ThemedText>
        <View style={[styles.confPill, { backgroundColor: unavailable ? colors.surfaceAlt : `${c}22` }]}>
          <View style={[styles.dot, { backgroundColor: unavailable ? colors.borderStrong : c }]} />
          <ThemedText style={[styles.confTxt, { color: unavailable ? colors.textSubtle : c }]}>
            {unavailable ? 'لا توجد بيانات' : CONFIDENCE_LABELS[fact.confidence]}
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  right: { flex: 1, gap: 2 },
  sourceRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 4 },
  sourceTxt: { fontSize: fontSize.xs, color: colors.textSubtle, flexShrink: 1 },
  left: { alignItems: 'flex-start', gap: 4, marginLeft: spacing.sm },
  value: { fontFamily: 'IBMPlexSansArabic_700Bold' },
  unavailable: { color: colors.textSubtle, fontSize: 14 },
  confPill: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    height: 20,
    borderRadius: radius.pill,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  confTxt: { fontSize: 10, fontFamily: 'IBMPlexSansArabic_600SemiBold' },
});
