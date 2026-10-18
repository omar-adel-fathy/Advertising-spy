// /admin — secret admin console gated by ADMIN_USER/ADMIN_PASSWORD credentials.
// Panes: listings moderation, users, activity log, private Apify key pool.
import React, { useEffect, useState } from 'react';
import { api, AdminListing } from '../api';
import { useLang } from '../i18n';
import { Footer, LogoMark, Spinner, useToast } from '../ui';

const STATUSES = ['pending', 'approved', 'featured', 'rejected'] as const;
const PANES = ['listings', 'users', 'audit'] as const;

type PoolData = Awaited<ReturnType<typeof api.adminPool>>;
type KeysData = Awaited<ReturnType<typeof api.apifyKeys>>;

export default function Admin() {
  const { t, lang, setLang } = useLang();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [pane, setPane] = useState<(typeof PANES)[number]>('listings');
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('pending');
  const [listings, setListings] = useState<AdminListing[] | null>(null);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof api.adminStats>> | null>(null);
  const [pool, setPool] = useState<PoolData | null>(null);
  const [keyPool, setKeyPool] = useState<KeysData | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [users, setUsers] = useState<Awaited<ReturnType<typeof api.adminUsers>>['items'] | null>(null);
  const [audit, setAudit] = useState<Awaited<ReturnType<typeof api.adminAudit>>['items'] | null>(null);
  const [, push] = useToast();

  useEffect(() => {
    api.adminCheck().then((r) => setAuthed(r.admin)).catch(() => setAuthed(false));
  }, []);

  const load = React.useCallback(async () => {
    setListings(null);
    try {
      const [l, s, p, k] = await Promise.all([api.adminListings(status), api.adminStats(), api.adminPool(), api.apifyKeys()]);
      setListings(l.items as AdminListing[]);
      setStats(s);
      setPool(p);
      setKeyPool(k);
    } catch {
      push(t('err_generic'));
      setListings([]);
    }
  }, [status]);

  useEffect(() => {
    if (authed) load();
  }, [authed, load]);

  // users / activity load lazily on first open
  useEffect(() => {
    if (!authed) return;
    if (pane === 'users' && users === null) {
      api.adminUsers().then((r) => setUsers(r.items)).catch(() => setUsers([]));
    }
    if (pane === 'audit' && audit === null) {
      api.adminAudit().then((r) => setAudit(r.items)).catch(() => setAudit([]));
    }
  }, [authed, pane, users, audit]);

  if (authed === null) return <div className="center-page"><Spinner /></div>;

  if (!authed) {
    return (
      <div>
        <div className="container topbar">
          <span className="logo"><LogoMark size={26} /> AdSpyer · {t('admin_title')}</span>
          <span className="spacer" />
          <button className="lang-btn" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'EN' : 'عربي'}</button>
        </div>
        <div className="auth-wrap" style={{ marginTop: 40 }}>
          <form
            className="card auth-card"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await api.adminLogin({ user, password });
                setAuthed(true);
              } catch {
                push(t('err_bad_credentials'));
              } finally {
                setBusy(false);
              }
            }}
          >
            <h1 style={{ fontSize: 20 }}>🔐 {t('admin_title')}</h1>
            <div className="stack" style={{ marginTop: 14 }}>
              <label className="field">{t('admin_user')}
                <input className="input" value={user} onChange={(e) => setUser(e.target.value)} dir="ltr" autoComplete="off" />
              </label>
              <label className="field">{t('admin_pass')}
                <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
              </label>
              <button className="btn btn-primary" disabled={busy}>{busy ? '…' : t('admin_login')}</button>
            </div>
          </form>
        </div>
        <Footer />
      </div>
    );
  }

  const decide = async (id: string, decision: string) => {
    await api.adminDecide(id, decision);
    setListings((prev) => (prev ?? []).filter((x) => x.id !== id));
    load();
  };

  const addKeys = async () => {
    const keys = keyInput.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    if (!keys.length) return;
    setBusy(true);
    try {
      const r = await api.apifyKeysAdd(keys);
      setKeyInput('');
      push(`${t('save_ok')} (${r.total})`);
      await load();
    } catch {
      push(t('err_generic'));
    } finally {
      setBusy(false);
    }
  };

  const removeKey = async (masked: string) => {
    try {
      await api.apifyKeyRemove(masked);
      await load();
    } catch {
      push(t('err_generic'));
    }
  };

  const resetKeys = async () => {
    try {
      await api.apifyKeysReset();
      push(t('save_ok'));
      await load();
    } catch {
      push(t('err_generic'));
    }
  };

  return (
    <div>
      <div className="container topbar">
        <span className="logo"><LogoMark size={26} /> AdSpyer · {t('admin_title')}</span>
        <span className="spacer" />
        <button className="lang-btn" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'EN' : 'عربي'}</button>
        <button className="btn btn-ghost btn-sm" onClick={async () => { await api.adminLogout(); setAuthed(false); }}>{t('logout')}</button>
      </div>

      <div className="container" style={{ paddingBottom: 60 }}>
        {/* stats */}
        {stats ? (
          <div className="card-soft stats-grid" style={{ marginBottom: 20 }}>
            <div><div className="stat-num">{stats.users}</div><div className="stat-label">{t('admin_tab_users')}</div></div>
            <div><div className="stat-num" style={{ color: 'var(--gold)' }}>{stats.listings.pending}</div><div className="stat-label">{t('admin_pending')}</div></div>
            <div><div className="stat-num" style={{ color: 'var(--teal)' }}>{stats.listings.approved}</div><div className="stat-label">{t('admin_approved')}</div></div>
            <div><div className="stat-num">★ {stats.listings.featured}</div><div className="stat-label">{t('admin_featured')}</div></div>
            <div><div className="stat-num">{stats.savedHooks}</div><div className="stat-label">{t('nav_saved')}</div></div>
          </div>
        ) : null}

        {/* private Apify key pool — managed from here, shown masked only */}
        <div className="card-soft" style={{ marginBottom: 20 }}>
          <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>🔑 {t('admin_keys_add')}</h4>
          <p style={{ margin: '0 0 12px', color: 'var(--text-dim)', fontSize: 12.5, lineHeight: 1.7 }}>{t('admin_keys_add_hint')}</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: keyPool?.managed.total ? 14 : 0 }}>
            <textarea
              className="input"
              style={{ flex: 1, minWidth: 240, minHeight: 64, resize: 'vertical' }}
              dir="ltr"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="apify_api_XXXXXXXX…"
            />
            <button className="btn btn-primary btn-sm" disabled={busy || !keyInput.trim()} onClick={addKeys} style={{ alignSelf: 'flex-start' }}>
              {t('admin_keys_add_go')}
            </button>
          </div>
          {keyPool ? (
            <>
              {keyPool.managed.total ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  {keyPool.managed.perKey.map((k) => (
                    <div className="pool-row" key={k.masked} style={{ borderBottom: 'none' }}>
                      <span className="pool-dot" style={{ background: k.disabled ? 'var(--danger)' : 'var(--teal)' }} />
                      <strong dir="ltr" style={{ fontSize: 13 }}>{k.masked}</strong>
                      <span className="spacer" />
                      <span style={{ fontSize: 12 }}>
                        {t('admin_keys_used')}: {k.usedToday} · {t('admin_keys_runs')}: {k.runsTotal} ·{' '}
                        {k.usageUsd == null ? (
                          <span style={{ color: 'var(--text-dim)' }}>{t('admin_keys_spend')}: —</span>
                        ) : (
                          <b style={{ color: k.overBudget ? 'var(--danger)' : 'var(--teal)' }} dir="ltr" title={`${(k.usageUsd * 100).toFixed(1)}% of the $${keyPool.managed.budgetUsdPerKey.toFixed(2)} monthly free credit`}>
                            {t('admin_keys_spend')}: ${k.usageUsd.toFixed(2)}/${keyPool.managed.budgetUsdPerKey.toFixed(2)}
                          </b>
                        )}{' '}
                        {k.disabled ? <b style={{ color: 'var(--danger)' }}>{t('admin_keys_tripped')}</b> : <b style={{ color: 'var(--teal)' }}>{t('admin_keys_ok')}</b>}
                        {k.disabled && k.lastError ? <span style={{ color: 'var(--text-dim)' }} dir="ltr"> · {k.lastError}</span> : null}
                      </span>
                      <button className="btn btn-danger btn-sm" onClick={() => removeKey(k.masked)}>{t('admin_keys_remove')}</button>
                    </div>
                  ))}
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button className="btn btn-ghost btn-sm" onClick={resetKeys}>♻ {t('admin_keys_reset')}</button>
                  </div>
                </div>
              ) : (
                <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>
                  {t('admin_keys_empty')} {keyPool.envFallback > 0 ? `· ${t('admin_keys_env_fallback')}: ${keyPool.envFallback}` : ''}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* infrastructure readout */}
        {pool ? (
          <div className="card-soft" style={{ marginBottom: 20 }}>
            <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>🔌 {t('admin_pool')}</h4>
            <div className="pool-row"><span className="pool-dot" style={{ background: pool.apify ? 'var(--teal)' : 'var(--danger)' }} /> Apify keys: {pool.apify ? `${pool.apify.totalKeys} · tripped: ${(pool.apify.perKey ?? []).filter((k) => k.disabled).length}` : 'NOT CONFIGURED'}</div>
            <div className="pool-row">
              <span className="pool-dot" style={{ background: pool.nim?.configured ? 'var(--teal)' : 'var(--danger)' }} /> NVIDIA NIM keys: {pool.nim?.keys ?? 0} · RPM window: {pool.nim?.rpmCount ?? 0}/38 · tripped models: {pool.nim?.trippedModels?.length ?? 0} · tripped keys: {pool.nim?.trippedKeys?.length ?? 0}
            </div>
            {pool.nim?.lastAttempt ? (
              <div className="pool-row" dir="ltr" style={{ fontSize: 12 }}>
                last NIM attempt: {String(pool.nim.lastAttempt.model)} → {String(pool.nim.lastAttempt.status)} ({pool.nim.lastAttempt.ms}ms)
              </div>
            ) : null}
          </div>
        ) : null}

        {/* pane tabs */}
        <div className="admin-tabs">
          {PANES.map((p) => (
            <button key={p} className={`tab-btn ${pane === p ? 'active' : ''}`} onClick={() => setPane(p)}>
              {t(p === 'listings' ? 'admin_tab_listings' : p === 'users' ? 'admin_tab_users' : 'admin_tab_audit')}
            </button>
          ))}
        </div>

        {pane === 'listings' ? (
          <>
            <div className="admin-tabs">
              {STATUSES.map((s) => (
                <button key={s} className={`tab-btn ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)}>{t(`admin_${s}` as never)}</button>
              ))}
            </div>
            {listings === null ? <Spinner /> : listings.length ? (
              <div style={{ display: 'grid', gap: 12 }}>
                {listings.map((l) => (
                  <div className="card-soft mod-item" key={l.id}>
                    {l.thumbnail ? <img className="thumb" src={l.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <div className="thumb" />}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5, lineHeight: 1.6 }}>{l.title || l.hook}</div>
                      <div style={{ color: 'var(--text-dim)', fontSize: 12.5, marginTop: 4 }}>
                        {l.source} · {l.niche || '—'} · @{l.author || '—'} · {l.metrics}
                      </div>
                    </div>
                    <div className="mod-actions">
                      {status !== 'approved' ? <button className="btn btn-primary btn-sm" onClick={() => decide(l.id, 'approved')}>✓ {t('approve')}</button> : null}
                      {status !== 'featured' ? <button className="btn btn-ghost btn-sm" onClick={() => decide(l.id, 'featured')}>★ {t('feature')}</button> : null}
                      {status !== 'rejected' ? <button className="btn btn-danger btn-sm" onClick={() => decide(l.id, 'rejected')}>✕ {t('reject')}</button> : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state"><span className="big">🗃</span>—</div>
            )}
          </>
        ) : null}

        {pane === 'users' ? (
          users === null ? <Spinner /> : users.length ? (
            <div className="card-soft" style={{ display: 'grid', gap: 0 }}>
              {users.map((u) => (
                <div className="pool-row" key={u.id} style={{ borderBottom: 'none', display: 'grid', gridTemplateColumns: '1fr auto auto' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5, direction: 'ltr', textAlign: 'start' }}>{u.name || '—'} · {u.email}</div>
                    <div style={{ color: 'var(--text-dim)', fontSize: 12 }}>{t('admin_provider')}: {u.provider} · {t('admin_joined')}: {u.created_at?.slice(0, 10)}</div>
                  </div>
                  <span style={{ color: 'var(--text-dim)', fontSize: 12 }}>{u.locale?.toUpperCase() || '—'}</span>
                  <span style={{ fontSize: 12, color: u.consent_at ? 'var(--teal)' : 'var(--gold)' }}>{u.consent_at ? '✓' : '…'}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">{t('admin_user_empty')}</div>
          )
        ) : null}

        {pane === 'audit' ? (
          audit === null ? <Spinner /> : audit.length ? (
            <div className="card-soft">
              {audit.map((a) => (
                <div className="audit-item" key={a.id}>
                  <span className="when">{a.created_at}</span>
                  <span className="who">{a.who}</span>
                  <span className="what"><b>{a.action}</b>{a.detail ? ` — ${a.detail}` : ''}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">{t('admin_audit_empty')}</div>
          )
        ) : null}
      </div>
      <Footer />
    </div>
  );
}
