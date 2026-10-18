// AdEmbed — the creatives the agent found, rendered INLINE in the chat:
// playable video, the frame, metrics, and a one-click "what's in it" reading
// (frame via vision + speech transcript). Paid ads and organic posts are
// grouped apart so the user always knows which is which.
import React, { useState } from 'react';
import { api, FoundAd } from '../api';
import { useLang } from '../i18n';
import { shortNum, useToast } from '../ui';
import { PlatformTag } from '../lib/platforms';
import { foundToItem, useSavedAds } from '../lib/savedAds';
import AdViewer from './AdViewer';
import {
  IconPlay, IconExternal, IconEye, IconHeart, IconComment, IconSpark, IconInbox,
  IconBookmark, IconBookmarkFilled, IconExpand,
} from '../icons';

const FIRST_SHOWN = 6;

export default function AdEmbeds({ ads, onPatch }: { ads: FoundAd[]; onPatch?: (n: number, patch: Partial<FoundAd>) => void }) {
  const { t } = useLang();
  const [all, setAll] = useState<Record<string, boolean>>({});
  const groups: { key: 'paid' | 'organic'; items: FoundAd[] }[] = [
    { key: 'paid', items: ads.filter((a) => !a.organic) },
    { key: 'organic', items: ads.filter((a) => a.organic) },
  ];
  return (
    <div className="adembed-wrap">
      {groups
        .filter((g) => g.items.length)
        .map((g) => {
          const shown = all[g.key] ? g.items : g.items.slice(0, FIRST_SHOWN);
          return (
            <section key={g.key} className="adembed-group">
              <h4 className="adembed-title">
                {g.key === 'paid' ? t('agent_ads_paid') : t('agent_ads_organic')} <span>{g.items.length}</span>
              </h4>
              <div className="adembed-grid">
                {shown.map((a) => (
                  <AdCard key={`${a.id}-${a.n}`} ad={a} onPatch={onPatch} />
                ))}
              </div>
              {g.items.length > FIRST_SHOWN && !all[g.key] ? (
                <button type="button" className="abtn abtn-sm abtn-ghost adembed-more" onClick={() => setAll((p) => ({ ...p, [g.key]: true }))}>
                  {t('agent_ads_more').replace('{n}', String(g.items.length - FIRST_SHOWN))}
                </button>
              ) : null}
            </section>
          );
        })}
    </div>
  );
}

