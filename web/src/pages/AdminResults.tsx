// Admin: searches + their results (inputs AND outputs), and per-user / per-visitor journey.
import React, { useCallback, useEffect, useState } from 'react';
import { Spinner } from '../ui';
import { Card, L, ago, dim, flag, get } from './AdminAnalytics';

type Lang = string;
export type View = { type: 'journey'; user?: string; visitor?: string; label?: string } | { type: 'result'; id: number };

const parse = (s: unknown): any => {
  try {
    return typeof s === 'string' ? JSON.parse(s) : s ?? {};
  } catch {
    return {};
  }
};

/** One-line human summary of what the user typed / asked. */
export function inputSummary(name: string, detail: unknown): string {
  const d = parse(detail);
  if (d.query?.q) return `${d.query.platform ? `[${d.query.platform}] ` : ''}${d.query.q}`;
  const b = d.body ?? {};
  return String(b.message ?? b.text ?? b.query ?? b.profile?.name ?? b.item?.title ?? b.niche ?? '').slice(0, 140);
}

function AdCard({ a }: { a: any }) {
  const m = a.metrics ?? {};
  return (
    <a href={a.url || undefined} target="_blank" rel="noreferrer" className="card-soft" style={{ display: 'grid', gridTemplateColumns: '64px 1fr', gap: 10, textDecoration: 'none', color: 'inherit', padding: 10 }}>
      {a.thumbnail ? <img src={a.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8 }} /> : <div style={{ width: 64, height: 64 }} />}
      <div style={{ minWidth: 0 }}>
        <div dir="auto" style={{ fontWeight: 700, fontSize: 12.5, lineHeight: 1.5, maxHeight: 38, overflow: 'hidden' }}>{a.title || a.hook || a.caption || '—'}</div>
        <div style={dim} dir="auto">{a.source} · @{a.author || '—'}</div>
        <div style={{ ...dim, fontSize: 11 }}>👁 {m.views ?? 0} · ♥ {m.likes ?? 0} · 💬 {m.comments ?? 0}</div>
      </div>
    </a>
  );
}

function Pre({ v }: { v: unknown }) {
  return (
    <pre dir="auto" style={{ margin: 0, padding: 10, borderRadius: 8, background: 'var(--surface-2)', fontSize: 11.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 420, overflow: 'auto' }}>
      {typeof v === 'string' ? v : JSON.stringify(v, null, 2)}
    </pre>
  );
}

