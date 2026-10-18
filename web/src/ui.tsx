// Shared UI primitives for AdSpyer web
import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from './auth';
import { useLang } from './i18n';
import { useTheme } from './themeProvider';
import { CREDIT } from './credit';

/** Official-style sun / moon glyphs for the theme toggle (no emojis). */
function ThemeGlyph({ mode }: { mode: 'light' | 'dark' }): React.ReactElement {
  return mode === 'light' ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

/** AdSpyer logo mark — a spy-eye glyph only; inherits text color so it
 *  renders dark in light mode and white in dark mode (no background tile). */
export function LogoMark({ size = 34 }: { size?: number }): React.ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden style={{ flexShrink: 0 }}>
      <path
        d="M4 20c5-9.5 11.2-14 16-14s11 4.5 16 14c-5 9.5-11.2 14-16 14S9 29.5 4 20Z"
        fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round"
      />
      <g className="logo-pupil">
        <circle cx="20" cy="20" r="5.2" fill="currentColor" />
        <circle cx="22.2" cy="17.8" r="1.6" fill="var(--bg)" />
      </g>
    </svg>
  );
}

export function TopBar({ ghost = false }: { ghost?: boolean }): React.ReactElement {
  const { lang, setLang, t } = useLang();
  const { theme, toggle: toggleTheme } = useTheme();
  const { me, signOut } = useAuth();
  const nav = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (!ghost) return;
    const on = () => setScrolled(window.scrollY > 16);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [ghost]);

  const inner = (
    <div className="container topbar">
      <Link to="/" className="logo">
        <LogoMark />
        <span>AdSpyer</span>
      </Link>
      <span className="spacer" />
      <button className="lang-btn" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} title="Language">
        {lang === 'ar' ? 'EN' : 'ع'}
      </button>
      <button className="theme-btn" onClick={toggleTheme} title={theme === 'light' ? 'Dark mode' : 'Light mode'} aria-label="Toggle theme">
        <ThemeGlyph mode={theme} />
      </button>
      {me ? (
        <button
          className="icon-btn"
          onClick={async () => {
            await signOut();
            nav('/');
          }}
          title={t('logout')}
          aria-label={t('logout')}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" />
          </svg>
        </button>
      ) : (
        <>
          <Link to="/login" className="lang-btn login-link">{t('login')}</Link>
          <Link to="/login" className="btn btn-light btn-sm">
            {t('get_started')}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 12h14" /><path d="M13 6l6 6-6 6" />
            </svg>
          </Link>
        </>
      )}
    </div>
  );

  return ghost ? (
    <div className={`topbar-ghost ${scrolled ? 'scrolled' : ''}`}>{inner}</div>
  ) : (
    inner
  );
}

/** Developer + company credit. Rendered in every footer and watched by guardCredit(). */
export function DevCredit(): React.ReactElement {
  const { t } = useLang();
  return <span className="made-by" data-adspyer-credit="">{t('footer_made')} · {CREDIT.company}</span>;
}

/** Footer with the required developer and company credit. */
export function Footer(): React.ReactElement {
  const { t } = useLang();
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <LogoMark size={28} />
        <span>© {new Date().getFullYear()} AdSpyer — <DevCredit /></span>
        <span className="spacer" />
        <Link to="/privacy">{t('footer_privacy')}</Link>
        <Link to="/terms">{t('footer_terms')}</Link>
        <a href="/llms.txt">llms.txt</a>
        <a href="/sitemap.xml">Sitemap</a>
      </div>
    </footer>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div style={{ display: 'grid', placeItems: 'center', gap: 10, padding: 30 }}>
      <div className="spinner" />
      {label ? <span role="status" style={{ color: 'var(--text-dim)', fontSize: 13 }}>{label}</span> : null}
    </div>
  );
}

export function Toast({ message, onDone }: { message: string; onDone?: () => void }) {
  useEffect(() => {
    const id = setTimeout(onDone ?? (() => undefined), 3200);
    return () => clearTimeout(id);
  }, [message, onDone]);
  return <div className="toast">{message}</div>;
}

/** Renders overlays at the app root. A dialog nested inside the page would be
 * positioned against any transformed/animated ancestor instead of the viewport
 * (it then opened half off-screen); inside .app-shell it keeps the app theme vars. */
export function Portal({ children }: { children: React.ReactNode }): React.ReactElement {
  return createPortal(children, document.querySelector('.app-shell') ?? document.body);
}

/** Locks page scrolling while an overlay is open (nested overlays restore correctly). */
export function useScrollLock(): void {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
}

export function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  useScrollLock();
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <Portal>
      <div className="modal-back" onClick={onClose} role="dialog" aria-modal="true">
        <div className="card modal" onClick={(e) => e.stopPropagation()}>{children}</div>
      </div>
    </Portal>
  );
}

export function ScoreRing({ score, grade }: { score: number; grade?: string }) {
  const color = score >= 65 ? 'var(--teal)' : score >= 40 ? 'var(--gold)' : 'var(--danger)';
  return (
    <div className="score-ring" style={{ ['--p' as never]: String(Math.max(0, Math.min(100, score))), ['--ring' as never]: color }}>
      <div className="inner">
        <div>
          <div className="num">{score}</div>
          <div className="cap">{grade ? `GRADE ${grade}` : 'SCORE'}</div>
        </div>
      </div>
    </div>
  );
}

export function MetricPill({ label, value }: { label: string; value: number | string }) {
  return (
    <span className="metric-pill">
      {label} <b>{typeof value === 'number' ? shortNum(value) : value}</b>
    </span>
  );
}

export function shortNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

export const SOURCE_COLORS: Record<string, string> = {
  tiktok: '#00f2ea',
  instagram: '#c13584',
  youtube: '#ff0033',
  meta: '#1877f2',
};

/**
 * Global toast registry — a hook may not render anything itself, so every
 * push() fans out to the single <ToastHost /> mounted at the app root.
 */
const toastListeners = new Set<(m: string | null) => void>();

export function ToastHost(): React.ReactElement | null {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const listener = (m: string | null) => setMsg(m);
    toastListeners.add(listener);
    return () => {
      toastListeners.delete(listener);
    };
  }, []);
  return msg ? <Toast message={msg} onDone={() => setMsg(null)} /> : null;
}

export function useToast(): [string | null, (m: string) => void] {
  const [msg] = useState<string | null>(null);
  const push = useCallback((m: string) => {
    for (const listener of toastListeners) listener(m);
  }, []);
  return [msg, push];
}
