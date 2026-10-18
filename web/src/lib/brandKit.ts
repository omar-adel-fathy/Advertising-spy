// Shared brand-kit helpers — used by the analysis report ("apply to my brand")
// and the Agent deliverables. All local, deterministic, honest about being
// generated; when NVIDIA NIM keys are configured the server routes use the LLM.
import { Brand, api } from '../api';

export interface AnalysisApplySource {
  hookText?: string;
  recommendation?: string;
  rewriteHook?: string;
  hookOpener?: string;
  hookType?: string;
  contentType?: string;
  protagonists?: string;
}

// deterministic palette from a seed string — five curated pairs
const PALETTES: { primary: string; secondary: string; niche: string }[] = [
  { primary: '#2563eb', secondary: '#0ea5e9', niche: '' },
  { primary: '#059669', secondary: '#14b8a6', niche: 'wellness' },
  { primary: '#ea580c', secondary: '#f59e0b', niche: 'fitness' },
  { primary: '#7c3aed', secondary: '#ec4899', niche: 'beauty' },
  { primary: '#0891b2', secondary: '#22d3ee', niche: 'saas' },
  { primary: '#b45309', secondary: '#d97706', niche: 'home' },
];

const	TONE_BY_HOOK: Record<string, string> = {
  question: 'curious, direct',
  challenge: 'bold, confident',
  story: 'warm, personal',
  stat: 'authoritative, data-led',
  warning: 'urgent, protective',
  listicle: 'clear, practical',
  curiosity: 'mysterious, playful',
  transformation: 'aspirational, energetic',
  villain: 'youthful, casual',
  authority: 'premium, expert',
};

function hashSeed(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Builds a brand-kit patch from an analysis/agent result — local, deterministic. */
export function kitFromAnalysis(a: AnalysisApplySource, lang: string): Partial<Brand> {
  const seed = a.hookText || a.recommendation || 'adspyer';
  const h = hashSeed(seed);
  const toneHint = TONE_BY_HOOK[(a.hookType || '').toLowerCase()];
  const tagline = (a.rewriteHook || a.hookOpener || a.hookText || '').split('\n')[0].trim().slice(0, 120);
  const keywords = (a.hookText || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3)
    .slice(0, 8);
  return {
    tone: toneHint ?? (lang === 'ar' ? 'واثق ومباشر' : 'confident, direct'),
    tagline: tagline || undefined,
    colors: { primary: PALETTES[h % PALETTES.length].primary, secondary: PALETTES[(h >>> 3) % PALETTES.length].secondary },
    character: a.protagonists?.slice(0, 160) || (lang === 'ar' ? 'صوت براند واثق يعرف جمهوره' : 'a confident voice that knows its audience'),
    keywords: keywords.length ? keywords : undefined,
    kitSource: 'analysis',
  };
}

/** Merges a kit patch into the stored profile and persists it. */
export async function applyKit(patch: Partial<Brand>, base?: Brand | null): Promise<Brand> {
  const merged: Brand = {
    name: base?.name ?? patch.name ?? '',
    description: patch.description ?? base?.description ?? '',
    niche: base?.niche ?? patch.niche ?? '',
    tone: patch.tone || base?.tone || '',
    ...(patch.tagline ? { tagline: patch.tagline } : base?.tagline ? { tagline: base.tagline } : {}),
    ...(patch.character || base?.character ? { character: patch.character || base?.character } : {}),
    ...(patch.audience || base?.audience ? { audience: patch.audience || base?.audience } : {}),
    ...(patch.colors || base?.colors ? { colors: patch.colors ?? base?.colors } : {}),
    ...(patch.keywords?.length || base?.keywords?.length ? { keywords: patch.keywords?.length ? patch.keywords : base?.keywords } : {}),
    ...(patch.kitSource || base?.kitSource ? { kitSource: patch.kitSource ?? base?.kitSource } : {}),
  };
  await api.brandSet(merged);
  try {
    localStorage.setItem('adspyer_brand', JSON.stringify(merged));
  } catch {
    /* storage is a cache, never a blocker */
  }
  return merged;
}

/** Renders the brand-kit block for modals/reports (single source of truth). */
export function kitSummary(brand: Brand, lang: string): string[] {
  const out: string[] = [];
  if (brand.tagline) out.push(`${lang === 'ar' ? 'التاجلاين' : 'Tagline'}: ${brand.tagline}`);
  if (brand.tone) out.push(`${lang === 'ar' ? 'الصوت' : 'Voice'}: ${brand.tone}`);
  if (brand.character) out.push(`${lang === 'ar' ? 'الشخصية' : 'Character'}: ${brand.character}`);
  if (brand.audience) out.push(`${lang === 'ar' ? 'الجمهور' : 'Audience'}: ${brand.audience}`);
  if (brand.colors) out.push(`${lang === 'ar' ? 'الألوان' : 'Colors'}: ${brand.colors.primary} / ${brand.colors.secondary}`);
  if (brand.keywords?.length) out.push(`${lang === 'ar' ? 'كلمات مفتاحية' : 'Keywords'}: ${brand.keywords.join(', ')}`);
  return out;
}