export function ResultBody({ id, lang }: { id: number; lang: Lang }) {
  const [d, setD] = useState<any>(null);
  const [raw, setRaw] = useState(false);
  useEffect(() => {
    setD(null);
    get(`/event/${id}`).then(setD).catch(() => setD({ error: true }));
  }, [id]);
  if (!d) return <Spinner />;
  if (d.error) return <div style={dim}>—</div>;
  const e = d.event;
  const out = d.output ?? {};
  const ads: any[] = out.items ?? out.ads ?? [];
  const hits: any[] = out.hits ?? [];
  const done = out.done ?? {};
  const chat = done.chat?.text ?? out.chat?.text;
  const report = done.report ?? out.report ?? out.result;
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ ...dim, lineHeight: 1.8 }} dir="ltr">
        #{e.id} · {e.ts} · <b>{e.name}</b> · {e.status} · {e.ms}ms · {e.email ?? L(lang, 'guest', 'زائر')} · {flag(e.country)} {e.city || e.country} · {e.device} {e.browser} {e.os}
      </div>
      <div>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>{L(lang, 'Input', 'المُدخل')}</div>
        <Pre v={d.input} />
      </div>
      <div>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>{L(lang, 'Output', 'المُخرج')}</div>
        {out.steps?.length ? <div style={{ ...dim, marginBottom: 8, lineHeight: 1.8 }} dir="auto">{out.steps.map((s: string, i: number) => <div key={i}>• {s}</div>)}</div> : null}
        {chat ? <div dir="auto" style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.8, marginBottom: 8 }}>{chat}</div> : null}
        {ads.length ? <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', marginBottom: 8 }}>{ads.map((a, i) => <AdCard key={a.id ?? i} a={a} />)}</div> : null}
        {hits.length ? <div style={{ display: 'grid', gap: 4, marginBottom: 8 }}>{hits.map((h, i) => <a key={i} href={h.url} target="_blank" rel="noreferrer" dir="ltr" style={{ fontSize: 12.5 }}>{h.platform} · @{h.handle}</a>)}</div> : null}
        {report && typeof report === 'object' ? <Pre v={report} /> : null}
        {out.error ? <Pre v={out.error} /> : null}
        <button className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={() => setRaw(!raw)}>{raw ? L(lang, 'Hide raw JSON', 'إخفاء JSON') : L(lang, 'Raw JSON', 'JSON الخام')}</button>
        {raw ? <div style={{ marginTop: 8 }}><Pre v={d.output} /></div> : null}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ results list

const NAMES: [string, string, string][] = [
  ['', 'Everything', 'الكل'],
  ['search.ads', 'Ad searches', 'بحث إعلانات'],
  ['search.people', 'People searches', 'بحث أشخاص'],
  ['agent.run', 'Agent', 'الوكيل'],
  ['analysis', 'Analyses', 'التحليلات'],
  ['brandkit', 'Brand kits', 'الهويات'],
];

export function ResultsPane({ lang, open }: { lang: Lang; open: (v: View) => void }) {
  const [name, setName] = useState('');
  const [user, setUser] = useState('');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<any[] | null>(null);
  const [more, setMore] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);

  const qs = (before?: number) => {
    const p = new URLSearchParams({ limit: '50' });
    if (name) p.set('name', name);
    if (user.trim()) p.set('user', user.trim());
    if (q.trim()) p.set('q', q.trim());
    if (before) p.set('before', String(before));
    return p.toString();
  };
  const load = useCallback(() => {
    setItems(null);
    get<{ items: any[] }>(`/results?${qs()}`).then((r) => { setItems(r.items); setMore(r.items.length >= 50); }).catch(() => setItems([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, user, q]);
  useEffect(() => {
    const id = window.setTimeout(load, 300);
    return () => window.clearTimeout(id);
  }, [load]);

  const loadMore = async () => {
    const last = items?.[items.length - 1];
    if (!last) return;
    const r = await get<{ items: any[] }>(`/results?${qs(last.id)}`);
    setItems([...(items ?? []), ...r.items]);
    setMore(r.items.length >= 50);
  };

  return (
    <div>
      <div className="admin-tabs">
        {NAMES.map(([k, en, ar]) => (
          <button key={k} className={`tab-btn ${name === k ? 'active' : ''}`} onClick={() => setName(k)}>{L(lang, en, ar)}</button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        <input className="input" style={{ width: 200 }} dir="ltr" placeholder={L(lang, 'user email / id', 'بريد / معرّف')} value={user} onChange={(e) => setUser(e.target.value)} />
        <input className="input" style={{ flex: 1, minWidth: 220 }} dir="auto" placeholder={L(lang, 'search inside inputs and results…', 'بحث داخل المُدخلات والنتائج…')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="card-soft">
        {items === null ? <Spinner /> : items.length ? (
          <>
            {items.map((e) => (
              <div key={e.id} className="audit-item">
                <div style={{ cursor: 'pointer' }} onClick={() => setExpanded(expanded === e.id ? null : e.id)}>
                  <span className="when" dir="ltr">{e.ts} · {flag(e.country)} {e.city || e.country || ''} · {Math.round((e.out_len ?? 0) / 1024)}KB</span>
                  <div className="who" dir="auto"><span style={{ color: 'var(--teal)' }} dir="ltr">{e.name}</span> — {inputSummary(e.name, e.detail) || '…'}</div>
                  <span className="what" dir="ltr">{e.email ?? L(lang, 'guest', 'زائر')} {e.status >= 400 ? `· ${e.status}` : ''}</span>
                </div>
                {expanded === e.id ? (
                  <div style={{ marginTop: 10 }}>
                    <ResultBody id={e.id} lang={lang} />
                    {e.user_id ? <button className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => open({ type: 'journey', user: e.user_id, label: e.email })}>{L(lang, 'User journey', 'رحلة المستخدم')}</button> : null}
                  </div>
                ) : null}
              </div>
            ))}
            {more ? <button className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={loadMore}>{L(lang, 'Load more', 'تحميل المزيد')}</button> : null}
          </>
        ) : <div style={dim}>{L(lang, 'No stored results yet — they appear as people search from now on.', 'لا نتائج محفوظة بعد — ستظهر مع بحث الناس من الآن.')}</div>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ journey

function stepLabel(e: any): { icon: string; text: string; color: string } {
  if (e.kind === 'pageview') return { icon: '📄', text: e.path, color: '#3b5bfd' };
  if (e.kind === 'hit') return { icon: '🌐', text: `load ${e.path}`, color: 'var(--text-dim)' };
  if (e.kind === 'error') return { icon: '⚠', text: `${e.name} ${e.status ?? ''}`, color: 'var(--danger)' };
  if (e.name === 'click') {
    const d = parse(e.detail);
    return { icon: '👆', text: `click “${d.label ?? d.href ?? ''}”`, color: 'var(--text-dim)' };
  }
  const sum = inputSummary(e.name, e.detail);
  const bad = (e.status ?? 0) >= 400;
  return { icon: bad ? '✕' : '⚡', text: `${e.name}${sum ? ` — ${sum}` : ''}${bad ? ` (${e.status})` : ''}`, color: bad ? 'var(--danger)' : 'var(--teal)' };
}

export function JourneyView({ lang, target, back }: { lang: Lang; target: { user?: string; visitor?: string; label?: string }; back?: () => void }) {
  const [items, setItems] = useState<any[] | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  useEffect(() => {
    const p = new URLSearchParams();
    if (target.user) p.set('user', target.user);
    else if (target.visitor) p.set('visitor', target.visitor);
    get<{ items: any[] }>(`/journey?${p}`).then((r) => setItems(r.items)).catch(() => setItems([]));
  }, [target.user, target.visitor]);
  if (!items) return <Spinner />;

  // group into sessions (session id, or a >30 min gap)
  const sessions: any[][] = [];
  let lastT = 0;
  let lastSid = '';
  for (const e of items) {
    const t = new Date(e.ts.replace(' ', 'T') + 'Z').getTime();
    if (!sessions.length || (e.session_id && e.session_id !== lastSid) || t - lastT > 30 * 60_000) sessions.push([]);
    sessions[sessions.length - 1].push(e);
    lastT = t;
    lastSid = e.session_id ?? lastSid;
  }
  const sorted = sessions.slice().reverse();
  return (
    <div>
      {back ? <button className="btn btn-ghost btn-sm" onClick={back} style={{ marginBottom: 12 }}>← {L(lang, 'Back', 'رجوع')}</button> : null}
      <Card title={`${L(lang, 'User journey', 'رحلة المستخدم')} — ${target.label ?? target.user ?? target.visitor}`}>
        <div style={dim}>{items.length} {L(lang, 'steps in', 'خطوة في')} {sessions.length} {L(lang, 'sessions (newest first)', 'جلسات (الأحدث أولاً)')}</div>
      </Card>
      {sorted.map((s, i) => {
        const first = s[0];
        const secs = Math.round((new Date(s[s.length - 1].ts.replace(' ', 'T') + 'Z').getTime() - new Date(first.ts.replace(' ', 'T') + 'Z').getTime()) / 1000);
        return (
          <Card key={i} title={`${first.ts} · ${secs >= 60 ? `${Math.round(secs / 60)}m` : `${secs}s`} · ${flag(first.country)} ${first.city || first.country || ''} · ${first.device ?? ''} ${first.browser ?? ''}`}>
            {first.referrer ? <div style={{ ...dim, marginBottom: 6 }} dir="ltr">{L(lang, 'came from', 'جاء من')} {first.referrer}</div> : null}
            <div style={{ display: 'grid', gap: 2 }}>
              {s.map((e) => {
                const st = stepLabel(e);
                const t0 = new Date(first.ts.replace(' ', 'T') + 'Z').getTime();
                const off = Math.round((new Date(e.ts.replace(' ', 'T') + 'Z').getTime() - t0) / 1000);
                return (
                  <div key={e.id}>
                    <div style={{ display: 'flex', gap: 8, fontSize: 12.5, alignItems: 'baseline', padding: '2px 0' }}>
                      <span style={{ ...dim, minWidth: 44 }} dir="ltr">+{off}s</span>
                      <span>{st.icon}</span>
                      <span dir="auto" style={{ color: st.color, flex: 1, wordBreak: 'break-word' }}>{st.text}</span>
                      {e.has_output ? <button className="btn btn-ghost btn-sm" onClick={() => setOpenId(openId === e.id ? null : e.id)}>{openId === e.id ? '−' : L(lang, 'result', 'النتيجة')}</button> : null}
                    </div>
                    {openId === e.id ? <div style={{ margin: '6px 0 10px', paddingInlineStart: 52 }}><ResultBody id={e.id} lang={lang} /></div> : null}
                  </div>
                );
              })}
            </div>
          </Card>
        );
      })}
      <div style={{ ...dim, fontSize: 11 }}>{L(lang, 'Ago', 'منذ')}: {ago(items[items.length - 1]?.ts)}</div>
    </div>
  );
}

/** Renders whichever drill-down view is open. */
export function ViewHost({ view, lang, back }: { view: View; lang: Lang; back: () => void }) {
  if (view.type === 'journey') return <JourneyView lang={lang} target={view} back={back} />;
  return (
    <div>
      <button className="btn btn-ghost btn-sm" onClick={back} style={{ marginBottom: 12 }}>← {L(lang, 'Back', 'رجوع')}</button>
      <Card title={L(lang, 'Result', 'النتيجة')}><ResultBody id={view.id} lang={lang} /></Card>
    </div>
  );
}
