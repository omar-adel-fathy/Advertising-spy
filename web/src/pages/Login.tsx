import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, friendlyError } from '../api';
import { useAuth } from '../auth';
import { useLang } from '../i18n';
import { Footer, TopBar } from '../ui';

/** Translated consent sentence with the Terms / Privacy links kept clickable. */
function ConsentText() {
  const { t } = useLang();
  const parts = t('consent_checkbox').split(/(\{terms\}|\{privacy\})/g);
  return (
    <>
      {parts.map((part, i) =>
        part === '{terms}' ? (
          <Link key={i} to="/terms">
            {t('footer_terms')}
          </Link>
        ) : part === '{privacy}' ? (
          <Link key={i} to="/privacy">
            {t('footer_privacy')}
          </Link>
        ) : (
          part
        ),
      )}
    </>
  );
}

export default function Login() {
  const { t, lang } = useLang();
  const { refresh } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [params] = useSearchParams();
  const next = (loc.state as { next?: string } | null)?.next ?? null;

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleOn, setGoogleOn] = useState(false);
  const [err, setErr] = useState<string | null>(params.get('error') ? t('err_google') : null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((h: { configured?: { google?: boolean } }) => setGoogleOn(Boolean(h?.configured?.google)))
      .catch(() => setGoogleOn(false));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (mode === 'signup') {
        if (!consent) return setErr(t('err_consent_required'));
        await api.register({ email, password, name, consent, locale: lang });
      } else {
        await api.login({ email, password, consent: consent || undefined });
      }
      const me = await refresh();
      // Land the user straight onto the search they came from (landing hand-off),
      // otherwise onboarding is required before the app when consent is missing.
      nav(me?.user.consentAt ? next ?? '/app' : '/onboarding');
    } catch (err) {
      setErr(t(friendlyError((err as Error & { code?: string }).code)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <TopBar />
      <div className="auth-wrap">
        <div className="card auth-card">
          <h1>{mode === 'login' ? t('login_title') : t('signup_title')}</h1>
          <p className="auth-sub">{t('tagline')}</p>

          {googleOn ? (
            <a href="/api/auth/google" className="btn btn-ghost" style={{ width: '100%' }}>
              <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden>
                <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.8 3c2.3-2.1 3.6-5.2 3.6-8.9z" />
                <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.8-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.9-2.1-6.8-5.1l-4 3.1C3.1 21.1 7.2 24 12 24z" />
                <path fill="#FBBC05" d="M5.2 14.2c-.2-.7-.4-1.5-.4-2.2s.1-1.5.4-2.2l-4-3.1C1 8.4 0 10.1 0 12s1 3.6 2.2 5.3l4-3.1z" />
                <path fill="#EA4335" d="M12 4.7c1.8 0 3.4.6 4.7 1.8l3.5-3.5C18 1.1 15.2 0 12 0 7.2 0 3.1 2.9 1.2 6.7l4 3.1c.9-3 3.6-5.1 6.8-5.1z" />
              </svg>
              {t('continue_google')}
            </a>
          ) : null}
          {googleOn ? <div className="or-row">{t('or_email')}</div> : null}

          <form onSubmit={submit} className="stack">
            {mode === 'signup' ? (
              <label className="field">
                {t('name')}
                <input className="input" type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
              </label>
            ) : null}
            <label className="field">
              {t('email')}
              <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" dir="ltr" />
            </label>
            <label className="field">
              {t('password')}
              <input
                className="input"
                type="password"
                required
                minLength={mode === 'signup' ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                dir="ltr"
              />
            </label>
            {mode === 'signup' ? (
              <label className="check-row">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>
                  <ConsentText />
                </span>
              </label>
            ) : null}
            {err ? <div className="err-box">{err}</div> : null}
            <button className="btn btn-primary" disabled={busy} type="submit" style={{ width: '100%' }}>
              {busy ? '…' : mode === 'login' ? t('login') : t('create_account')}
            </button>
          </form>

          <div className="auth-switch">
            {mode === 'login' ? t('no_account') : t('have_account')}{' '}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'signup' : 'login');
                setErr(null);
              }}
            >
              {mode === 'login' ? t('create_account') : t('login')}
            </button>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
