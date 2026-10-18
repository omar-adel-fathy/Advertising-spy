// Script lab — paste text → analyze (rubric report) → optional remix.
// A focused writing workspace: the editor is the centerpiece.
import React, { useState } from 'react';
import { api, friendlyError, RemixResult } from '../../api';
import { useLang } from '../../i18n';
import { Modal, Spinner, useToast } from '../../ui';
import AnalysisReport from '../../components/AnalysisReport';
import { IconFlask, IconWand, IconZap } from '../../icons';

export default function ScriptLab() {
  const { t, lang } = useLang();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [remixBusy, setRemixBusy] = useState(false);
  const [report, setReport] = useState<Parameters<typeof AnalysisReport>[0]['result'] | null>(null);
  const [remix, setRemix] = useState<RemixResult | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [, push] = useToast();

  const go = async () => {
    if (text.trim().length < 20) return;
    setBusy(true);
    try {
      const r = await api.analyzeScript({ text, lang });
      setReport(r.result);
      setRemaining(r.remainingToday);
    } catch (err) {
      push(t(friendlyError((err as Error & { code?: string }).code)));
    } finally {
      setBusy(false);
    }
  };

  const doRemix = async () => {
    setRemixBusy(true);
    try {
      const brand = localStorage.getItem('adspyer_brand') ?? undefined;
      const r = await api.remix({ text, brand, lang });
      setRemix(r.result);
    } catch (err) {
      push(t(friendlyError((err as Error & { code?: string }).code)));
    } finally {
      setRemixBusy(false);
    }
  };

  const ready = text.trim().length >= 20;

  return (
    <div>
      <div className="page-head page-head-row">
        <div>
          <p className="page-eyebrow">{t('nav_script')}</p>
          <h1 className="page-title">{t('script_heading')}</h1>
          <p className="page-lede">{t('script_sub')}</p>
        </div>
        <span className="spacer" />
        {remaining !== null ? <span className="usage-chip">{t('remaining_today')}: <b>{remaining}</b></span> : null}
      </div>

      <div className="lab-workspace">
        <div className="panel lab-editor">
          <div className="lab-editor-head">
            <IconFlask size={16} style={{ color: 'var(--aaccent)' }} />
            <span className="sec-label" style={{ margin: 0 }}>{t('script_heading')}</span>
            <span className="spacer" />
            <span className={`char-count${ready ? ' ok' : ''}`}>{ready ? '✓ ' : ''}{text.trim().length}{ready ? '' : ` / 20`}</span>
          </div>
          <label className="afield">
            <textarea
              className="atextarea"
              dir="auto"
              placeholder={t('script_placeholder')}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label={t('script_heading')}
            />
          </label>
          <div className="lab-actions">
            <button className="abtn abtn-primary" disabled={busy || remixBusy || !ready} onClick={go}>
              {busy ? <span className="bspin" /> : <IconZap size={15} />}
              {t('script_go')}
            </button>
            <button className="abtn abtn-ghost" disabled={busy || remixBusy || text.trim().length < 10} onClick={doRemix}>
              {remixBusy ? <span className="bspin dim" /> : <IconWand size={15} />}
              {t('remix_go')}
            </button>
            {!ready && text.trim().length > 0 ? (
              <span style={{ alignSelf: 'center', fontSize: 12.5, color: 'var(--atext-faint)' }}>{t('script_min_hint')}</span>
            ) : null}
          </div>
          {busy ? <Spinner label={t('analyzing')} /> : null}
        </div>

        {report ? (
          <div className="panel">
            <AnalysisReport result={report} itemText={text} onRetry={go} retrying={busy} />
          </div>
        ) : null}
      </div>

      {remix ? (
        <Modal onClose={() => setRemix(null)}>
          <h2 className="page-title" style={{ fontSize: 19, marginBottom: 14 }}>
            <IconWand size={17} style={{ color: 'var(--aaccent)' }} /> {t('remix_go')}
          </h2>
          <div className="report">
            <div className="panel-sub">
              <h4 className="sec-label" style={{ margin: '0 0 6px' }}>HOOK</h4>
              <p style={{ margin: 0, fontWeight: 650, lineHeight: 1.8, fontSize: 15 }}>{remix.hook}</p>
            </div>
            <div>
              <h4 className="sec-label">{t('remix_beats')}</h4>
              <div className="timeline">
                {remix.script.map((b, i) => (
                  <div className="beat-row" key={i}>
                    <span className="beat-num">{i + 1}</span>
                    <div style={{ fontSize: 13.5, lineHeight: 1.8, color: 'var(--atext)' }}>{b}</div>
                  </div>
                ))}
              </div>
            </div>
            {remix.tips?.length ? (
              <div className="panel-sub">
                <h4 className="sec-label" style={{ margin: '0 0 8px' }}>{t('remix_tips')}</h4>
                <ul className="list-plain">{remix.tips.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
            ) : null}
            <div className="reco-box">{remix.cta}</div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="abtn abtn-primary"
                onClick={() => {
                  localStorage.setItem('adspyer_draft_script', remix.hook + '\n\n' + remix.script.map(String).join('\n\n'));
                  push(t('remix_copied'));
                }}
              >
                {t('save')}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
