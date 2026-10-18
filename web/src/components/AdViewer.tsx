// AdViewer — full-screen look at one creative: the real media (playable video,
// every carousel card), the full copy, Ad Library facts (running days, CTA,
// landing page) and the actions — download, analyze, save, open the source.
// Shared by Spy results, the Ads feed and Saved.
import React, { useEffect, useState } from 'react';
import { MediaItem, mediaProxy } from '../api';
import { useLang } from '../i18n';
import { shortNum } from '../ui';
import { PlatformTag } from '../lib/platforms';
import {
  IconClose, IconDownload, IconExternal, IconZap, IconBookmark, IconBookmarkFilled,
  IconEye, IconHeart, IconComment, IconShare, IconClock, IconInbox,
} from '../icons';

interface Props {
  item: MediaItem;
  onClose: () => void;
  onAnalyze?: () => void;
  analyzing?: boolean;
  onSave?: () => void;
  saved?: boolean;
}

export default function AdViewer({ item, onClose, onAnalyze, analyzing = false, onSave, saved = false }: Props) {
  const { t } = useLang();
  const media = item.media?.length
    ? item.media
    : item.videoUrl
      ? [{ type: 'video' as const, url: item.videoUrl, poster: item.thumbnail }]
      : item.thumbnail
        ? [{ type: 'image' as const, url: item.thumbnail }]
        : [];
  const [idx, setIdx] = useState(0);
  // CDN hotlink refusals → retry the same file through our proxy once
  const [viaProxy, setViaProxy] = useState<Record<number, boolean>>({});
  const cur = media[idx];

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(media.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', h);
      document.body.style.overflow = '';
    };
  }, [onClose, media.length]);

  const src = (i: number, url: string) => (viaProxy[i] ? mediaProxy(url) : url);
  const fail = (i: number) => setViaProxy((p) => (p[i] ? p : { ...p, [i]: true }));
  const fileBase = `${(item.author || item.source).replace(/[^\w-]+/g, '-')}-${item.id.split(':').pop()}`;
  const m = item.metrics;
  const started = item.publishedAt ? new Date(item.publishedAt) : null;

  return (
    <div className="viewer-back" onClick={onClose} role="dialog" aria-modal="true">
      <div className="viewer" onClick={(e) => e.stopPropagation()}>
        <button className="viewer-close" onClick={onClose} aria-label={t('close')}>
          <IconClose size={18} />
        </button>

        {/* ---- media stage ---- */}
        <div className="viewer-stage">
          {cur ? (
            cur.type === 'video' ? (
              <video
                key={`${idx}:${viaProxy[idx] ? 'p' : 'd'}`}
                src={src(idx, cur.url)}
                poster={cur.poster}
                controls
                autoPlay
                playsInline
                onError={() => fail(idx)}
              />
            ) : (
              <img key={`${idx}:${viaProxy[idx] ? 'p' : 'd'}`} src={src(idx, cur.url)} alt="" referrerPolicy="no-referrer" onError={() => fail(idx)} />
            )
          ) : (
            <span className="media-fallback"><IconInbox size={28} /></span>
          )}
          {media.length > 1 ? (
            <div className="viewer-strip">
              {media.map((mm, i) => (
                <button key={mm.url} className={i === idx ? 'on' : ''} onClick={() => setIdx(i)} aria-label={`${i + 1}/${media.length}`}>
                  {mm.poster || mm.type === 'image' ? (
                    <img src={mm.poster || mm.url} alt="" referrerPolicy="no-referrer" loading="lazy" />
                  ) : (
                    <span>{i + 1}</span>
                  )}
                  {mm.type === 'video' ? <i className="viewer-strip-play" /> : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* ---- details ---- */}
        <aside className="viewer-side">
          <div className="viewer-author">
            {item.avatar ? <img src={item.avatar} alt="" referrerPolicy="no-referrer" /> : null}
            <div style={{ minWidth: 0 }}>
              <div className="a-handle">{(item.author || '').replace(/^@+/, '') || '—'}</div>
              <div className="viewer-sub">
                <PlatformTag source={item.source} size={12} />
                <span className="meta-chip">{item.organic ? t('kind_organic') : t('kind_paid')}</span>
              </div>
            </div>
          </div>

          <div className="viewer-facts">
            {item.runningDays ? (
              <span className="fact-chip strong"><IconClock size={13} /> {t('running_days', { n: String(item.runningDays) })}</span>
            ) : null}
            {started && !Number.isNaN(started.getTime()) ? (
              <span className="fact-chip">{t('started_on')} {started.toLocaleDateString()}</span>
            ) : null}
            {item.cta ? <span className="fact-chip">CTA: {item.cta}</span> : null}
            {item.platforms?.length ? <span className="fact-chip">{item.platforms.join(' · ')}</span> : null}
            {media.length > 1 ? <span className="fact-chip">{t('n_creatives', { n: String(media.length) })}</span> : null}
          </div>

          {m.views || m.likes || m.comments || m.shares ? (
            <div className="creative-metrics">
              {m.views ? <span className="m"><IconEye size={13} /> {shortNum(m.views)}</span> : null}
              {m.likes ? <span className="m"><IconHeart size={13} /> {shortNum(m.likes)}</span> : null}
              {m.comments ? <span className="m"><IconComment size={13} /> {shortNum(m.comments)}</span> : null}
              {m.shares ? <span className="m"><IconShare size={13} /> {shortNum(m.shares)}</span> : null}
            </div>
          ) : null}

          <p className="viewer-copy" dir="auto">{item.caption || item.title || '—'}</p>

          {item.link ? (
            <a className="viewer-link" href={item.link} target="_blank" rel="noreferrer noopener" dir="ltr">
              {item.link.replace(/^https?:\/\//, '').slice(0, 60)}
            </a>
          ) : null}

          <div className="viewer-actions">
            {cur ? (
              <a className="abtn abtn-primary" href={mediaProxy(cur.url, `${fileBase}-${idx + 1}`)} download>
                <IconDownload size={15} /> {t('download')}
              </a>
            ) : null}
            {onAnalyze ? (
              <button className="abtn abtn-ghost" onClick={onAnalyze} disabled={analyzing}>
                {analyzing ? <span className="bspin dim" /> : <IconZap size={15} />}
                {analyzing ? t('analyzing') : t('analyze')}
              </button>
            ) : null}
            {onSave ? (
              <button className={`abtn abtn-ghost${saved ? ' on' : ''}`} onClick={onSave} aria-pressed={saved}>
                {saved ? <IconBookmarkFilled size={15} /> : <IconBookmark size={15} />}
                {t('save_ad')}
              </button>
            ) : null}
            {item.url ? (
              <a className="abtn abtn-ghost" href={item.url} target="_blank" rel="noreferrer noopener">
                <IconExternal size={15} /> {t('open_source')}
              </a>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
