// Landing — mockup-style hero: always-dark navy band, AI badge, glowing search
// with the labeled Search pill, and four platform cards feeding it through
// animated curved lines (the search reads as searching through all of them).
// Light default below the hero, AR default.
// Everything after the hero lives in ./landing/* (interactive explainer, tracking demo, flow, FAQ, CTA).
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { useLang } from '../i18n';
import { TopBar, Footer } from '../ui';
import SourceStrip from './landing/SourceStrip';
import Pillars from './landing/Pillars';
import TrackDemo from './landing/TrackDemo';
import HowItWorks from './landing/HowItWorks';
import Faq from './landing/Faq';
import CtaBand from './landing/CtaBand';
import { MetaMark, InstagramMark, TikTokMark, YouTubeMark } from './landing/platformMarks';

type Mode = 'direct' | 'ai';

const PLATFORMS = [
  { key: 'meta', label: 'Meta Ad Library', Mark: MetaMark },
  { key: 'instagram', label: 'Instagram', Mark: InstagramMark },
  { key: 'tiktok', label: 'TikTok', Mark: TikTokMark },
  { key: 'youtube', label: 'YouTube', Mark: YouTubeMark },
];

export default function Landing() {
  const { t } = useLang();
  const { me, loading } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<Mode>('direct');
  const [q, setQ] = useState('');

  // AI → the Agent page starts researching the query; normal → the Spy page with the
  // query filled in, so the user picks the platform and presses search themselves.
  const spyNext = (query: string, m: Mode) =>
    m === 'ai' ? `/app/agent?ask=${encodeURIComponent(query)}` : `/app/spy?q=${encodeURIComponent(query)}`;

  const go = (e?: React.FormEvent) => {
    e?.preventDefault();
    const query = q.trim();
    if (!query) return;
    if (me) nav(spyNext(query, mode));
    else nav('/login', { state: { next: spyNext(query, mode) } });
  };

  // clicking the AI chip is an action, not just a mode toggle:
  // with a query typed it launches the AI search right away
  const onAiClick = () => {
    const query = q.trim();
    if (query) {
      if (me) nav(spyNext(query, 'ai'));
      else nav('/login', { state: { next: spyNext(query, 'ai') } });
      return;
    }
    setMode(mode === 'ai' ? 'direct' : 'ai');
  };

  return (
    <div>
      <TopBar ghost />

      {/* ---------------- hero (always-dark navy band, mockup style) ---------------- */}
      <div className="hero-band">
        <header className="container hero">
          {/* floating platform marks, softly blurred */}
          <div className="hero-marks" aria-hidden>
            <span className="hero-mark m-tiktok"><TikTokMark /></span>
            <span className="hero-mark m-youtube"><YouTubeMark /></span>
            <span className="hero-mark m-instagram"><InstagramMark /></span>
            <span className="hero-mark m-meta"><MetaMark /></span>
          </div>

          <span className="hero-badge-glass rise">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
            </svg>
            {t('hero_badge')}
          </span>

          <h1 className="rise">
            {t('hero_h1_a')}
            <br />
            <span className="grad">{t('hero_h1_b')}</span>
          </h1>

          {/* glowing search + the four platform cards it feeds from */}
          <div className="search-shell rise" style={{ animationDelay: '0.15s' }}>
            <div className="search-wrap">
              <div className="search-glow" />
              <form className="search-bar" onSubmit={go}>
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t('search_placeholder_comp')}
                  aria-label={t('search_go')}
                />
                <button
                  type="button"
                  className={`ai-embed ${mode === 'ai' ? 'on' : ''}`}
                  onClick={onAiClick}
                  title={t(mode === 'ai' ? 'search_ai' : 'search_direct')}
                  aria-pressed={mode === 'ai'}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
                  </svg>
                  <span>AI</span>
                </button>
                <button type="submit" className="search-go" disabled={!q.trim() || loading}>
                  {t('search_go')}
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M5 12h14" /><path d="M13 6l6 6-6 6" />
                  </svg>
                </button>
              </form>
            </div>

            {/* curved connector lines: one from each card, flowing into the bar */}
            <div className="connect-zone" aria-hidden>
              <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="connect-grad" x1="0" y1="1" x2="0" y2="0">
                    <stop offset="0%" stopColor="#3b5bfd" />
                    <stop offset="100%" stopColor="#8fa3ff" />
                  </linearGradient>
                </defs>
                <path d="M125 100 C 150 45, 380 38, 400 0" />
                <path d="M375 100 C 380 48, 462 40, 470 0" />
                <path d="M625 100 C 620 48, 540 40, 530 0" />
                <path d="M875 100 C 850 45, 620 38, 600 0" />
              </svg>
            </div>

            <div className="platform-cards" dir="ltr">
              {PLATFORMS.map(({ key, label, Mark }) => (
                <span key={key} className="platform-card">
                  <span className={`pmark pmark-${key}`}><Mark /></span>
                  <span>{label}</span>
                </span>
              ))}
            </div>
          </div>
        </header>
      </div>

      {/* ---------------- credibility strip ---------------- */}
      <SourceStrip />

      {/* ---------------- interactive explainer ---------------- */}
      <Pillars />

      {/* ---------------- competitor tracking demo ---------------- */}
      <TrackDemo />

      {/* ---------------- how it works ---------------- */}
      <HowItWorks />

      {/* ---------------- questions ---------------- */}
      <Faq />

      {/* ---------------- final cta ---------------- */}
      <CtaBand />

      <Footer />
    </div>
  );
}
