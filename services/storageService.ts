// Powered by OnSpace.AI
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Brand, MediaItem, SavedHook, TrialInfo } from '@/types';

const SAVED_KEY = '@adspyer/saved';
const BRAND_KEY = '@adspyer/brand';
const HOOKS_KEY = '@adspyer/saved_hooks';
const TRIAL_KEY = '@adspyer/trial';
const SESSION_KEY = '@adspyer/session';

export async function loadSaved(): Promise<MediaItem[]> {
  try {
    const raw = await AsyncStorage.getItem(SAVED_KEY);
    return raw ? (JSON.parse(raw) as MediaItem[]) : [];
  } catch {
    return [];
  }
}

export async function persistSaved(items: MediaItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(SAVED_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export async function loadBrand(): Promise<Brand | null> {
  try {
    const raw = await AsyncStorage.getItem(BRAND_KEY);
    return raw ? (JSON.parse(raw) as Brand) : null;
  } catch {
    return null;
  }
}

export async function persistBrand(brand: Brand): Promise<void> {
  try {
    await AsyncStorage.setItem(BRAND_KEY, JSON.stringify(brand));
  } catch {
    // ignore
  }
}

// --- مكتبة الهوكات المفضلة ---
export async function loadHooks(): Promise<SavedHook[]> {
  try {
    const raw = await AsyncStorage.getItem(HOOKS_KEY);
    return raw ? (JSON.parse(raw) as SavedHook[]) : [];
  } catch {
    return [];
  }
}

export async function persistHooks(hooks: SavedHook[]): Promise<void> {
  try {
    await AsyncStorage.setItem(HOOKS_KEY, JSON.stringify(hooks));
  } catch {
    // ignore
  }
}

// --- التجربة المجانية (24 ساعة) ---
export async function loadTrial(): Promise<TrialInfo | null> {
  try {
    const raw = await AsyncStorage.getItem(TRIAL_KEY);
    return raw ? (JSON.parse(raw) as TrialInfo) : null;
  } catch {
    return null;
  }
}

export async function persistTrial(trial: TrialInfo): Promise<void> {
  try {
    await AsyncStorage.setItem(TRIAL_KEY, JSON.stringify(trial));
  } catch {
    // ignore
  }
}

// --- جلسة الدخول (بعد التحقق OTP) ---
export interface AppSession {
  email: string;
  method: 'google' | 'email';
  loggedInAt: string;
  /** سجل OTP عند إعادة الدخول بعد انتهاء التجربة */
  otpVerified?: boolean;
}

export async function loadSession(): Promise<AppSession | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as AppSession) : null;
  } catch {
    return null;
  }
}

export async function persistSession(session: AppSession): Promise<void> {
  try {
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export async function clearSession(): Promise<void> {
  try {
    await AsyncStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}
