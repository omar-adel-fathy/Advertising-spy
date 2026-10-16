// Powered by OnSpace.AI
import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { trialRemainingMs } = useAuth();
  const hours = trialRemainingMs !== null ? Math.floor(trialRemainingMs / 3600000) : 0;
  const mins = trialRemainingMs !== null ? Math.floor((trialRemainingMs % 3600000) / 60000) : 0;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.teal,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
        tabBarStyle: {
          height: Platform.select({ ios: insets.bottom + 60, android: insets.bottom + 60, default: 70 }),
          paddingTop: 8,
          paddingBottom: Platform.select({ ios: insets.bottom + 8, android: insets.bottom + 8, default: 8 }),
          paddingHorizontal: 8,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title:
            trialRemainingMs !== null
              ? `الرئيسية · تجربة ${hours}س ${mins}د`
              : 'الرئيسية',
          tabBarIcon: ({ color, size }) => <Ionicons name="grid" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="spy"
        options={{ title: 'المنافسين', tabBarIcon: ({ color, size }) => <Ionicons name="search" size={size} color={color} /> }}
      />
      <Tabs.Screen
        name="ads"
        options={{ title: 'الإعلانات', tabBarIcon: ({ color, size }) => <Ionicons name="megaphone" size={size} color={color} /> }}
      />
      <Tabs.Screen
        name="script"
        options={{ title: 'تحليل سكربت', tabBarIcon: ({ color, size }) => <Ionicons name="document-text" size={size} color={color} /> }}
      />
      <Tabs.Screen
        name="hooks"
        options={{ title: 'الهوكات', tabBarIcon: ({ color, size }) => <Ionicons name="flash" size={size} color={color} /> }}
      />
      <Tabs.Screen
        name="saved"
        options={{ title: 'المحفوظات', tabBarIcon: ({ color, size }) => <Ionicons name="bookmark" size={size} color={color} /> }}
      />
      <Tabs.Screen
        name="brand"
        options={{ title: 'البراند', tabBarIcon: ({ color, size }) => <Ionicons name="color-palette" size={size} color={color} /> }}
      />
    </Tabs>
  );
}
