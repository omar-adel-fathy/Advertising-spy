// Saved — the user's personal swipe file. Saves carry the whole creative, so
// each one shows its real media, opens full-screen (play / download) and can be
// analyzed again. Older text-only saves still render as quotes. Destructive
// removal goes through a confirmation dialog.
import React, { useEffect, useState } from 'react';
import { api, AnalysisResult, friendlyError, MediaItem, SavedHook } from '../../api';
import { useLang } from '../../i18n';
import { Modal, Spinner, useToast } from '../../ui';
import { PlatformTag } from '../../lib/platforms';
import { AnalysisModal } from '../../components/AnalysisReport';
import CreativeCard from '../../components/CreativeCard';
import AdViewer from '../../components/AdViewer';
import { forgetSaved } from '../../lib/savedAds';
import { IconBookmark, IconInbox, IconTrash } from '../../icons';

export default function Saved() {
  const { t, lang } = useLang();
  const [items, setItems] = useState<SavedHook[] | null>(null);
  const [confirm, setConfirm] = useState<SavedHook | null>(null);
  const [removing, setRemoving] = useState(false);
  const [viewer, setViewer] = useState<MediaItem | null>(null);
  const [analyzing, setAnalyzing] = useState<string | null>(null);
  const [report, setReport] = useState<{ item: MediaItem; result: AnalysisResult } | null>(null);
  const [, push] = useToast();

  const load = async () => {
    try {
      const r = await api.savedList();
      setItems(r.items);
    } catch {
      setItems([]);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const remove = async (s: SavedHook) => {
    setRemoving(true);
    try {
      await api.savedDelete(s.id);
      forgetSaved(s.id);
      setItems((prev) => (prev ?? []).filter((x) => x.id !== s.id));
      setConfirm(null);
      push(t('removed'));
    } catch {
      push(t('err_generic'));
    } finally {
      setRemoving(false);
    }
  };

  const analyze = async (item: MediaItem) => {
    if (analyzing) return;
    setAnalyzing(item.id);
    try {
      const r = await api.analyzeScript({ text: item.caption || item.title, lang, item });
      setViewer(null);
      setReport({ item, result: r.result });
    } catch (err) {
      const e = err as Error & { code?: string };
      push(e.name === 'TimeoutError' || e.name === 'AbortError' ? t('analysis_timeout') : t(friendlyError(e.code)));
    } finally {
      setAnalyzing(null);
    }
  };

  if (items === null) return <Spinner label={t('loading')} />;

  const rich = items.filter((s) => s.item);
  const textOnly = items.filter((s) => !s.item);

  return (
    <div>
      <div className="page-head page-head-row">
        <div>
          <p className="page-eyebrow">{t('nav_saved')}</p>
          <h1 className="page-title">{t('saved_heading')}</h1>
          {items.length ? <p className="page-lede">{t('saved_sub', { n: String(items.length) })}</p> : null}
        </div>
      </div>

      {rich.length ? (
        <div className="creative-grid" style={{ marginBottom: textOnly.length ? 22 : 0 }}>
          {rich.map((s) => {
            const it = s.item as MediaItem;
            return (
              <CreativeCard
                key={s.id}
                item={it}
                saved
                onSave={() => setConfirm(s)}
                onOpen={() => setViewer(it)}
                onAnalyze={() => analyze(it)}
                analyzing={analyzing === it.id}
                runningLabel={it.runningDays ? t('running_days', { n: String(it.runningDays) }) : undefined}
                analyzingLabel={t('analyzing')}
                analyzeLabel={t('analyze')}
                openLabel={t('open_source')}
                saveLabel={t('remove')}
              />
            );
          })}
        </div>
      ) : null}

      {textOnly.length ? (
        <div className="saved-list">
          {textOnly.map((s) => (
            <div className="saved-row" key={s.id}>
              <span className="state-ico" style={{ width: 38, height: 38, borderRadius: 11, flexShrink: 0 }}>
                <IconBookmark size={17} />
              </span>
              <div className="saved-quote">
                <p className="saved-text">{s.text}</p>
                <div className="saved-meta">
                  <span className="meta-chip">
                    {s.hookType || 'hook'}
                  </span>
                  {s.author ? <span>@{s.author}</span> : null}
                  <PlatformTag source={s.source} size={12} />
                  {s.savedAt ? (
                    <span>· {new Date(s.savedAt).toLocaleDateString()}</span>
                  ) : null}
                  {s.source ? <span className="saved-legacy">· {t('saved_text_only')}</span> : null}
                </div>
              </div>
              <button className="save-btn" onClick={() => setConfirm(s)} aria-label={t('remove')} title={t('remove')}>
                <IconTrash size={15} />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {!items.length ? (
        <div className="state-panel">
          <span className="state-ico"><IconInbox size={21} /></span>
          <p className="state-title">{t('empty_saved')}</p>
          <div className="state-actions">
            <a className="abtn abtn-primary" href="/app/spy">{t('nav_spy')}</a>
          </div>
        </div>
      ) : null}

      {viewer ? (
        <AdViewer
          item={viewer}
          onClose={() => {
            setViewer(null);
            void load(); // the viewer can un-save the ad
          }}
          onAnalyze={() => analyze(viewer)}
          analyzing={analyzing === viewer.id}
        />
      ) : null}

      {report ? (
        <AnalysisModal
          key={report.item.id}
          item={report.item}
          result={report.result}
          onClose={() => setReport(null)}
          onRetry={() => analyze(report.item)}
          retrying={analyzing === report.item.id}
          onSaved={() => push(t('save_ok'))}
        />
      ) : null}

      {confirm ? (
        <Modal onClose={() => setConfirm(null)}>
          <h2 className="page-title" style={{ fontSize: 19, marginBottom: 8 }}>{t('remove_confirm_title')}</h2>
          <p style={{ margin: '0 0 6px', color: 'var(--atext-dim)', fontSize: 13.5, lineHeight: 1.7 }}>{t('remove_confirm_hint')}</p>
          <p className="saved-text" style={{ margin: '0 0 18px', padding: '12px 14px', border: '1px solid var(--aborder)', borderRadius: 10, background: 'var(--abg-soft)' }}>
            {confirm.text}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button className="abtn abtn-ghost" onClick={() => setConfirm(null)} disabled={removing}>{t('cancel')}</button>
            <button className="abtn abtn-danger-ghost" onClick={() => remove(confirm)} disabled={removing}>
              {removing ? <span className="bspin dim" /> : <IconTrash size={15} />}
              {t('remove')}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