function AdCard({ ad, onPatch }: { ad: FoundAd; onPatch?: (n: number, patch: Partial<FoundAd>) => void }) {
  const { t, lang } = useLang();
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState(0);
  const [startAt, setStartAt] = useState(0);
  const [framesOpen, setFramesOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [open, setOpen] = useState(Boolean(ad.why));
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [viewing, setViewing] = useState(false);
  const [, push] = useToast();
  const { isSaved, toggle } = useSavedAds();
  const saved = isSaved(ad.id);
  const save = async () => {
    try {
      push((await toggle(foundToItem(ad), { text: ad.hook })) ? t('save_ok') : t('removed'));
    } catch {
      push(t('err_generic'));
    }
  };

  // every creative file of the ad/post (carousel cards, extra videos); falls back to the single main one
  const slides: { type: 'video' | 'image'; url: string; poster?: string }[] = ad.media?.length
    ? ad.media
    : [{ type: ad.type, url: ad.type === 'video' ? ad.videoUrl ?? '' : ad.thumbnail, poster: ad.thumbnail }];
  const cur = slides[Math.min(active, slides.length - 1)];
  const curPoster = cur.type === 'video' ? cur.poster || ad.thumbnail : cur.url || ad.thumbnail;
  const canPlay = cur.type === 'video' && Boolean(cur.url) && !videoFailed;
  const pickSlide = (i: number) => {
    setActive(i);
    setPlaying(false);
    setStartAt(0);
    setFramesOpen(false);
    setVideoFailed(false);
    setImgFailed(false);
  };
  const inspected = Boolean(ad.why);

  const inspect = async () => {
    if (inspected) {
      setOpen((v) => !v);
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const r = await api.agentInspect({
        thumbnail: ad.thumbnail, videoUrl: ad.videoUrl ?? slides.find((x) => x.type === 'video')?.url, frames: slides.map((x) => (x.type === 'image' ? x.url : x.poster ?? '')).filter(Boolean).slice(0, 3), type: ad.type, lang, platform: ad.platform, organic: ad.organic,
        author: ad.author, hook: ad.hook, caption: ad.caption, visual: ad.visual, transcript: ad.transcript,
        runningDays: ad.runningDays, views: ad.views, likes: ad.likes,
      });
      onPatch?.(ad.n, { visual: r.visual, transcript: r.transcript, why: r.why, beats: r.beats, genPrompt: r.genPrompt });
      setOpen(true);
    } catch (e) {
      const code = (e as Error & { code?: string }).code;
      setErr(code === 'INSPECT_LIMIT' ? t('agent_ad_limit') : t('agent_ad_unreadable'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="adcard">
      <div className="adcard-media">
        {playing && canPlay ? (
          <video
            src={cur.url}
            poster={curPoster || undefined}
            controls
            autoPlay
            playsInline
            {...({ referrerpolicy: 'no-referrer' } as object)}
            onLoadedMetadata={(e) => { if (startAt > 0) e.currentTarget.currentTime = startAt; }}
            onError={() => { setVideoFailed(true); setPlaying(false); }}
          />
        ) : (
          <>
            {curPoster && !imgFailed ? (
              <img src={curPoster} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgFailed(true)} />
            ) : (
              <span className="media-fallback"><IconInbox size={22} /></span>
            )}
            {canPlay ? (
              <button type="button" className="adcard-play" onClick={() => setPlaying(true)} aria-label={t('agent_ad_play')}>
                <IconPlay size={22} />
              </button>
            ) : ad.url ? (
              <a className="adcard-play" href={ad.url} target="_blank" rel="noreferrer noopener" aria-label={t('agent_ad_open')}>
                <IconExternal size={20} />
              </a>
            ) : null}
          </>
        )}
        {slides.length > 1 ? <span className="adcard-count">{active + 1}/{slides.length}</span> : null}
        <span className="adcard-num">#{ad.n}</span>
        <span className="adcard-badge"><PlatformTag source={ad.platform} /></span>
        {ad.runningDays !== undefined && ad.runningDays >= 1 ? (
          <span className={`adcard-run${ad.runningDays >= 30 ? ' proven' : ''}`}>{t('agent_ad_running').replace('{d}', String(ad.runningDays))}</span>
        ) : null}
      </div>
      {slides.length > 1 ? (
        <div className="adcard-gallery">
          {slides.map((x, i) => (
            <button key={i} type="button" className={`adcard-thumb${i === active ? ' on' : ''}`} onClick={() => pickSlide(i)} aria-label={`${i + 1}`}>
              {(x.type === 'image' ? x.url : x.poster) ? <img src={x.type === 'image' ? x.url : x.poster} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <IconInbox size={14} />}
              {x.type === 'video' ? <span className="adcard-thumb-play"><IconPlay size={10} /></span> : null}
            </button>
          ))}
        </div>
      ) : null}
      {canPlay ? (
        <div className="adcard-framebar">
          <button type="button" className="abtn abtn-sm abtn-ghost" onClick={() => setFramesOpen((v) => !v)}>
            {framesOpen ? t('agent_ad_frames_hide') : t('agent_ad_frames')}
          </button>
          {framesOpen ? <FrameStrip src={cur.url} onPick={(sec) => { setStartAt(sec); setPlaying(true); }} /> : null}
        </div>
      ) : null}
      <div className="adcard-body">
        <div className="adcard-author">@{(ad.author || '').replace(/^@+/, '') || '—'}</div>
        <p className={`adcard-text${open ? ' full' : ''}`}>{ad.caption || ad.hook || '—'}</p>
        {ad.cta || ad.link ? (
          <p className="adcard-cta">
            {ad.cta ? <span className="adcard-cta-btn">{ad.cta}</span> : null}
            {ad.link ? <a href={ad.link} target="_blank" rel="noreferrer noopener" dir="ltr">{ad.link.replace(/^https?:\/\//, '').slice(0, 40)}</a> : null}
          </p>
        ) : null}
        {ad.views || ad.likes || ad.comments ? (
          <div className="creative-metrics">
            {ad.views ? <span className="m"><IconEye size={12} /> {shortNum(ad.views)}</span> : null}
            {ad.likes ? <span className="m"><IconHeart size={12} /> {shortNum(ad.likes)}</span> : null}
            {ad.comments ? <span className="m"><IconComment size={12} /> {shortNum(ad.comments)}</span> : null}
          </div>
        ) : null}
        <div className="adcard-actions">
          <button type="button" className="abtn abtn-sm abtn-ghost" disabled={busy} onClick={inspect}>
            {busy ? <span className="bspin dim" /> : <IconSpark size={13} />}
            {busy ? t('agent_ad_reading') : inspected ? t('agent_ad_details') : t('agent_ad_inspect')}
          </button>
          <span className="spacer" />
          <button type="button" className="save-btn" onClick={() => setViewing(true)} aria-label={t('card_view')} title={t('card_view')}>
            <IconExpand size={14} />
          </button>
          {ad.url ? (
            <a className="save-btn" href={ad.url} target="_blank" rel="noreferrer noopener" aria-label={t('agent_ad_open')} title={t('agent_ad_open')}>
              <IconExternal size={14} />
            </a>
          ) : null}
          <button
            type="button"
            className={`save-btn${saved ? ' saved' : ''}`}
            onClick={save}
            aria-pressed={saved}
            aria-label={t('save_ad')}
            title={saved ? t('saved') : t('save_ad')}
          >
            {saved ? <IconBookmarkFilled size={14} /> : <IconBookmark size={14} />}
          </button>
        </div>
        {viewing ? <AdViewer item={foundToItem(ad)} onClose={() => setViewing(false)} /> : null}
        {err ? <p className="adcard-err">{err}</p> : null}
        {open && (inspected || ad.visual || ad.transcript) ? (
          <div className="adcard-read">
            {ad.transcript ? <p><b>{t('agent_ad_speech')}</b> “{ad.transcript}”</p> : null}
            {ad.visual ? <p><b>{t('agent_ad_frame')}</b> {ad.visual}</p> : null}
            {ad.why ? <p><b>{t('agent_ad_why')}</b> {ad.why}</p> : null}
            {ad.beats?.length ? (
              <div>
                <b>{t('agent_ad_beats')}</b>
                <ol className="adcard-beats">{ad.beats.map((x, i) => <li key={i}>{x}</li>)}</ol>
              </div>
            ) : null}
            {ad.genPrompt ? (
              <div className="adcard-prompt">
                <b>{t('agent_ad_prompt')}</b>
                <p dir="ltr">{ad.genPrompt}</p>
                <button
                  type="button"
                  className="abtn abtn-sm abtn-ghost"
                  onClick={() => {
                    void navigator.clipboard.writeText(ad.genPrompt ?? '').then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    });
                  }}
                >
                  {copied ? t('saved') : t('agent_btn_copy')}
                </button>
              </div>
            ) : null}
            {!inspected ? <p className="adcard-err">{t('agent_ad_nowhy')}</p> : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

/** Real frames of the video, no extraction server needed: each tile is a paused <video> seeked to a moment. */
function FrameStrip({ src, onPick }: { src: string; onPick: (sec: number) => void }) {
  const N = 6;
  const [dur, setDur] = useState(0);
  return (
    <div className="adcard-frames">
      {Array.from({ length: N }, (_, i) => (
        <button
          key={i}
          type="button"
          className="adcard-frame"
          disabled={!dur}
          onClick={() => onPick(Math.max(0, (dur * (i + 0.5)) / N))}
          aria-label={`${Math.round(((i + 0.5) / N) * 100)}%`}
        >
          <video
            src={src}
            muted
            playsInline
            preload="metadata"
            {...({ referrerpolicy: 'no-referrer' } as object)}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (v.duration && Number.isFinite(v.duration)) {
                setDur(v.duration);
                v.currentTime = (v.duration * (i + 0.5)) / N;
              }
            }}
          />
          <span>{dur ? `${((dur * (i + 0.5)) / N).toFixed(1)}s` : '…'}</span>
        </button>
      ))}
    </div>
  );
}
