// Powered by OnSpace.AI
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '@/constants/theme';
import { ThemedText } from '../ui/ThemedText';

interface Props {
  title: string;
  subtitle?: string;
}

export function Header({ title, subtitle }: Props) {
  return (
    <View style={styles.wrap}>
      <ThemedText variant="title">{title}</ThemedText>
      {subtitle ? <ThemedText variant="subtle">{subtitle}</ThemedText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 2, marginBottom: spacing.xs },
});
