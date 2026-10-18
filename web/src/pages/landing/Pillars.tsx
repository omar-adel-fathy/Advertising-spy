// Interactive explainer — the four reasons AdSpyer wins.
// A sticky rail of pillars drives a stage that re-mounts (and re-animates) per pillar,
// so visitors read the product instead of scanning four static cards.
import React, { useEffect, useRef, useState } from 'react';
import { useLang } from '../../i18n';
import { LogoMark, shortNum } from '../../ui';

type PillarKey = 1 | 2 | 3 | 4;

/* Sample analysis used to illustrate the panels (clearly labelled as a sample). */
const SAMPLE_MEDIA = [
  { id: 'm1', views: 2_480_000, likes: 184_000, comments: 6_120, shares: 21_400 },
  { id: 'm2', views: 1_120_000, likes: 96_500, comments: 4_030, shares: 12_900 },
  { id: 'm3', views: 812_000, likes: 61_200, comments: 2_780, shares: 8_450 },
];

const AXES: { n: 1 | 2 | 3 | 4 | 5; v: number }[] = [
  { n: 1, v: 21 },
  { n: 2, v: 17 },
  { n: 3, v: 18 },
  { n: 4, v: 15 },
  { n: 5, v: 20 },
];

const HOOKS: (1 | 2 | 3 | 4 | 5 | 6 | 7 | 8)[] = [1, 2, 3, 4, 5, 6, 7, 8];

const OBJECTIONS: { q: 1 | 2 | 3; a: 1 | 2 | 3 }[] = [
  { q: 1, a: 1 },
  { q: 2, a: 2 },
  { q: 3, a: 3 },
];

const INTEL_ROWS: (1 | 2 | 3)[] = [1, 2, 3];

const INTEL_BADGES: (1 | 2 | 3)[] = [1, 2, 3];

/** Grows a value from 0 → target on mount so every panel switch feels alive. */
function useGrow(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return on;
}

function RailIcon({ n }: { n: PillarKey }) {
  const common = { width: 21, height: 21, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (n === 1)
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.4" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
      </svg>
    );
  if (n === 2)
    return (
      <svg {...common}>
        <path d="M6 3h12l3 6-9 12L3 9z" /><path d="M3 9h18" opacity=".55" />
      </svg>
    );
  if (n === 3)
    return (
      <svg {...common}>
        <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="8" cy="8" r="1.4" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M17 2l4 4-4 4" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v2a4 4 0 0 1-4 4H3" />
    </svg>
  );
}

