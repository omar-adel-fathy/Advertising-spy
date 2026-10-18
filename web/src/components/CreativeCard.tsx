// CreativeCard — one advertising creative in a research grid.
// Shared by Spy results and the Ads feed so both surfaces scan identically.
import React, { useState } from 'react';
import { MediaItem } from '../api';
import { useLang } from '../i18n';
import { shortNum } from '../ui';
import { PlatformTag } from '../lib/platforms';
import {
  IconExternal, IconBookmark, IconBookmarkFilled, IconEye, IconHeart,
  IconComment, IconShare, IconInbox, IconZap, IconClock, IconPlay, IconExpand,
} from '../icons';

interface Props {
  item: MediaItem;
  saved?: boolean;
  inReview?: boolean;
  labelReview?: string;
  onSave?: () => void;
  onAnalyze?: () => void;
  /** opens the full-screen viewer; without it the media links out to the source */
  onOpen?: () => void;
  /** e.g. "Active 12 days" — Meta ads have no public metrics, longevity is the signal */
  runningLabel?: string;
  analyzing?: boolean;
  analyzingLabel: string;
  analyzeLabel: string;
  openLabel: string;
  saveLabel: string;
}

export default function CreativeCard({
  item, saved = false, inReview = false, labelReview = '', onSave, onAnalyze, onOpen, runningLabel, analyzing = false,
  analyzingLabel, analyzeLabel, openLabel, saveLabel,
}: Props) {
  const { t } = useLang();
  const [imgFailed, setImgFailed] = useState(false);
  // hovering a video card plays a silent preview right in the grid
  const [hover, setHover] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const showImg = item.thumbnail && !imgFailed;
  const isVideo = item.type === 'video';
  const previewUrl = item.videoUrl || item.media?.find((m) => m.type === 'video')?.url;
  const media = (
    <>
      {showImg ? (
        <img src={item.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgFailed(true)} />
      ) : (
        <span className="media-fallback"><IconInbox size={22} /></span>
      )}
      {hover && previewUrl && !previewFailed ? (
        <video className="creative-preview" src={previewUrl} muted autoPlay loop playsInline preload="none" onError={() => setPreviewFailed(true)} />
      ) : null}
      <span className="creative-badge"><PlatformTag source={item.source} /></span>
      {inReview ? <span className="creative-inreview">{labelReview}</span> : null}
      {onOpen ? (
        <span className={`creative-open${isVideo ? ' is-video' : ''}`} aria-hidden="true">
          {isVideo ? <IconPlay size={22} /> : <IconExpand size={18} />}
        </span>
      ) : isVideo ? (
        <span className="creative-kind" title={item.type}><IconPlay size={14} /></span>
      ) : null}
      {item.media && item.media.length > 1 ? <span className="creative-count">1/{item.media.length}</span> : null}
    </>
  );

  return (
    <article className="creative">
      {onOpen ? (
        <button
          type="button"
          className="creative-media"
          onClick={onOpen}
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          aria-label={isVideo ? t('card_play') : t('card_view')}
          title={isVideo ? t('card_play') : t('card_view')}
        >
          {media}
        </button>
      ) : item.url ? (
        <a className="creative-media" href={item.url} target="_blank" rel="noreferrer noopener" aria-label={item.title || item.hook || openLabel}>
          {media}
        </a>
      ) : (
        <div className="creative-media">{media}</div>
      )}
      <div className="creative-body">
        <div className="creative-author">
          <PlatformTag source={item.source} />
          <span className="a-handle">@{(item.author || '').replace(/^@+/, '') || '—'}</span>
          {item.niche ? <span style={{ color: 'var(--atext-faint)' }}>· {item.niche}</span> : null}
        </div>
        <p className="creative-text">{item.title || item.hook || item.caption || '—'}</p>
        <div className="creative-metrics">
          {/* only real numbers — Meta's Ad Library publishes no views/likes, so no fake zeros */}
          {runningLabel ? <span className="m m-strong"><IconClock size={13} /> {runningLabel}</span> : null}
          {item.metrics.views > 0 ? <span className="m"><IconEye size={13} /> {shortNum(item.metrics.views)}</span> : null}
          {item.metrics.likes > 0 ? <span className="m"><IconHeart size={13} /> {shortNum(item.metrics.likes)}</span> : null}
          {item.metrics.comments > 0 ? <span className="m"><IconComment size={13} /> {shortNum(item.metrics.comments)}</span> : null}
          {item.metrics.shares > 0 ? <span className="m"><IconShare size={13} /> {shortNum(item.metrics.shares)}</span> : null}
          {item.cta ? <span className="m">{item.cta}</span> : null}
        </div>
        <div className="creative-actions">
          {onAnalyze ? (
            <button className="abtn abtn-sm abtn-primary" disabled={analyzing} onClick={onAnalyze}>
              {analyzing ? <span className="bspin" /> : <IconZap size={14} />}
              {analyzing ? analyzingLabel : analyzeLabel}
            </button>
          ) : null}
          {item.url ? (
            <a className="save-btn" href={item.url} target="_blank" rel="noreferrer noopener" aria-label={openLabel} title={openLabel}>
              <IconExternal size={15} />
            </a>
          ) : null}
          <span className="spacer" />
          {onSave ? (
            <button
              className={`save-btn${saved ? ' saved' : ''}`}
              onClick={onSave}
              aria-label={saveLabel}
              aria-pressed={saved}
              title={saveLabel}
            >
              {saved ? <IconBookmarkFilled size={15} /> : <IconBookmark size={15} />}
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
