// Analysis report (score ring, rubric bars, structure, objections, real facts)
// plus AnalysisModal — the dialog Spy, Ads and Saved open it in.
// Honesty rules: only platform numbers that actually exist are shown, and when the
// AI could not be reached the local heuristic is NOT dressed up as a scored report.
import React, { useEffect, useState } from 'react';
import { AnalysisResult, MediaItem, RemixResult, api, friendlyError } from '../api';
import { useLang } from '../i18n';
import { Portal, ScoreRing, shortNum, useScrollLock, useToast } from '../ui';
import { useSavedAds } from '../lib/savedAds';
import { PlatformTag } from '../lib/platforms';
import { IconAlert, IconBookmark, IconBookmarkFilled, IconClock, IconClose, IconCopy, IconWand, IconZap } from '../icons';

const RUBRIC_LABELS: Record<string, { en: string; ar: string }> = {
  hook_strength: { en: 'Hook strength', ar: 'قوة الهوك' },
  retention_structure: { en: 'Retention & structure', ar: 'البنية والاحتفاظ' },
  offer_clarity: { en: 'Offer clarity', ar: 'وضوح العرض' },
  emotional_pull: { en: 'Emotional pull', ar: 'الشد العاطفي' },
  proof_credibility: { en: 'Proof & credibility', ar: 'الإثبات والمصداقية' },
};

const pretty = (s: string) => (s || '').replace(/_/g, ' ').trim();