export default function Pillars() {
  const { t } = useLang();
  const [active, setActive] = useState<PillarKey>(1);
  const [axis, setAxis] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [obj, setObj] = useState(0);
  const [remixed, setRemixed] = useState(false);
  const steps = useRef<(HTMLLIElement | null)[]>([]);
  const [pinned, setPinned] = useState(false);
  const pinnedRef = useRef(false);

  const total = AXES.reduce((s, a) => s + a.v, 0);
  const grow = useGrow();

  /* An explicit click owns the stage until the visitor actually scrolls again. */
  useEffect(() => {
    pinnedRef.current = pinned;
    if (!pinned) return;
    const release = () => setPinned(false);
    const opts = { passive: true, once: true } as const;
    window.addEventListener('wheel', release, opts);
    window.addEventListener('touchmove', release, opts);
    return () => {
      window.removeEventListener('wheel', release);
      window.removeEventListener('touchmove', release);
    };
  }, [pinned]);

  /* Scroll spy: the pillar crossing the viewport middle owns the stage. */
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        if (pinnedRef.current) return;
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const n = Number((e.target as HTMLElement).dataset.pillar) as PillarKey;
          setActive(n);
        }
      },
      { rootMargin: '-45% 0px -45% 0px', threshold: 0 },
    );
    steps.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  const totalPct = total / 125 * 100;

  return (
    <section className="container section" id="features">
      <h2 className="section-title">{t('features_title')}</h2>
      <p className="section-sub">{t('pillars_sub')}</p>

      <div className="pillars">
        <ol className="pillars-rail" aria-label={t('features_title')}>
          {([1, 2, 3, 4] as PillarKey[]).map((n) => (
            <li
              key={n}
              ref={(el) => {
                steps.current[n - 1] = el;
              }}
              data-pillar={n}
              className={`pillar-step ${active === n ? 'on' : ''}`}
            >
              <button type="button" onClick={() => setActive(n)} aria-pressed={active === n}>
                <span className="pillar-num">{n}</span>
                <span className="pillar-ico">
                  <RailIcon n={n} />
                </span>
                <span className="pillar-text">
                  <b>{t(`feat_${n}_t` as never)}</b>
                  <span>{t(`feat_${n}_d` as never)}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>

        <div className="pillars-stage">
          {/* remounting on change replays the panel's entrance animation */}
          <div className="pillar-panel" key={active}>
            {active === 1 && <IntelPanel grow={grow} />}
            {active === 2 && <ScorePanel grow={grow} total={total} pct={totalPct} axis={axis} setAxis={setAxis} />}
            {active === 3 && <TaxPanel obj={obj} setObj={setObj} />}
            {active === 4 && <RemixPanel remixed={remixed} setRemixed={setRemixed} />}
          </div>
          <p className="sample-note">
            <LogoMark size={16} />
            {t('sample_tag')}
          </p>
        </div>
      </div>
    </section>
  );
}

/* ---------------- 1 · real intelligence ---------------- */
function IntelPanel({ grow }: { grow: boolean }) {
  const { t } = useLang();
  return (
    <div className="panel-inner">
      <div className="panel-head">
        <h3>{t('feat_1_t')}</h3>
        <div className="chip-row">
          {INTEL_BADGES.map((b, i) => (
            <span className="chip chip-ok" key={b} style={{ animationDelay: `${0.05 * i}s` }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M20 6 9 17l-5-5" />
              </svg>
              {t(`intel_badge_${b}` as never)}
            </span>
          ))}
        </div>
      </div>

      <ol className="flowline">
        {INTEL_ROWS.map((n, i) => (
          <li key={n} style={{ animationDelay: `${0.08 * i}s` }}>
            <span className="flowline-dot">{i + 1}</span>
            <span>{t(`intel_${n}` as never)}</span>
          </li>
        ))}
      </ol>

      <div className="scoop-list">
        {SAMPLE_MEDIA.map((m, i) => (
          <article className="scoop-row" key={m.id} style={{ animationDelay: `${0.1 + 0.09 * i}s` }}>
            <span className="scoop-thumb" aria-hidden>
              <LogoMark size={20} />
            </span>
            <div className="scoop-body">
              <p className="scoop-title">{t(`demo_media_${i + 1}` as never)}</p>
              <div className="metric-row">
                <span className="metric-pill">
                  {t('facts_views')} <b>{grow ? shortNum(m.views) : '0'}</b>
                </span>
                <span className="metric-pill">
                  {t('facts_likes')} <b>{grow ? shortNum(m.likes) : '0'}</b>
                </span>
                <span className="metric-pill">
                  {t('facts_comments')} <b>{grow ? shortNum(m.comments) : '0'}</b>
                </span>
                <span className="metric-pill">
                  {t('facts_shares')} <b>{grow ? shortNum(m.shares) : '0'}</b>
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

/* ---------------- 2 · explainable score ---------------- */
function ScorePanel({
  grow,
  total,
  pct,
  axis,
  setAxis,
}: {
  grow: boolean;
  total: number;
  pct: number;
  axis: 1 | 2 | 3 | 4 | 5;
  setAxis: (n: 1 | 2 | 3 | 4 | 5) => void;
}) {
  const { t } = useLang();
  const grade = total >= 90 ? 'A' : total >= 75 ? 'B' : total >= 60 ? 'C' : 'D';
  return (
    <div className="panel-inner">
      <div className="panel-head">
        <h3>{t('score_title')}</h3>
      </div>

      <div className="score-layout">
        <div className="axis-list">
          {AXES.map((a, i) => (
            <button
              type="button"
              key={a.n}
              className={`axis ${axis === a.n ? 'on' : ''}`}
              onClick={() => setAxis(a.n)}
              aria-pressed={axis === a.n}
              style={{ animationDelay: `${0.05 * i}s` }}
            >
              <span className="axis-label">{t(`score_axis_${a.n}` as never)}</span>
              <span className="axis-bar">
                <i style={{ width: grow ? `${(a.v / 25) * 100}%` : '0%' }} />
              </span>
              <span className="axis-val">
                {grow ? a.v : 0}<em>/25</em>
              </span>
            </button>
          ))}
          <p className="axis-note">{t(`score_note_${axis}` as never)}</p>
          <p className="axis-hint">{t('score_hint')}</p>
        </div>

        <div className="score-ring axis-ring" style={{ ['--p' as never]: String(pct) }}>
          <div className="inner">
            <div className="num">{grow ? total : 0}</div>
            <div className="cap">
              {t('score_total')} · {grade}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 3 · hook taxonomy + objections ---------------- */
function TaxPanel({ obj, setObj }: { obj: number; setObj: (n: number) => void }) {
  const { t } = useLang();
  return (
    <div className="panel-inner">
      <div className="panel-head">
        <h3>{t('tax_title')}</h3>
      </div>

      <div className="chip-row wrap">
        {HOOKS.map((h, i) => (
          <span className="chip chip-hook" key={h} style={{ animationDelay: `${0.04 * i}s` }}>
            {t(`hook_${h}` as never)}
          </span>
        ))}
      </div>
      <p className="panel-note">{t('tax_note')}</p>

      <h4 className="panel-sub">{t('obj_title')}</h4>
      <div className="obj-stack">
        {OBJECTIONS.map((o, i) => (
          <button
            type="button"
            key={o.q}
            className={`obj-card ${obj === i ? 'on' : ''}`}
            onClick={() => setObj(obj === i ? -1 : i)}
            aria-expanded={obj === i}
            style={{ animationDelay: `${0.06 * i}s` }}
          >
            <span className="obj-q">{t(`obj_q${o.q}` as never)}</span>
            {obj === i && <span className="obj-a">{t(`obj_a${o.a}` as never)}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- 4 · remix ---------------- */
function RemixPanel({ remixed, setRemixed }: { remixed: boolean; setRemixed: (v: boolean) => void }) {
  const { t } = useLang();
  return (
    <div className="panel-inner">
      <div className="panel-head">
        <h3>{t('remix_title')}</h3>
      </div>

      <div className="remix-grid">
        <div className={`script-card was ${remixed ? 'muted' : ''}`}>
          <span className="script-tag">{t('remix_label_before')}</span>
          <p>{t('remix_before')}</p>
        </div>
        <div className={`script-card now ${remixed ? 'live' : ''}`}>
          <span className="script-tag">{remixed ? t('remix_label_after') : 'AdSpyer'}</span>
          <p>{remixed ? t('remix_after') : t('remix_placeholder')}</p>
        </div>
      </div>

      <div className="remix-actions">
        {remixed ? (
          <button type="button" className="btn btn-ghost" onClick={() => setRemixed(false)}>
            {t('remix_reset')}
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => setRemixed(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M17 2l4 4-4 4" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v2a4 4 0 0 1-4 4H3" />
            </svg>
            {t('remix_go')}
          </button>
        )}
      </div>
      <p className="panel-note">{t('remix_note')}</p>
    </div>
  );
}