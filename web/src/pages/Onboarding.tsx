import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { useLang } from '../i18n';
import { Footer, TopBar } from '../ui';

export default function Onboarding() {
  const { t, lang, setLang } = useLang();
  const { refresh, signOut } = useAuth();
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [analyzeLang, setAnalyzeLang] = useState(lang);
  const [niche, setNiche] = useState('');
  const [goal, setGoal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const finish = async () => {
    setBusy(true);
    try {
      // persist brand seed + onboarding state (minor KV-light writes)
      // NOTE: the brand name is left empty on purpose — it must never inherit
      // the personal Google account name; the user names their business on the
      // Brand page, or the Agent seeds it when they say "my company is called X".
      await api.brandSet({
        name: '',
        description: '',
        niche: niche.trim(),
        tone: analyzeLang === 'ar' ? 'واثق' : 'confident',
      });
      await api.onboardingDone(true);
      await refresh();
      nav('/app');
    } finally {
      setBusy(false);
    }
  };

  const steps = [t('onboard_lang_q'), t('onboard_niche_q'), t('onboard_goal_q')];
  return (
    <div>
      <TopBar />
      <div className="auth-wrap">
        <div className="card onb-card">
          <div className="onb-steps">
            {[0, 1, 2].map((i) => (
              <span key={i} className={`onb-dot ${i <= step ? 'done' : ''}`} />
            ))}
          </div>
          <h1 style={{ margin: '0 0 6px', fontSize: 22, fontFamily: 'inherit' }}>
            {steps[step]} <span style={{ color: 'var(--text-dim)', fontSize: 13, fontWeight: 600 }}>{t('onboard_step')} {step + 1}/3</span>
          </h1>

          <div style={{ marginTop: 18 }}>
            {step === 0 ? (
              <div className="choice-grid">
                <button className={`choice ${analyzeLang === 'ar' ? 'active' : ''}`} onClick={() => { setAnalyzeLang('ar'); setLang('ar'); }}>
                  العربية (فصحى)
                </button>
                <button className={`choice ${analyzeLang === 'en' ? 'active' : ''}`} onClick={() => { setAnalyzeLang('en'); setLang('en'); }}>
                  English
                </button>
              </div>
            ) : null}
            {step === 1 ? (
              <label className="field">
                {t('niche')}
                <input
                  className="input"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: ملابس الأطفال / تطبيقات / كوزميتكس' : 'e.g. baby clothes / apps / cosmetics'}
                />
              </label>
            ) : null}
            {step === 2 ? (
              <div className="choice-grid">
                {[t('onboard_goal_1'), t('onboard_goal_2'), t('onboard_goal_3')].map((g) => (
                  <button key={g} className={`choice ${goal === g ? 'active' : ''}`} onClick={() => setGoal(g)}>
                    {g}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
            {step > 0 ? (
              <button className="btn btn-ghost" onClick={() => setStep(step - 1)}>←</button>
            ) : null}
            {step < 2 ? (
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => setStep(step + 1)}>
                {t('get_started')} →
              </button>
            ) : (
              <button className="btn btn-primary" style={{ flex: 1 }} disabled={busy || !goal} onClick={finish}>
                {busy ? '…' : t('onboard_done')}
              </button>
            )}
          </div>
          <button
            onClick={signOut}
            style={{ marginTop: 14, background: 'none', border: 'none', color: 'var(--text-dim)', fontSize: 12.5, cursor: 'pointer' }}
          >
            {t('logout')}
          </button>
        </div>
      </div>
      <Footer />
    </div>
  );
}
