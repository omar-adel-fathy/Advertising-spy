// AdEmbed — the creatives the agent found, rendered INLINE in the chat:
// playable video, the frame, metrics, and a one-click "what's in it" reading
// (frame via vision + speech transcript). Paid ads and organic posts are
// grouped apart so the user always knows which is which.
import React, { useState } from 'react';
import { api, FoundAd } from '../api';
import { useLang } from '../i18n';
import { shortNum } from '../ui';
import { PlatformTag } from '../lib/platforms';
import { IconPlay, IconExternal, IconEye, IconHeart, IconComment, IconSpark, IconInbox } from '../icons';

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
  const [imgFailed, setImgFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [open, setOpen] = useState(Boolean(ad.why));
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const canPlay = ad.type === 'video' && Boolean(ad.videoUrl) && !videoFailed;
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
        thumbnail: ad.thumbnail, videoUrl: ad.videoUrl, type: ad.type, lang, platform: ad.platform, organic: ad.organic,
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
          <video src={ad.videoUrl} poster={ad.thumbnail || undefined} controls autoPlay playsInline {...({ referrerpolicy: "no-referrer" } as object)} onError={() => { setVideoFailed(true); setPlaying(false); }} />
        ) : (
          <>
            {ad.thumbnail && !imgFailed ? (
              <img src={ad.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgFailed(true)} />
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
        <span className="adcard-num">#{ad.n}</span>
        <span className="adcard-badge"><PlatformTag source={ad.platform} /></span>
        {ad.runningDays !== undefined && ad.runningDays >= 1 ? (
          <span className={`adcard-run${ad.runningDays >= 30 ? ' proven' : ''}`}>{t('agent_ad_running').replace('{d}', String(ad.runningDays))}</span>
        ) : null}
      </div>
      <div className="adcard-body">
        <div className="adcard-author">@{(ad.author || '').replace(/^@+/, '') || '—'}</div>
        <p className="adcard-text">{ad.hook || ad.caption || '—'}</p>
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
          {ad.url ? (
            <a className="save-btn" href={ad.url} target="_blank" rel="noreferrer noopener" aria-label={t('agent_ad_open')} title={t('agent_ad_open')}>
              <IconExternal size={14} />
            </a>
          ) : null}
        </div>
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