/** Remake this ad's structure for the user's own brand (server reads the saved brand). */
function RemixForBrand({ text }: { text: string }) {
  const { t, lang } = useLang();
  const [, push] = useToast();
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<RemixResult | null>(null);

  const go = async () => {
    setBusy(true);
    try {
      const brand = localStorage.getItem('adspyer_brand') ?? undefined;
      const r = await api.remix({ text, brand, lang });
      setOut(r.result);
    } catch (err) {
      push(t(friendlyError((err as Error & { code?: string }).code)));
    } finally {
      setBusy(false);
    }
  };

  const asText = out ? [out.hook, ...out.script.map(String), out.cta].filter(Boolean).join('\n\n') : '';

  return (
    <div className="remix-box">
      <div className="remix-box-head">
        <div style={{ minWidth: 0 }}>
          <h4>{t('remix_go')}</h4>
          <p>{t('remix_for_brand_hint')}</p>
        </div>
        <button className="abtn abtn-primary" onClick={go} disabled={busy}>
          {busy ? <span className="bspin" /> : <IconWand size={15} />}
          {busy ? t('analyzing') : out ? t('remix_again') : t('remix_go')}
        </button>
      </div>
      {out ? (
        <div className="remix-out">
          <p className="remix-hook" dir="auto">{out.hook}</p>
          <ol className="remix-beats">
            {out.script.map((b, i) => <li key={i} dir="auto">{String(b)}</li>)}
          </ol>
          {out.cta ? <div className="reco-box" dir="auto">{out.cta}</div> : null}
          {out.tips?.length ? <ul className="list-plain">{out.tips.map((x, i) => <li key={i}>{x}</li>)}</ul> : null}
          <div>
            <button
              className="abtn abtn-sm abtn-ghost"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(asText);
                } catch {
                  /* clipboard blocked — the draft below still lands */
                }
                localStorage.setItem('adspyer_draft_script', asText);
                push(t('remix_copied'));
              }}
            >
              <IconCopy size={14} /> {t('copy')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function AnalysisReport({
  result,
  savedIds,
  item,
  itemText,
  onSaved,
  onRetry,
  retrying = false,
  showRemix = false,
}: {
  result: AnalysisResult;
  savedIds?: Set<string>;
  /** the analysed creative — saving then files the whole ad (playable in Saved), not just the hook text */
  item?: MediaItem | null;
  itemText?: string;
  onSaved?: () => void;
  /** re-run the analysis (offered when the AI was unreachable) */
  onRetry?: () => void;
  retrying?: boolean;
  /** show the "remix for my brand" block (Script Lab has its own) */
  showRemix?: boolean;
}) {
  const { t, lang } = useLang();
  const isAI = result.judgedBy === 'nvidia_ai';

  const [, push] = useToast();
  const { isSaved, toggle } = useSavedAds();
  const [savedText, setSavedText] = useState(false);
  const [saving, setSaving] = useState(false);
  const saveHook = async () => {
    setSaving(true);
    try {
      if (item) {
        const now = await toggle(item, { text: result.hookText || itemText?.slice(0, 140), hookType: result.hookType });
        if (now) onSaved?.();
        else push(t('removed'));
      } else if (!savedText) {
        await api.savedAdd({
          text: result.hookText || itemText?.slice(0, 140) || '',
          hookType: result.hookType,
          source: 'analysis',
          author: '',
        });
        setSavedText(true);
        onSaved?.();
      }
    } catch (err) {
      push(t(friendlyError((err as Error & { code?: string }).code)));
    } finally {
      setSaving(false);
    }
  };

  const saved = item ? isSaved(item.id) : savedText || (savedIds ? savedIds.has(result.hookText) : false);

  // only numbers the platform really published — no wall of "unavailable"
  const realFacts = (
    [
      ['views', t('facts_views')],
      ['likes', t('facts_likes')],
      ['comments', t('facts_comments')],
      ['shares', t('facts_shares')],
      ['saves', t('facts_saves')],
      ['engagementRate', t('facts_er')],
    ] as const
  )
    .map(([key, label]) => ({ key, label, f: result.facts?.[key] }))
    .filter((x) => typeof x.f?.value === 'number' && (x.f.value as number) > 0);

  if (!isAI) {
    // The AI was unreachable: say so plainly, offer a retry, show nothing invented.
    return (
      <div className="report">
        <div className="ai-down">
          <span className="ai-down-ico"><IconAlert size={18} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p className="ai-down-title">{t('ai_down_title')}</p>
            <p className="ai-down-hint">{t('ai_down_hint')}</p>
          </div>
          {onRetry ? (
            <button className="abtn abtn-primary" onClick={onRetry} disabled={retrying}>
              {retrying ? <span className="bspin" /> : <IconZap size={15} />}
              {retrying ? t('analyzing') : t('retry')}
            </button>
          ) : null}
        </div>
        {result.transcript || result.visual ? <MediaReads result={result} /> : null}
        {showRemix && itemText ? <RemixForBrand text={itemText} /> : null}
      </div>
    );
  }

  return (
    <div className="report">
      <div className="report-head">
        <ScoreRing score={result.score} grade={result.grade} />
        <div style={{ display: 'grid', gap: 6, flex: 1, minWidth: 220 }}>
          <div className="chip-row">
            {result.contentType ? <span className="grade-chip" style={{ color: 'var(--awarn, var(--gold))' }}>{pretty(result.contentType)}</span> : null}
            {result.hookType ? <span className="grade-chip">{t('hook_label')}: {pretty(result.hookType)}</span> : null}
          </div>
          {result.hookOpener ? <div style={{ fontSize: 13.5, color: 'var(--text-dim)', lineHeight: 1.7 }}>{result.hookOpener}</div> : null}
          <div className="judge-note">{result.sourceNote || t('judgedBy_ai')}</div>
        </div>
      </div>

      {realFacts.length ? (
        <div className="facts-grid">
          {realFacts.map(({ key, label, f }) => (
            <div className="fact-cell" key={key} title={f?.sourceLabel ?? ''}>
              <div className="v">{key === 'engagementRate' ? `${(f!.value as number).toFixed(1)}%` : shortNum(f!.value as number)}</div>
              <div className="k">{label}</div>
            </div>
          ))}
        </div>
      ) : null}

      {result.recommendation ? <div className="reco-box">{result.recommendation}</div> : null}

      <div className="report-cols">
        <div className="card-soft">
          <h4 className="report-h">{t('breakdown')}</h4>
          <div style={{ display: 'grid', gap: 10 }}>
            {result.breakdown.map((b) => (
              <div className="bar-row" key={b.label}>
                <div className="bar-label">
                  <b>{RUBRIC_LABELS[b.label]?.[lang === 'ar' ? 'ar' : 'en'] ?? pretty(b.label)}</b>
                  <span>{b.value}/{b.max}</span>
                </div>
                <div className="bar"><i style={{ width: `${Math.max(0, Math.min(100, (b.value / Math.max(1, b.max)) * 100))}%` }} /></div>
                {b.note ? <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6 }}>{b.note}</div> : null}
              </div>
            ))}
          </div>
        </div>

        {result.structure.length ? (
          <div className="card-soft">
            <h4 className="report-h">{t('structure')}</h4>
            <div className="timeline">
              {result.structure.map((s, i) => (
                <div className="timeline-item" key={i}>
                  <span className="timeline-step">{s.step}</span>
                  <div style={{ fontSize: 13.5, color: 'var(--text-dim)', lineHeight: 1.7 }}>
                    <b style={{ color: 'var(--text)' }}>{s.label}</b> — {s.detail}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {result.pros.length ? (
          <div className="card-soft">
            <h4 className="report-h">{t('pros')}</h4>
            <ul className="list-plain">{result.pros.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </div>
        ) : null}
        {result.cons.length ? (
          <div className="card-soft">
            <h4 className="report-h">{t('cons')}</h4>
            <ul className="list-plain">{result.cons.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </div>
        ) : null}

        {result.whatToLearn?.length ? (
          <div className="card-soft">
            <h4 className="report-h">{t('whatToLearn')}</h4>
            <ul className="list-plain">{result.whatToLearn.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </div>
        ) : null}
        {result.howToCompete?.length ? (
          <div className="card-soft">
            <h4 className="report-h">{t('howToCompete')}</h4>
            <ul className="list-plain">{result.howToCompete.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </div>
        ) : null}
      </div>

      {result.signals?.length ? (
        <div className="card-soft">
          <h4 className="report-h">{t('signals')}</h4>
          <ul className="list-plain">{result.signals.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </div>
      ) : null}

      {result.objections?.length ? (
        <div>
          <h4 className="report-h">{t('objections')}</h4>
          <div style={{ display: 'grid', gap: 10 }}>
            {result.objections.map((o, i) => (
              <div className="obj-item" key={i}>
                <p className="obj-q">«{o.objection}»</p>
                {o.fix ? <p className="obj-a"><b>FIX →</b> {o.fix}</p> : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {result.transcript || result.visual ? <MediaReads result={result} /> : null}

      {result.rewriteHook ? (
        <div className="card-soft" style={{ background: 'var(--aaccent-soft, rgba(37,99,235,0.08))', borderColor: 'color-mix(in srgb, var(--aaccent, #2563eb) 30%, transparent)' }}>
          <h4 className="report-h">{t('rewriteHook')}</h4>
          <p style={{ margin: 0, lineHeight: 1.85, fontSize: 15, fontWeight: 600 }}>{result.rewriteHook}</p>
        </div>
      ) : null}

      {showRemix && itemText ? <RemixForBrand text={[itemText, result.visual ? `[visual] ${result.visual}` : ''].filter(Boolean).join('\n')} /> : null}

      {itemText ? (
        <div className="media-actions">
          <button className="abtn abtn-sm abtn-ghost" onClick={() => window.print()}>{t('print_report')}</button>
          <button className="abtn abtn-sm abtn-soft" onClick={saveHook} disabled={saving} aria-pressed={saved}>
            {saving ? <span className="bspin dim" /> : saved ? <IconBookmarkFilled size={14} /> : <IconBookmark size={14} />}
            {saved ? t('saved') : t('save')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function MediaReads({ result }: { result: AnalysisResult }) {
  const { t } = useLang();
  return (
    <div className="card-soft" style={{ display: 'grid', gap: 10 }}>
      {result.transcript ? (
        <div>
          <h4 className="report-h">{t('analysis_transcript')}</h4>
          <p style={{ margin: 0, lineHeight: 1.75, fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{result.transcript}</p>
        </div>
      ) : null}
      {result.visual ? (
        <div>
          <h4 className="report-h">{t('analysis_visual')}</h4>
          <p style={{ margin: 0, lineHeight: 1.75, fontSize: 13.5 }}>{result.visual}</p>
        </div>
      ) : null}
    </div>
  );
}

/** The analysis dialog: the ad it's about on top, the report scrolling under it. */
export function AnalysisModal({
  item,
  result,
  onClose,
  onRetry,
  retrying = false,
  onSaved,
}: {
  item?: MediaItem | null;
  result: AnalysisResult;
  onClose: () => void;
  onRetry?: () => void;
  retrying?: boolean;
  onSaved?: () => void;
}) {
  const { t } = useLang();
  useScrollLock();
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const text = item ? item.caption || item.title || item.hook || '' : '';
  const thumb = item?.thumbnail || item?.media?.find((m) => m.type === 'image')?.url || item?.media?.[0]?.poster;

  return (
    <Portal>
    <div className="amodal-back" onClick={onClose} role="dialog" aria-modal="true" aria-label={t('analysis_title')}>
      <div className="amodal" onClick={(e) => e.stopPropagation()}>
        <header className="amodal-head">
          {thumb ? <img className="amodal-thumb" src={thumb} alt="" referrerPolicy="no-referrer" /> : null}
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="amodal-title">
              {t('analysis_title')}
              {item ? <span className="amodal-author">@{(item.author || '').replace(/^@+/, '') || '—'}</span> : null}
            </div>
            {item ? (
              <div className="amodal-sub">
                <PlatformTag source={item.source} size={12} />
                {item.runningDays ? <span><IconClock size={12} /> {t('running_days', { n: String(item.runningDays) })}</span> : null}
                {text ? <span className="amodal-copy" dir="auto">{text}</span> : null}
              </div>
            ) : null}
          </div>
          <button className="amodal-close" onClick={onClose} aria-label={t('close')}>
            <IconClose size={18} />
          </button>
        </header>
        <div className="amodal-body">
          <AnalysisReport result={result} item={item} itemText={text || undefined} onRetry={onRetry} retrying={retrying} onSaved={onSaved} showRemix />
        </div>
      </div>
    </div>
    </Portal>
  );
}
