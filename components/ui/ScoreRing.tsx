// Powered by OnSpace.AI
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts } from '@/constants/theme';
import { scoreColor } from '@/lib/format';
import { ThemedText } from './ThemedText';

interface Props {
  score: number;
  size?: number;
}

export function ScoreRing({ score, size = 120 }: Props) {
  const color = scoreColor(score);
  return (
    <View
      style={[
        styles.ring,
        { width: size, height: size, borderRadius: size / 2, borderColor: color, borderWidth: size * 0.08 },
      ]}
    >
      <ThemedText style={{ fontFamily: fonts.bold, fontSize: size * 0.32, color }}>{score}</ThemedText>
      <ThemedText style={{ fontFamily: fonts.medium, fontSize: size * 0.11, color }}>/ 100</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
});
