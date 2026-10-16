// Powered by OnSpace.AI
import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useFonts } from 'expo-font';
import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-arabic';
import { Stack, useRouter, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AlertProvider } from '@/template';
import { colors, fonts } from '@/constants/theme';
import { BrandProvider } from '@/contexts/BrandContext';
import { SavedProvider } from '@/contexts/SavedContext';
import { SpyProvider } from '@/contexts/SpyContext';
import { AdsProvider } from '@/contexts/AdsContext';
import { HooksProvider } from '@/contexts/HooksContext';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ThemedText } from '@/components/ui/ThemedText';

/** حارس الجلسة والتجربة:
 * - بدون جلسة → توجيه لـ /login
 * - جلسة موجودة والتاجر في /login → توجيه للرئيسية
 * - انتهت التجربة → تسجيل خروج تلقائي (يحدث في AuthContext) ثم توجيه لـ /login
 */
function SessionGate({ children }: { children: React.ReactNode }) {
  const { session, initializing } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (initializing) return;
    const isLogin = pathname === '/login';
    if (!session && !isLogin) {
      router.replace('/login');
    } else if (session && isLogin) {
      router.replace('/(tabs)');
    }
  }, [session, initializing, pathname, router]);

  if (initializing) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, gap: 12 }}>
        <ActivityIndicator color={colors.teal} size="large" />
        <ThemedText variant="subtle">جارِ تهيئة AdSpyer...</ThemedText>
      </View>
    );
  }

  return <>{children}</>;
}

export default function RootLayout() {
  const [loaded] = useFonts({
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_600SemiBold,
    IBMPlexSansArabic_700Bold,
  });

  if (!loaded) return null;

  return (
    <AlertProvider>
      <SafeAreaProvider>
        <AuthProvider>
          <SessionGate>
            <BrandProvider>
              <SavedProvider>
                <HooksProvider>
                  <SpyProvider>
                    <AdsProvider>
                      <StatusBar style="dark" />
                      <Stack screenOptions={{ headerShown: false }}>
                        <Stack.Screen name="login" />
                        <Stack.Screen name="(tabs)" />
                        <Stack.Screen
                          name="analysis/[id]"
                          options={{
                            headerShown: true,
                            title: 'تحليل المحتوى',
                            headerStyle: { backgroundColor: colors.primary },
                            headerTintColor: '#fff',
                            headerTitleStyle: { fontFamily: fonts.semibold },
                          }}
                        />
                        <Stack.Screen
                          name="remix/[id]"
                          options={{
                            headerShown: true,
                            presentation: 'modal',
                            title: 'تحويل لبراندك',
                            headerStyle: { backgroundColor: colors.primary },
                            headerTintColor: '#fff',
                            headerTitleStyle: { fontFamily: fonts.semibold },
                          }}
                        />
                        <Stack.Screen name="compare" options={{ headerShown: false }} />
                      </Stack>
                    </AdsProvider>
                  </SpyProvider>
                </HooksProvider>
              </SavedProvider>
            </BrandProvider>
          </SessionGate>
        </AuthProvider>
      </SafeAreaProvider>
    </AlertProvider>
  );
}
