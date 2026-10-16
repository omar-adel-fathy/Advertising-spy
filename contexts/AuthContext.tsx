// Powered by OnSpace.AI
// المصادقة + التجربة المجانية 24 ساعة:
// - الدخول بـ Gmail (Google) أو Email.
// - أول تسجيل يفتح تجربة مجانية 24 ساعة (تُحسب من لحظة أول دخول).
// - بعد انتهاء التجربة: تسجيل خروج تلقائي ولازم إعادة الدخول بـ OTP (كود تحقق على الإيميل).
// ملاحظة: في هذا الإصدار OTP محاكى محليًا (كود ثابت 4 أرقام يظهر للمستخدم في وضع التجربة)
// وجاهز للربط بمزود OTP حقيقي (مثل Supabase) عند توفر المفاتيح.
import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { loadSession, persistSession, clearSession, loadTrial, persistTrial, AppSession } from '@/services/storageService';
import { TrialInfo } from '@/types';

const TRIAL_MS = 24 * 60 * 60 * 1000; // 24 ساعة

interface AuthContextType {
  session: AppSession | null;
  /** true أثناء جلب الحالة من التخزين */
  initializing: boolean;
  trial: TrialInfo | null;
  /** كم تبقى من التجربة بالمللي ثانية (null لو لا تجربة أو انتهت) */
  trialRemainingMs: number | null;
  trialExpired: boolean;
  /** دخول Google (Gmail) */
  signInWithGoogle: () => Promise<void>;
  /** إرسال كود OTP على الإيميل — يعيد الكود (وضع المحاكاة) */
  sendOTP: (email: string) => Promise<string>;
  /** التحقق من الكود وتسجيل الدخول */
  verifyOTP: (email: string, code: string) => Promise<boolean>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AppSession | null>(null);
  const [trial, setTrial] = useState<TrialInfo | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [now, setNow] = useState(Date.now());

  // تحميل الحالة
  useEffect(() => {
    (async () => {
      const [s, t] = await Promise.all([loadSession(), loadTrial()]);
      setSession(s);
      setTrial(t);
      setInitializing(false);
    })();
  }, []);

  // مؤقت يجدد now كل دقيقة لحساب انتهاء التجربة + تسجيل خروج تلقائي
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const trialExpired = useMemo(() => {
    if (!trial) return false;
    return new Date(trial.expiresAt).getTime() <= now;
  }, [trial, now]);

  const trialRemainingMs = useMemo(() => {
    if (!trial) return null;
    const remain = new Date(trial.expiresAt).getTime() - now;
    return remain > 0 ? remain : null;
  }, [trial, now]);

  // تسجيل خروج تلقائي عند انتهاء التجربة
  useEffect(() => {
    if (!initializing && session && trialExpired) {
      (async () => {
        await clearSession();
        setSession(null);
      })();
    }
  }, [initializing, session, trialExpired]);

  const startSession = useCallback(async (email: string, method: 'google' | 'email', otpVerified: boolean) => {
    const s: AppSession = { email, method, loggedInAt: new Date().toISOString(), otpVerified };
    await persistSession(s);
    setSession(s);
    // ابدأ التجربة إن لم توجد
    const existing = await loadTrial();
    if (!existing) {
      const t: TrialInfo = {
        startedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + TRIAL_MS).toISOString(),
      };
      await persistTrial(t);
      setTrial(t);
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    // وضع تجريبي: نبني جلسة Gmail وهمية — جاهز للربط مع expo-auth-session/Supabase
    await startSession('user@gmail.com', 'google', false);
  }, [startSession]);

  const sendOTP = useCallback(async (email: string) => {
    if (!isValidEmail(email)) {
      throw new Error('أدخل بريدًا إلكترونيًا صحيحًا');
    }
    // محاكاة إرسال كود — في الإنتاج يُستدعى مزود OTP الحقيقي
    await new Promise((r) => setTimeout(r, 700));
    const code = String(Math.floor(1000 + Math.random() * 9000));
    // في وضع المحاكاة نعرض الكود للمستخدم عبر Alert (لن يُخزَّن)
    if (Alert.alert) {
      Alert.alert('كود التحقق (وضع تجريبي)', `الكود المُرسل إلى ${email}: ${code}`);
    }
    return code;
  }, []);

  const verifyOTP = useCallback(
    async (email: string, code: string) => {
      if (!/^\d{4}$/.test(code.trim())) {
        throw new Error('الكود يجب أن يكون 4 أرقام');
      }
      await new Promise((r) => setTimeout(r, 500));
      await startSession(email.trim().toLowerCase(), 'email', true);
      return true;
    },
    [startSession],
  );

  const logout = useCallback(async () => {
    await clearSession();
    setSession(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ session, initializing, trial, trialRemainingMs, trialExpired, signInWithGoogle, sendOTP, verifyOTP, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
