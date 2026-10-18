// Thin credibility strip: a seamless marquee of the real platform marks we read
// from, framed by what that means for the data (public only, never invented).
import React from 'react';
import { useLang } from '../../i18n';
import { MetaMark, InstagramMark, TikTokMark, YouTubeMark } from './platformMarks';

type StripItem = { key: string; label: string; Mark?: React.FC<{ size?: number }>; Icon?: () => React.ReactElement };

/** Generic glyphs for the claim chips (no fake logos). */
function ApiIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 7h16M4 12h16M4 17h10" /><path d="M18 15l3 2-3 2" />
    </svg>
  );
}
function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="10" width="16" height="10" rx="2.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
function NoFakeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="8.5" /><path d="M6 6l12 12" />
    </svg>
  );
}

export default function SourceStrip() {
  const { t } = useLang();

  /* Labels are brand names (never translated) plus three translated claims. */
  const items: StripItem[] = [
    { key: 'meta', label: 'Meta Ad Library', Mark: MetaMark },
    { key: 'instagram', label: 'Instagram', Mark: InstagramMark },
    { key: 'tiktok', label: 'TikTok', Mark: TikTokMark },
    { key: 'youtube', label: 'YouTube', Mark: YouTubeMark },
    { key: 'api', label: t('strip_item_api'), Icon: ApiIcon },
    { key: 'lock', label: t('strip_item_lock'), Icon: LockIcon },
    { key: 'nofake', label: t('strip_item_nofake'), Icon: NoFakeIcon },
  ];

  // two identical halves so the -50% translate wraps with no seam
  const loop = [...items, ...items];

  return (
    <section className="strip" aria-label={t('strip_lead')}>
      <div className="strip-inner container">
        <p className="strip-lead">{t('strip_lead')}</p>
      </div>
      <div className="strip-marquee">
        <div className="strip-track">
          {loop.map((it, i) => (
            <span className={`strip-item s-${it.key}`} key={`${it.key}-${i}`} aria-hidden={i >= items.length}>
              <span className="strip-logo">{it.Mark ? <it.Mark size={18} /> : it.Icon ? <it.Icon /> : null}</span>
              <span className="strip-label">{it.label}</span>
            </span>
          ))}
        </div>
      </div>
      <p className="strip-note">{t('strip_note')}</p>
    </section>
  );
}