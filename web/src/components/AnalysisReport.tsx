// Full AI analysis report view (score ring, rubric bars, structure, objections, facts)
import React from 'react';
import { AnalysisResult, api } from '../api';
import { useLang } from '../i18n';
import { ScoreRing, shortNum, useToast } from '../ui';
import { applyKit, kitFromAnalysis } from '../lib/brandKit';
import { IconBookmark, IconBookmarkFilled } from '../icons';

const UNAVAILABLE_A = 'غير متاح';

export function MetricChip({ label, value }: { label: string; value: string }) {
  return <span className="metric-pill">{label} <b>{value}</b></span>;
}

export function ApplyBar({ result, bottom = false }: { result: AnalysisResult; bottom?: boolean }) {
  const { t, lang } = useLang();
  const [, push] = useToast();
  return (
    <div className={`report-apply-bar${bottom ? ' bottom' : ''}`}>
      <span className="report-apply-hint">{t('apply_to_brand_hint')}</span>
      <button
        className="abtn abtn-primary"
        onClick={async () => {
          const patch = kitFromAnalysis(
            {
              hookText: result.hookText || undefined,
              recommendation: result.recommendation,
              rewriteHook: result.rewriteHook,
              hookOpener: result.hookOpener,
              hookType: result.hookType,
              contentType: result.contentType,
            },
            lang,
          );
          const current = await api.brandGet();
          await applyKit(patch, current.brand);
          push(t('apply_to_brand_ok'));
        }}
      >
        {t('apply_to_brand')}
      </button>
    </div>
  );
}

export default function AnalysisReport({
  result,
  savedIds,
  itemText,
  onSaved,
}: {
  result: AnalysisResult;
  savedIds?: Set<string>;
  itemText?: string;
  onSaved?: () => void;
}) {
  const { t } = useLang();

  const saveHook = async () => {
    await api.savedAdd({
      text: result.hookText || itemText?.slice(0, 140) || '',
      hookType: result.hookType,
      source: 'analysis',
      author: '',
    });
    onSaved?.();
  };

  const saved = savedIds ? savedIds.has(result.hookText) : false;

  return (
    <div className="report">
      <ApplyBar result={result} />
      <div className="report-head">
        <ScoreRing score={result.score} grade={result.grade} />
        <div style={{ display: 'grid', gap: 6 }}>
          <div className="chip-row">
            <span className="grade-chip" style={{ color: 'var(--awarn, var(--gold))' }}>{result.contentType}</span>
            <span className="grade-chip">HOOK: {result.hookType}</span>
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-dim)', lineHeight: 1.7 }}>{result.hookOpener}</div>
          <div className="judge-note">
            {result.judgedBy === 'nvidia_ai' ? t('judgedBy_ai') : t('judgedBy_heur')}
          </div>
        </div>
      </div>

      {result.facts && Object.keys(result.facts).length ? (
        <div className="facts-grid">
          {[
            ['views', t('facts_views')],
            ['likes', t('facts_likes')],
            ['comments', t('facts_comments')],
            ['shares', t('facts_shares')],
            ['saves', t('facts_saves')],
            ['engagementRate', t('facts_er')],
          ].map(([key, label]) => {
            const f = result.facts?.[key];
            const v = f?.value;
            const isNum = typeof v === 'number';
            return (
              <div className="fact-cell" key={key} title={f?.sourceLabel ?? ''}>
                <div className="v" style={{ color: isNum ? 'var(--text)' : 'var(--text-dim)' }}>
                  {isNum ? shortNum(v as number) : UNAVAILABLE_A}
                </div>
                <div className="k">{label}</div>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="card-soft">
        <h4 style={{ margin: '0 0 12px', fontSize: 14 }}>{t('breakdown')}</h4>
        <div style={{ display: 'grid', gap: 10 }}>
          {result.breakdown.map((b) => (
            <div className="bar-row" key={b.label}>
              <div className="bar-label">
                <b>{b.label}</b>
                <span>{b.value}/{b.max}</span>
              </div>
              <div className="bar"><i style={{ width: `${Math.max(0, Math.min(100, (b.value / Math.max(1, b.max)) * 100))}%` }} /></div>
              {b.note ? <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6 }}>{b.note}</div> : null}
            </div>
          ))}
        </div>
      </div>

      <div>
        <h4 style={{ margin: '0 0 10px', fontSize: 14 }}>{t('structure')}</h4>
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

      <div className="two-col" style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
        <div className="card-soft">
          <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>{t('pros')}</h4>
          <ul className="list-plain">{result.pros.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </div>
        <div className="card-soft">
          <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>{t('cons')}</h4>
          <ul className="list-plain">{result.cons.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </div>
      </div>

      {result.signals?.length ? (
        <div className="card-soft">
          <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>{t('signals')}</h4>
          <ul className="list-plain">{result.signals.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </div>
      ) : null}

      {result.objections?.length ? (
        <div>
          <h4 style={{ margin: '0 0 10px', fontSize: 14 }}>{t('objections')}</h4>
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

      <div className="two-col" style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
        {result.whatToLearn?.length ? (
          <div className="card-soft">
            <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>{t('whatToLearn')}</h4>
            <ul className="list-plain">{result.whatToLearn.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </div>
        ) : null}
        {result.howToCompete?.length ? (
          <div className="card-soft">
            <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>{t('howToCompete')}</h4>
            <ul className="list-plain">{result.howToCompete.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </div>
        ) : null}
      </div>

      {result.transcript || result.visual ? (
        <div className="card-soft" style={{ display: 'grid', gap: 10 }}>
          {result.transcript ? (
            <div>
              <h4 style={{ margin: '0 0 6px', fontSize: 14 }}>{t('analysis_transcript')}</h4>
              <p style={{ margin: 0, lineHeight: 1.75, fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{result.transcript}</p>
            </div>
          ) : null}
          {result.visual ? (
            <div>
              <h4 style={{ margin: '0 0 6px', fontSize: 14 }}>{t('analysis_visual')}</h4>
              <p style={{ margin: 0, lineHeight: 1.75, fontSize: 13.5 }}>{result.visual}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="reco-box">{result.recommendation}</div>

      {result.rewriteHook ? (
        <div className="card-soft" style={{ background: 'var(--aaccent-soft, rgba(37,99,235,0.08))', borderColor: 'color-mix(in srgb, var(--aaccent, #2563eb) 30%, transparent)' }}>
          <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>{t('rewriteHook')}</h4>
          <p style={{ margin: 0, lineHeight: 1.85, fontSize: 15, fontWeight: 600 }}>{result.rewriteHook}</p>
        </div>
      ) : null}

      {itemText ? (
        <div className="media-actions">
          <button className="abtn abtn-sm abtn-ghost" onClick={() => window.print()}>{t('print_report')}</button>
          <button className="abtn abtn-sm abtn-soft" onClick={saveHook}>
            {saved ? <IconBookmarkFilled size={14} /> : <IconBookmark size={14} />}
            {saved ? t('saved') : t('save')}
          </button>
        </div>
      ) : null}

      <ApplyBar result={result} bottom />
    </div>
  );
}
