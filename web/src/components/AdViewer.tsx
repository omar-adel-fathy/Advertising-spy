// AdViewer — full-screen look at one creative: the real media (playable video,
// every carousel card), the full copy, Ad Library facts (running days, CTA,
// landing page) and the actions — download, analyze, save, open the source.
// Shared by Spy results, the Ads feed, Saved and the Agent's inline cards.
import React, { useEffect, useState } from 'react';
import { MediaItem, mediaProxy } from '../api';
import { useLang } from '../i18n';
import { Portal, shortNum, useScrollLock, useToast } from '../ui';
import { PlatformTag } from '../lib/platforms';
import { useSavedAds } from '../lib/savedAds';
import {
  IconClose, IconDownload, IconExternal, IconZap, IconBookmark, IconBookmarkFilled,
  IconEye, IconHeart, IconComment, IconShare, IconClock, IconInbox, IconPlay,
} from '../icons';

interface Props {
  item: MediaItem;
  onClose: () => void;
  onAnalyze?: () => void;
  analyzing?: boolean;
}

/** Every creative file of the item; falls back to the single video / thumbnail. */
export function mediaOf(item: MediaItem): { type: 'video' | 'image'; url: string; poster?: string }[] {
  if (item.media?.length) return item.media;
  if (item.videoUrl) return [{ type: 'video', url: item.videoUrl, poster: item.thumbnail }];
  return item.thumbnail ? [{ type: 'image', url: item.thumbnail }] : [];
}

export default function AdViewer({ item, onClose, onAnalyze, analyzing = false }: Props) {
  const { t } = useLang();
  const [, push] = useToast();
  const { isSaved, toggle } = useSavedAds();
  const [saving, setSaving] = useState(false);
  const media = mediaOf(item);
  const [idx, setIdx] = useState(0);
  // CDN hotlink refusals → retry the same file through our proxy once; after that it is gone
  const [viaProxy, setViaProxy] = useState<Record<number, boolean>>({});
  const [dead, setDead] = useState<Record<number, boolean>>({});
  const cur = media[idx];
  useScrollLock();

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(media.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose, media.length]);

  const src = (i: number, url: string) => (viaProxy[i] ? mediaProxy(url) : url);
  const fail = (i: number) => {
    if (viaProxy[i]) setDead((p) => ({ ...p, [i]: true }));
    else setViaProxy((p) => ({ ...p, [i]: true }));
  };
  const fileBase = `${(item.author || item.source).replace(/[^\w-]+/g, '-')}-${item.id.split(':').pop()}`;
  const m = item.metrics;
  const started = item.publishedAt ? new Date(item.publishedAt) : null;
  const saved = isSaved(item.id);
  // a video ad whose playable file we never received (older library rows, expired CDN link)
  const videoMissing = item.type === 'video' && (!media.some((x) => x.type === 'video') || (cur?.type === 'video' && dead[idx]));
  const poster = cur ? (cur.type === 'video' ? cur.poster || item.thumbnail : cur.url) : item.thumbnail;

  const save = async () => {
    setSaving(true);
    try {
      push((await toggle(item)) ? t('save_ok') : t('removed'));
    } catch {
      push(t('err_generic'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Portal>
      <div className="viewer-back" onClick={onClose} role="dialog" aria-modal="true">
        <div className="viewer" onClick={(e) => e.stopPropagation()}>
          <button className="viewer-close" onClick={onClose} aria-label={t('close')}>
            <IconClose size={18} />
          </button>

          {/* ---- media stage ---- */}
          <div className="viewer-stage">
            {cur && cur.type === 'video' && !dead[idx] ? (
              <video
                key={`${idx}:${viaProxy[idx] ? 'p' : 'd'}`}
                src={src(idx, cur.url)}
                poster={cur.poster || item.thumbnail || undefined}
                controls
                autoPlay
                playsInline
                preload="metadata"
                onError={() => fail(idx)}
              />
            ) : cur && cur.type === 'image' && !dead[idx] ? (
              <img key={`${idx}:${viaProxy[idx] ? 'p' : 'd'}`} src={src(idx, cur.url)} alt="" referrerPolicy="no-referrer" onError={() => fail(idx)} />
            ) : poster && !(cur?.type === 'image' && dead[idx]) ? (
              <img src={poster} alt="" referrerPolicy="no-referrer" />
            ) : (
              <span className="media-fallback"><IconInbox size={28} /></span>
            )}
            {videoMissing && item.url ? (
              <a className="viewer-source-play" href={item.url} target="_blank" rel="noreferrer noopener">
                <span className="viewer-source-ico"><IconPlay size={26} /></span>
                <span>{t('viewer_play_source')}</span>
              </a>
            ) : null}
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
                  <span className="meta-chip">{(item.organic ?? item.source !== 'meta') ? t('kind_organic') : t('kind_paid')}</span>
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
              {cur && !dead[idx] ? (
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
              <button className={`abtn abtn-ghost${saved ? ' on' : ''}`} onClick={save} disabled={saving} aria-pressed={saved}>
                {saving ? <span className="bspin dim" /> : saved ? <IconBookmarkFilled size={15} /> : <IconBookmark size={15} />}
                {saved ? t('saved') : t('save_ad')}
              </button>
              {item.url ? (
                <a className="abtn abtn-ghost" href={item.url} target="_blank" rel="noreferrer noopener">
                  <IconExternal size={15} /> {t('open_source')}
                </a>
              ) : null}
            </div>
          </aside>
        </div>
      </div>
    </Portal>
  );
}
