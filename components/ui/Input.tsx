// Powered by OnSpace.AI
import React from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { colors, fonts, fontSize, radius, spacing } from '@/constants/theme';
import { ThemedText } from './ThemedText';

interface Props {
  label?: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  multiline?: boolean;
  autoCapitalize?: 'none' | 'sentences';
  keyboardType?: 'default' | 'url' | 'email-address';
}

export function Input({ label, value, onChangeText, placeholder, multiline, autoCapitalize, keyboardType }: Props) {
  return (
    <View style={{ gap: spacing.xs }}>
      {label ? <ThemedText variant="label">{label}</ThemedText> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSubtle}
        multiline={multiline}
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        accessibilityLabel={label}
        style={[styles.input, multiline ? styles.multiline : null]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 52,
    fontFamily: fonts.regular,
    fontSize: fontSize.md,
    color: colors.text,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  multiline: { height: 110, paddingTop: spacing.md, textAlignVertical: 'top' },
});
