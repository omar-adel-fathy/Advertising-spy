// Powered by OnSpace.AI
// شاشة تسجيل الدخول: Gmail أو Email + كود OTP
// أول دخول يفعّل تجربة مجانية 24 ساعة.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, fonts, radius, spacing } from '@/constants/theme';
import { Button, Input, ThemedText } from '@/components';
import { useAuth } from '@/contexts/AuthContext';
import { useAlert } from '@/template';

export default function LoginScreen() {
  const router = useRouter();
  const { signInWithGoogle, sendOTP, verifyOTP } = useAuth();
  const { showAlert } = useAlert();
  const [mode, setMode] = useState<'choose' | 'email'>('choose');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const onGoogle = async () => {
    setLoading(true);
    try {
      await signInWithGoogle();
      showAlert('مرحبًا بك 👋', 'تم تفعيل تجربتك المجانية لمدة 24 ساعة');
      router.replace('/(tabs)');
    } catch {
      showAlert('تعذّر الدخول', 'حدث خطأ أثناء الدخول بـ Gmail، حاول مرة أخرى');
    } finally {
      setLoading(false);
    }
  };

  const onSendOTP = async () => {
    setLoading(true);
    try {
      await sendOTP(email);
      setOtpSent(true);
    } catch (e) {
      showAlert('خطأ', e instanceof Error ? e.message : 'تعذّر إرسال الكود');
    } finally {
      setLoading(false);
    }
  };

  const onVerify = async () => {
    setLoading(true);
    try {
      const ok = await verifyOTP(email, otp);
      if (ok) {
        showAlert('مرحبًا بك 👋', 'تم تفعيل تجربتك المجانية لمدة 24 ساعة');
        router.replace('/(tabs)');
      }
    } catch (e) {
      showAlert('خطأ', e instanceof Error ? e.message : 'تعذّر التحقق من الكود');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <LinearGradient colors={[colors.primary, '#0B142A']} style={StyleSheet.absoluteFill} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.content}>
          <View style={styles.logoWrap}>
            <View style={styles.logoMark}>
              <Ionicons name="radio" size={30} color={colors.teal} />
            </View>
            <ThemedText style={[styles.title, { color: '#fff' }]}>AdSpyer</ThemedText>
            <ThemedText style={{ color: colors.gold }} variant="label">
              Turn Market Insights Into Impact
            </ThemedText>
          </View>

          <View style={styles.card}>
            <ThemedText variant="section">تسجيل الدخول</ThemedText>
            <ThemedText variant="subtle">
              جرّب المنصة مجانًا 24 ساعة. بعد انتهاء التجربة يلزم تسجيل دخول جديد بكود التحقق (OTP).
            </ThemedText>

            {mode === 'choose' ? (
              <View style={{ gap: spacing.md }}>
                <Button title="المتابعة بحساب Google" icon="logo-google" onPress={onGoogle} loading={loading} fullWidth />
                <Button title="المتابعة بالبريد الإلكتروني" variant="secondary" icon="mail-outline" onPress={() => setMode('email')} fullWidth />
              </View>
            ) : (
              <View style={{ gap: spacing.md }}>
                <Input
                  label="البريد الإلكتروني"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="name@gmail.com"
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
                {!otpSent ? (
                  <Button title="إرسال كود التحقق" variant="analysis" icon="send-outline" onPress={onSendOTP} loading={loading} disabled={!email.trim()} fullWidth />
                ) : (
                  <>
                    <Input
                      label="كود التحقق (4 أرقام)"
                      value={otp}
                      onChangeText={setOtp}
                      placeholder="0000"
                      autoCapitalize="none"
                      keyboardType="default"
                    />
                    <Button title="تأكيد والدخول" variant="analysis" icon="checkmark-circle" onPress={onVerify} loading={loading} fullWidth />
                    <Button title="إعادة الإرسال" variant="ghost" onPress={onSendOTP} fullWidth />
                  </>
                )}
                <Button title="رجوع لطرق الدخول" variant="ghost" icon="arrow-back" onPress={() => { setMode('choose'); setOtpSent(false); }} fullWidth />
              </View>
            )}
          </View>

          <ThemedText style={[styles.footNote, { color: 'rgba(255,255,255,0.6)' }]} center>
            بالمتابعة أنت توافق على شروط الاستخدام وسياسة الخصوصية
          </ThemedText>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  content: { flex: 1, padding: spacing.lg, justifyContent: 'center', gap: spacing.lg },
  logoWrap: { alignItems: 'center', gap: spacing.xs },
  logoMark: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: 'rgba(25,195,177,0.15)',
    borderWidth: 1,
    borderColor: colors.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: fonts.bold, fontSize: 30 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  footNote: { fontSize: 12 },
});
