// Powered by OnSpace.AI
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Chip } from '../ui/Chip';

interface Option<T extends string> {
  key: T;
  label: string;
}

interface Props<T extends string> {
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
}

export function FilterBar<T extends string>({ options, value, onChange }: Props<T>) {
  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {options.map((o) => (
          <Chip key={o.key} label={o.label} active={value === o.key} onPress={() => onChange(o.key)} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { minHeight: 40 },
  content: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingVertical: 2 },
});
