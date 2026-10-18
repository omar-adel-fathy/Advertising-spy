// Competitor tracking, made tangible: type a brand name, watch public accounts
// get found, then scoop their best content. Runs on sample data and says so.
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLang } from '../../i18n';
import { LogoMark, SOURCE_COLORS, shortNum } from '../../ui';

type Phase = 'idle' | 'searching' | 'found' | 'none';
type PlatformKey = 'tiktok' | 'instagram' | 'youtube' | 'meta';

const SUGGESTIONS = ['Gymshark', 'Huda Beauty', 'BlendJet'];

const SAMPLE_POSTS = [
  { id: 'p1', views: 3_120_000, likes: 241_000, comments: 7_840, shares: 30_200, hook: 'demo_media_1' },
  { id: 'p2', views: 1_460_000, likes: 128_000, comments: 5_210, shares: 15_700, hook: 'demo_media_2' },
  { id: 'p3', views: 968_000, likes: 74_300, comments: 3_150, shares: 9_860, hook: 'demo_media_3' },
] as const;

/** Sample public accounts derived from whatever brand name was typed. */
function sampleAccounts(brand: string): { platform: PlatformKey; handle: string }[] {
  const slug = brand.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16) || 'brand';
  const title = brand.trim().replace(/\s+/g, ' ');
  return [
    { platform: 'tiktok', handle: `@${slug}` },
    { platform: 'instagram', handle: `@${slug}.official` },
    { platform: 'youtube', handle: `${title} Official` },
    { platform: 'meta', handle: `${title} Ads` },
  ];
}

export default function TrackDemo() {
  const { t } = useLang();
  const [q, setQ] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [brand, setBrand] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [scooped, setScooped] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  const find = (value: string) => {
    const query = value.trim();
    if (!query) return;
    setScooped(false);
    setPicked(null);
    setBrand(query);
    setPhase('searching');
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPhase('found'), 900);
  };

  const accounts = phase === 'found' ? sampleAccounts(brand) : [];

  return (
    <section className="container section" id="track">
      <div className="demo">
        <div className="demo-head">
          <span className="demo-eyebrow">
            <span className="dot-live" aria-hidden />
            {t('track_teaser_t')}
          </span>
          <h2>{t('demo_title')}</h2>
          <p>{t('demo_sub')}</p>
        </div>

        <div className="demo-bar">
          <form
            className="demo-form"
            onSubmit={(e) => {
              e.preventDefault();
              find(q);
            }}
          >
            <span className="demo-form-ico" aria-hidden>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.4" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
              </svg>
            </span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('demo_input_ph')}
              aria-label={t('demo_input_ph')}
              spellCheck={false}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={!q.trim() || phase === 'searching'}>
              {t('track_go')}
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12h14" /><path d="M13 6l6 6-6 6" />
              </svg>
            </button>
          </form>

          <div className="demo-try">
            <span>{t('demo_try')}</span>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                className="try-chip"
                onClick={() => {
                  setQ(s);
                  find(s);
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* ---- results ---- */}
        <div className="demo-stage" aria-live="polite">
          {phase === 'idle' && <DemoHint />}
          {phase === 'searching' && (
            <div className="demo-scanning">
              <span className="scan-line" aria-hidden />
              <p>{t('demo_searching')}</p>
            </div>
          )}
          {phase === 'found' && !scooped && (
            <>
              <p className="demo-found">
                {t('demo_found', { n: String(accounts.length), q: brand })}
              </p>
              <div className="acc-grid">
                {accounts.map((a, i) => (
                  <button
                    type="button"
                    key={a.platform}
                    className={`acc ${picked === a.handle ? 'on' : ''}`}
                    style={{ animationDelay: `${0.06 * i}s` }}
                    onClick={() => setPicked(picked === a.handle ? null : a.handle)}
                    aria-pressed={picked === a.handle}
                  >
                    <span className="acc-mark" style={{ background: SOURCE_COLORS[a.platform] }}>
                      {a.platform.charAt(0).toUpperCase()}
                    </span>
                    <span className="acc-text">
                      <b dir="ltr">{a.handle}</b>
                      <em>{a.platform}</em>
                    </span>
                  </button>
                ))}
              </div>
              <div className="demo-actions">
                <button type="button" className="btn btn-primary" disabled={!picked} onClick={() => setScooped(true)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M4 19h16" />
                  </svg>
                  {t('demo_scoop')}
                </button>
                <span className="demo-picked" dir="ltr">
                  {picked ?? '—'}
                </span>
              </div>
            </>
          )}
          {phase === 'found' && scooped && (
            <div className="scoop-wrap">
              <p className="demo-scooped">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                {t('demo_scooped')}
              </p>
              <div className="scoop-list">
                {SAMPLE_POSTS.map((p, i) => (
                  <article className="scoop-row" key={p.id} style={{ animationDelay: `${0.07 * i}s` }}>
                    <span className="scoop-thumb" aria-hidden>
                      <LogoMark size={20} />
                    </span>
                    <div className="scoop-body">
                      <p className="scoop-title">{t(p.hook as never)}</p>
                      <div className="metric-row">
                        <span className="metric-pill">
                          {t('facts_views')} <b>{shortNum(p.views)}</b>
                        </span>
                        <span className="metric-pill">
                          {t('facts_likes')} <b>{shortNum(p.likes)}</b>
                        </span>
                        <span className="metric-pill">
                          {t('facts_comments')} <b>{shortNum(p.comments)}</b>
                        </span>
                        <span className="metric-pill">
                          {t('facts_shares')} <b>{shortNum(p.shares)}</b>
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              <Link to="/login" className="btn btn-ghost btn-sm demo-cta">
                {t('get_started')}
              </Link>
            </div>
          )}
        </div>

        <p className="demo-note">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <circle cx="12" cy="12" r="9" /><path d="M12 8h.01M11 12h1v4h1" />
          </svg>
          {t('demo_note')}
        </p>
      </div>
    </section>
  );
}

function DemoHint() {
  const { t } = useLang();
  return (
    <div className="demo-hint">
      {[0, 1, 2].map((i) => (
        <span className="ghost-line" key={i} style={{ width: `${58 - i * 13}%`, animationDelay: `${i * 0.12}s` }} aria-hidden />
      ))}
      <p>{t('track_hint')}</p>
    </div>
  );
}