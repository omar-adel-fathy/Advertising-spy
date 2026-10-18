// Saved — the user's personal hook library. Real persistence via the account
// API; destructive removal goes through a confirmation dialog.
import React, { useEffect, useState } from 'react';
import { api, SavedHook } from '../../api';
import { useLang } from '../../i18n';
import { Modal, Spinner, useToast } from '../../ui';
import { PlatformTag } from '../../lib/platforms';
import { IconBookmark, IconInbox, IconTrash } from '../../icons';

export default function Saved() {
  const { t } = useLang();
  const [items, setItems] = useState<SavedHook[] | null>(null);
  const [confirm, setConfirm] = useState<SavedHook | null>(null);
  const [removing, setRemoving] = useState(false);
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
      setItems((prev) => (prev ?? []).filter((x) => x.id !== s.id));
      setConfirm(null);
      push(t('save_ok'));
    } catch {
      push(t('err_generic'));
    } finally {
      setRemoving(false);
    }
  };

  if (items === null) return <Spinner label={t('loading')} />;

  return (
    <div>
      <div className="page-head page-head-row">
        <div>
          <p className="page-eyebrow">{t('nav_saved')}</p>
          <h1 className="page-title">{t('saved_heading')}</h1>
          {items.length ? <p className="page-lede">{t('saved_sub', { n: String(items.length) })}</p> : null}
        </div>
      </div>

      {items.length ? (
        <div className="saved-list">
          {items.map((s) => (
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
                </div>
              </div>
              <button className="save-btn" onClick={() => setConfirm(s)} aria-label={t('remove')} title={t('remove')}>
                <IconTrash size={15} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="state-panel">
          <span className="state-ico"><IconInbox size={21} /></span>
          <p className="state-title">{t('empty_saved')}</p>
          <div className="state-actions">
            <a className="abtn abtn-primary" href="/app/spy">{t('nav_spy')}</a>
          </div>
        </div>
      )}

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
