// Powered by OnSpace.AI
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontSize } from '@/constants/theme';
import { formatNumber } from '@/lib/format';
import { ThemedText } from '../ui/ThemedText';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  value: number;
  color?: string;
}

export function MetricPill({ icon, value, color = colors.textSubtle }: Props) {
  return (
    <View style={styles.wrap}>
      <Ionicons name={icon} size={13} color={color} />
      <ThemedText style={{ fontSize: fontSize.xs, color }}>{formatNumber(value)}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row-reverse', alignItems: 'center', gap: 3 },
});
