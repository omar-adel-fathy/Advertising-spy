// Admin analytics panes: overview, live, people, event log. All data comes from /api/admin/* (events log).
import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Spinner } from '../ui';
import type { View } from './AdminResults';

type Lang = string;
export const L = (lang: Lang, en: string, ar: string) => (lang === 'ar' ? ar : en);
export const get = <T,>(path: string) => api.adminGet<T>(path);
const n = (v: unknown) => Number(v ?? 0).toLocaleString();
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—');
export const ago = (ts?: string | null) => {
  if (!ts) return '—';
  const s = Math.max(0, (Date.now() - new Date(ts.replace(' ', 'T') + 'Z').getTime()) / 1000);
  if (s < 60) return `${Math.round(s)}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
};
export const flag = (cc?: string | null) =>
  cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🌐';

export const dim: React.CSSProperties = { color: 'var(--text-dim)', fontSize: 12.5 };

export function Card({ title, children, style }: { title: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div className="card-soft" style={{ marginBottom: 16, ...style }}>
      <h4 style={{ margin: '0 0 10px', fontSize: 14 }}>{title}</h4>
      {children}
    </div>
  );
}

function Tile({ label, value, sub, color }: { label: string; value: React.ReactNode; sub?: string; color?: string }) {
  return (
    <div>
      <div className="stat-num" style={{ color, fontSize: 26 }}>{value}</div>
      <div className="stat-label">{label}</div>
      {sub ? <div style={{ ...dim, fontSize: 11 }}>{sub}</div> : null}
    </div>
  );
}

function BarList({ rows, empty = '—', render }: { rows: { k: string; n: number }[]; empty?: string; render?: (k: string) => React.ReactNode }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  if (!rows.length) return <div style={dim}>{empty}</div>;
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {rows.map((r) => (
        <div key={r.k} style={{ display: 'grid', gridTemplateColumns: 'minmax(80px, 38%) 1fr auto', gap: 8, alignItems: 'center', fontSize: 12.5 }}>
          <span dir="auto" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{render ? render(r.k) : r.k}</span>
          <span style={{ background: 'color-mix(in srgb, var(--teal) 14%, transparent)', borderRadius: 6, height: 10 }}>
            <span style={{ display: 'block', width: `${(r.n / max) * 100}%`, height: '100%', borderRadius: 6, background: 'var(--teal)' }} />
          </span>
          <b>{n(r.n)}</b>
        </div>
      ))}
    </div>
  );
}

type Daily = { day: string; pageviews: number; visitors: number; api: number; signups: number; searches: number; agent: number; errors: number };

function DailyChart({ data, lang }: { data: Daily[]; lang: Lang }) {
  const series: { key: keyof Daily; label: string; color: string }[] = [
    { key: 'visitors', label: L(lang, 'Visitors', 'الزوار'), color: 'var(--teal)' },
    { key: 'pageviews', label: L(lang, 'Page views', 'مشاهدات الصفحات'), color: '#3b5bfd' },
    { key: 'searches', label: L(lang, 'Searches', 'عمليات البحث'), color: 'var(--gold)' },
    { key: 'signups', label: L(lang, 'Signups', 'تسجيلات'), color: '#e0457b' },
  ];
  if (!data.length) return <div style={dim}>—</div>;
  const W = 640;
  const H = 150;
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0)));
  const x = (i: number) => (data.length === 1 ? W / 2 : 10 + (i * (W - 20)) / (data.length - 1));
  const y = (v: number) => H - 14 - (v / max) * (H - 28);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label="daily activity">
        {[0, 0.5, 1].map((f) => (
          <line key={f} x1={0} x2={W} y1={y(max * f)} y2={y(max * f)} stroke="var(--border)" strokeWidth={1} />
        ))}
        {series.map((s) => (
          <polyline key={s.key} fill="none" stroke={s.color} strokeWidth={2} points={data.map((d, i) => `${x(i)},${y(Number(d[s.key]) || 0)}`).join(' ')} />
        ))}
        {data.map((d, i) => (
          <text key={d.day} x={x(i)} y={H - 2} fontSize={9} textAnchor="middle" fill="var(--text-dim)">
            {data.length > 14 && i % Math.ceil(data.length / 10) ? '' : d.day.slice(5)}
          </text>
        ))}
        <text x={2} y={10} fontSize={9} fill="var(--text-dim)">{max}</text>
      </svg>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 }}>
        {series.map((s) => (
          <span key={s.key}><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: s.color, marginInlineEnd: 5 }} />{s.label}</span>
        ))}
      </div>
    </div>
  );
}

function RangeBar({ days, setDays, lang }: { days: number; setDays: (d: number) => void; lang: Lang }) {
  return (
    <div className="admin-tabs">
      {[1, 7, 30, 90].map((d) => (
        <button key={d} className={`tab-btn ${days === d ? 'active' : ''}`} onClick={() => setDays(d)}>
          {d === 1 ? L(lang, '24h', '٢٤ ساعة') : L(lang, `${d} days`, `${d} يوم`)}
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ overview

export function OverviewPane({ lang }: { lang: Lang }) {
  const [days, setDays] = useState(7);
  const [d, setD] = useState<any>(null);
  useEffect(() => {
    setD(null);
    get(`/analytics?days=${days}`).then(setD).catch(() => setD({ error: true }));
  }, [days]);

  if (!d) return <Spinner />;
  if (d.error) return <div className="empty-state">—</div>;
  const t = d.totals;
  const f = d.funnel;
  const funnel: [string, number][] = [
    [L(lang, 'Visited site', 'زاروا الموقع'), f.visited],
    [L(lang, 'Opened login page', 'فتحوا صفحة الدخول'), f.login_page],
    [L(lang, 'Signed up', 'سجّلوا'), f.signed_up],
    [L(lang, 'Finished onboarding', 'أنهوا التعريف'), f.onboarded],
    [L(lang, 'Ran a search', 'بحثوا'), f.searched],
    [L(lang, 'Used the agent', 'استخدموا الوكيل'), f.used_agent],
    [L(lang, 'Saved a hook / brand kit', 'حفظوا هوك / هوية'), f.saved_or_kit],
  ];
  return (
    <div>
      <RangeBar days={days} setDays={setDays} lang={lang} />

      <div className="card-soft stats-grid" style={{ marginBottom: 16 }}>
        <Tile label={L(lang, 'Unique visitors', 'زوار فريدون')} value={n(t.visitors)} />
        <Tile label={L(lang, 'Sessions', 'جلسات')} value={n(t.sessions)} />
        <Tile label={L(lang, 'Page views', 'مشاهدات')} value={n(t.pageviews)} />
        <Tile label={L(lang, 'New users', 'مستخدمون جدد')} value={n(t.new_users)} color="var(--teal)" />
        <Tile label={L(lang, 'Active users', 'مستخدمون نشطون')} value={n(t.active_users)} />
        <Tile label={L(lang, 'Bot hits', 'زيارات بوتات')} value={n(t.bot_hits)} />
      </div>
      <div className="card-soft stats-grid" style={{ marginBottom: 16 }}>
        <Tile label={L(lang, 'Ad searches', 'بحث إعلانات')} value={n(t.ad_searches)} color="var(--gold)" />
        <Tile label={L(lang, 'People / profile searches', 'بحث أشخاص')} value={n(t.people_searches)} color="var(--gold)" />
        <Tile label={L(lang, 'Agent runs', 'تشغيلات الوكيل')} value={n(t.agent_runs)} />
        <Tile label={L(lang, 'Script / remix analyses', 'تحليلات')} value={n(t.analyses)} />
        <Tile label={L(lang, 'Brand kits', 'هويات')} value={n(t.brandkits)} />
        <Tile label={L(lang, 'Hooks saved', 'هوكات محفوظة')} value={n(t.hooks_saved)} />
      </div>
      <div className="card-soft stats-grid" style={{ marginBottom: 16 }}>
        <Tile label={L(lang, 'Signups', 'تسجيلات')} value={n(t.signups)} />
        <Tile label={L(lang, 'Logins', 'دخول')} value={n(t.logins)} />
        <Tile label={L(lang, 'Failed logins', 'دخول فاشل')} value={n(t.failed_logins)} color={t.failed_logins > 0 ? 'var(--gold)' : undefined} />
        <Tile label={L(lang, 'API calls', 'طلبات API')} value={n(t.api_calls)} />
        <Tile label={L(lang, 'Avg API latency', 'متوسط الاستجابة')} value={`${Math.round(t.avg_ms ?? 0)}ms`} />
        <Tile label={L(lang, 'Server errors', 'أخطاء السيرفر')} value={n(t.server_errors)} color={t.server_errors > 0 ? 'var(--danger)' : undefined} sub={`${n(t.client_errors)} 4xx`} />
      </div>

      <Card title={L(lang, 'Daily activity', 'النشاط اليومي')}><DailyChart data={d.daily} lang={lang} /></Card>

      <Card title={L(lang, 'Conversion funnel (distinct people)', 'قمع التحويل')}>
        <div style={{ display: 'grid', gap: 6 }}>
          {funnel.map(([label, v], i) => (
            <div key={label} style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 34%) 1fr auto auto', gap: 8, alignItems: 'center', fontSize: 12.5 }}>
              <span>{label}</span>
              <span style={{ background: 'color-mix(in srgb, #3b5bfd 14%, transparent)', borderRadius: 6, height: 10 }}>
                <span style={{ display: 'block', width: `${funnel[0][1] ? Math.min(100, (v / funnel[0][1]) * 100) : 0}%`, height: '100%', borderRadius: 6, background: '#3b5bfd' }} />
              </span>
              <b>{n(v)}</b>
              <span style={dim}>{i ? pct(v, funnel[i - 1][1]) : ''}</span>
            </div>
          ))}
        </div>
        <div style={{ ...dim, marginTop: 8, fontSize: 11 }}>{L(lang, 'Percent = share of the previous step. Steps count different identities (visitor vs user), so treat as directional.', 'النسبة من الخطوة السابقة. الخطوات تعدّ هويات مختلفة (زائر/مستخدم) فاعتبرها تقريبية.')}</div>
      </Card>

      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        <Card title={L(lang, 'What people search for', 'أكثر ما يبحث عنه الناس')}>
          {d.topQueries.length ? (
            <div style={{ display: 'grid', gap: 6 }}>
              {d.topQueries.map((q: any) => (
                <div key={q.kind + q.q} style={{ display: 'flex', gap: 8, fontSize: 12.5 }}>
                  <span dir="auto" style={{ flex: 1 }}>{q.q}</span>
                  <span style={dim}>{q.kind === 'search.people' ? L(lang, 'people', 'أشخاص') : q.platform}</span>
                  <b>{q.n}</b>
                </div>
              ))}
            </div>
          ) : <div style={dim}>—</div>}
        </Card>
        <Card title={L(lang, 'Latest searches', 'آخر عمليات البحث')}>
          {d.recentQueries.length ? (
            <div style={{ display: 'grid', gap: 6 }}>
              {d.recentQueries.map((q: any, i: number) => (
                <div key={i} style={{ fontSize: 12.5 }}>
                  <span dir="auto"><b>{q.q}</b></span> <span style={dim}>· {q.kind === 'search.people' ? L(lang, 'people', 'أشخاص') : q.platform} · {flag(q.country)} {q.who ?? L(lang, 'guest', 'زائر')} · {ago(q.at)}</span>
                </div>
              ))}
            </div>
          ) : <div style={dim}>—</div>}
        </Card>
        <Card title={L(lang, 'Feature usage', 'استخدام الميزات')}>
          <table style={{ width: '100%', fontSize: 12.5, borderCollapse: 'collapse' }}>
            <thead><tr style={dim}><th style={{ textAlign: 'start' }}>{L(lang, 'Action', 'الإجراء')}</th><th>{L(lang, 'Calls', 'مرات')}</th><th>{L(lang, 'Users', 'مستخدمون')}</th><th>{L(lang, 'Failed', 'فشل')}</th><th>{L(lang, 'Avg ms', 'متوسط')}</th></tr></thead>
            <tbody>
              {d.features.map((r: any) => (
                <tr key={r.name} style={{ borderTop: '1px solid var(--border)' }}>
                  <td dir="ltr" style={{ textAlign: 'start', padding: '4px 0' }}>{r.name}</td>
                  <td style={{ textAlign: 'center' }}>{n(r.n)}</td>
                  <td style={{ textAlign: 'center' }}>{n(r.users)}</td>
                  <td style={{ textAlign: 'center', color: r.failed ? 'var(--gold)' : undefined }}>{n(r.failed)}</td>
                  <td style={{ textAlign: 'center' }}>{n(r.avg_ms)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title={L(lang, 'Top pages', 'أكثر الصفحات زيارة')}>
          <BarList rows={d.topPages.map((p: any) => ({ k: p.path, n: p.n }))} />
        </Card>
        <Card title={L(lang, 'Traffic sources', 'مصادر الزيارات')}>
          <BarList rows={d.referrers} />
        </Card>
        <Card title={L(lang, 'Countries (visitors)', 'الدول (زوار)')}>
          <BarList rows={d.countries} render={(k) => `${flag(k)} ${k}`} />
        </Card>
        <Card title={L(lang, 'Devices', 'الأجهزة')}><BarList rows={d.devices} /></Card>
        <Card title={L(lang, 'Browsers', 'المتصفحات')}><BarList rows={d.browsers} /></Card>
        <Card title={L(lang, 'Operating systems', 'أنظمة التشغيل')}><BarList rows={d.os} /></Card>
        <Card title={L(lang, 'Languages', 'اللغات')}><BarList rows={d.langs} /></Card>
        <Card title={L(lang, 'Activity by hour (UTC)', 'النشاط حسب الساعة (UTC)')}>
          <BarList rows={d.hours.map((h: any) => ({ k: `${String(h.h).padStart(2, '0')}:00`, n: h.n }))} />
        </Card>
        <Card title={L(lang, 'Slowest endpoints', 'أبطأ العمليات')}>
          {d.slowest.length ? d.slowest.map((s: any) => (
            <div key={s.name} className="pool-row" style={{ padding: '5px 0' }}>
              <span dir="ltr" style={{ flex: 1 }}>{s.name}</span><span>{n(s.avg_ms)}ms avg</span><span>{n(s.max_ms)}ms max</span><span style={dim}>×{s.n}</span>
            </div>
          )) : <div style={dim}>—</div>}
        </Card>
      </div>

      <Card title={`${L(lang, 'Errors', 'الأخطاء')} (${d.errors.length})`}>
        {d.errors.length ? d.errors.map((e: any) => (
          <div key={e.id} className="audit-item">
            <span className="when">{e.ts} · {flag(e.country)} {e.email ?? ''}</span>
            <span className="who" dir="ltr">{e.kind} · {e.name} {e.status ?? ''} {e.path}</span>
            <span className="what" dir="ltr" style={{ wordBreak: 'break-word' }}>{e.detail}</span>
          </div>
        )) : <div style={dim}>{L(lang, 'No errors in this period 🎉', 'لا أخطاء في هذه الفترة 🎉')}</div>}
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ events (shared row)

export function EventRow({ e, lang, onJourney, onResult }: { e: any; lang: Lang; onJourney?: (e: any) => void; onResult?: (id: number) => void }) {
  const [open, setOpen] = useState(false);
  const bad = (e.status ?? 0) >= 400 || e.kind === 'error';
  let detail = e.detail as string | null;
  try {
    if (detail) detail = JSON.stringify(JSON.parse(detail), null, 2);
  } catch {
    /* plain text */
  }
  return (
    <div className="audit-item" style={{ cursor: 'pointer' }} onClick={() => setOpen(!open)}>
      <span className="when" dir="ltr">
        {e.ts} · {flag(e.country)} {e.city || e.country || ''} · {e.device ?? ''} {e.browser ?? ''} {e.os ?? ''}
      </span>
      <span className="who" dir="ltr">
        <span style={{ color: bad ? 'var(--danger)' : e.kind === 'pageview' ? '#3b5bfd' : 'var(--teal)' }}>{e.kind}</span> · {e.name}
        {e.status ? <span style={{ color: bad ? 'var(--danger)' : undefined }}> {e.status}</span> : null}
        {e.ms != null ? <span style={dim}> {e.ms}ms</span> : null}
      </span>
      <span className="what" dir="ltr">
        {e.email ?? (e.visitor_id ? `${L(lang, 'visitor', 'زائر')} ${String(e.visitor_id).slice(0, 8)}` : '—')} · {e.path}
        {!open && detail ? <span style={dim}> · {String(e.detail).slice(0, 110)}</span> : null}
      </span>
      {open && (onJourney || (e.has_output && onResult)) ? (
        <span style={{ display: 'flex', gap: 8, marginTop: 6 }} onClick={(ev) => ev.stopPropagation()}>
          {e.has_output && onResult ? <button className="btn btn-primary btn-sm" onClick={() => onResult(e.id)}>{L(lang, 'View result', 'عرض النتيجة')}</button> : null}
          {onJourney && (e.user_id || e.visitor_id) ? <button className="btn btn-ghost btn-sm" onClick={() => onJourney(e)}>{L(lang, 'User journey', 'رحلة المستخدم')}</button> : null}
        </span>
      ) : null}
      {open ? (
        <pre dir="ltr" style={{ margin: '6px 0 0', padding: 10, borderRadius: 8, background: 'var(--surface-2)', fontSize: 11.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          {[detail, `ip: ${e.ip ?? '—'}`, `visitor: ${e.visitor_id ?? '—'}`, `session: ${e.session_id ?? '—'}`, `referrer: ${e.referrer ?? '—'}`, `lang: ${e.lang ?? '—'}`, `ua: ${e.ua ?? '—'}`].filter(Boolean).join('\n')}
        </pre>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ live

export function LivePane({ lang, open }: { lang: Lang; open: (v: View) => void }) {
  const [live, setLive] = useState<any>(null);
  const [events, setEvents] = useState<any[] | null>(null);
  const tick = useCallback(() => {
    get('/live').then(setLive).catch(() => {});
    get<{ items: any[] }>('/events?limit=40').then((r) => setEvents(r.items)).catch(() => setEvents([]));
  }, []);
  useEffect(() => {
    tick();
    const id = window.setInterval(tick, 8000);
    return () => window.clearInterval(id);
  }, [tick]);
  if (!live) return <Spinner />;
  return (
    <div>
      <div className="card-soft stats-grid" style={{ marginBottom: 16 }}>
        <Tile label={L(lang, 'Visitors (last 5 min)', 'زوار (آخر ٥ دقائق)')} value={n(live.active.visitors)} color="var(--teal)" />
        <Tile label={L(lang, 'Signed-in users', 'مستخدمون مسجلون')} value={n(live.active.users)} />
        <Tile label={L(lang, 'Events (5 min)', 'أحداث (٥ دقائق)')} value={n(live.active.events)} />
      </div>
      <Card title={L(lang, 'Who is on the site right now', 'من على الموقع الآن')}>
        {live.visitors.length ? live.visitors.map((v: any) => (
          <div key={v.visitor_id} className="pool-row" style={{ padding: '6px 0', cursor: 'pointer' }} onClick={() => open({ type: 'journey', user: v.user_id || undefined, visitor: v.user_id ? undefined : v.visitor_id, label: v.email ?? v.visitor_id })}>
            <span className="pool-dot" style={{ background: 'var(--teal)' }} />
            <span dir="ltr" style={{ flex: 1 }}>{v.email ?? `${L(lang, 'visitor', 'زائر')} ${String(v.visitor_id).slice(0, 8)}`}</span>
            <span dir="ltr">{v.page ?? '—'}</span>
            <span>{flag(v.country)} {v.country ?? ''}</span>
            <span style={dim}>{v.device} · {v.browser}</span>
            <span style={dim}>{ago(v.last_seen)}</span>
          </div>
        )) : <div style={dim}>{L(lang, 'Nobody in the last 5 minutes.', 'لا أحد في آخر ٥ دقائق.')}</div>}
      </Card>
      <Card title={L(lang, 'Live feed (refreshes every 8s)', 'البث المباشر (يتحدث كل ٨ ثوان)')}>
        {events === null ? <Spinner /> : events.map((e) => <EventRow key={e.id} e={e} lang={lang} onJourney={(x) => open({ type: 'journey', user: x.user_id || undefined, visitor: x.user_id ? undefined : x.visitor_id, label: x.email ?? x.visitor_id })} onResult={(id) => open({ type: 'result', id })} />)}
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ people

export function PeoplePane({ lang, open }: { lang: Lang; open: (v: View) => void }) {
  const [items, setItems] = useState<any[] | null>(null);
  const [filter, setFilter] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    get<{ items: any[] }>('/people').then((r) => setItems(r.items)).catch(() => setItems([]));
  }, []);
  if (openId) return <PersonDetail id={openId} lang={lang} back={() => setOpenId(null)} open={open} />;
  if (!items) return <Spinner />;
  const q = filter.trim().toLowerCase();
  const shown = items.filter((u) => !q || `${u.email} ${u.name} ${u.brand_name ?? ''} ${u.country ?? ''}`.toLowerCase().includes(q));
  return (
    <div>
      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="input" style={{ flex: 1, minWidth: 220 }} placeholder={L(lang, 'Search name, email, brand, country…', 'بحث بالاسم أو البريد أو العلامة أو الدولة…')} value={filter} onChange={(e) => setFilter(e.target.value)} />
        <span style={dim}>{shown.length} / {items.length}</span>
        <button className="btn btn-ghost btn-sm" onClick={() => download('people.csv', toCsv(shown))}>⬇ CSV</button>
      </div>
      <div className="card-soft" style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', fontSize: 12.5, borderCollapse: 'collapse', minWidth: 760 }}>
          <thead>
            <tr style={dim}>
              {[L(lang, 'User', 'المستخدم'), L(lang, 'Brand', 'العلامة'), L(lang, 'Joined', 'انضم'), L(lang, 'Last seen', 'آخر ظهور'), L(lang, 'Logins', 'دخول'), L(lang, 'Searches', 'بحث'), L(lang, 'Agent', 'الوكيل'), L(lang, 'Analyses', 'تحليل'), L(lang, 'Saved', 'محفوظ'), L(lang, 'Actions', 'إجراءات')].map((h) => (
                <th key={h} style={{ textAlign: 'start', padding: '4px 6px' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((u) => (
              <tr key={u.id} onClick={() => setOpenId(u.id)} style={{ borderTop: '1px solid var(--border)', cursor: 'pointer' }}>
                <td style={{ padding: '7px 6px' }} dir="ltr">
                  <b>{u.name || '—'}</b> {flag(u.country)} <span style={dim}>{u.device ?? ''}</span>
                  <div style={dim}>{u.email} · {u.provider}{u.onboarded ? '' : ` · ${L(lang, 'not onboarded', 'لم يُكمل التعريف')}`}</div>
                </td>
                <td dir="auto">{u.brand_name || '—'}<div style={dim}>{u.brand_niche ?? ''}</div></td>
                <td>{u.created_at?.slice(0, 10)}</td>
                <td title={u.last_seen ?? ''}>{u.last_seen ? ago(u.last_seen) : '—'}</td>
                <td>{n(u.logins)}</td><td>{n(u.searches)}</td><td>{n(u.agent_runs)}</td><td>{n(u.analyses)}</td><td>{n(u.saved)}</td><td>{n(u.actions)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PersonDetail({ id, lang, back, open }: { id: string; lang: Lang; back: () => void; open: (v: View) => void }) {
  const [d, setD] = useState<any>(null);
  useEffect(() => {
    get(`/people/${id}`).then(setD).catch(() => setD({ error: true }));
  }, [id]);
  if (!d) return <Spinner />;
  if (d.error) return <div className="empty-state">—</div>;
  const u = d.user;
  const us = d.usage;
  return (
    <div>
      <button className="btn btn-ghost btn-sm" onClick={back} style={{ marginBottom: 12 }}>← {L(lang, 'Back', 'رجوع')}</button>
      <Card title={`${u.name || '—'} · ${u.email}`}>
        <div style={{ ...dim, lineHeight: 1.9 }} dir="ltr">
          id {u.id} · {u.provider} · locale {u.locale} · consent {u.consent_at ?? '—'}<br />
          {L(lang, 'Joined', 'انضم')} {u.created_at} · {L(lang, 'first seen', 'أول ظهور')} {us.first_seen ?? '—'} · {L(lang, 'last seen', 'آخر ظهور')} {us.last_seen ?? '—'}<br />
          {n(us.events)} events · {n(us.sessions)} sessions · {n(us.active_days)} {L(lang, 'active days', 'أيام نشاط')}
        </div>
      </Card>
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <Card title={L(lang, 'What they do', 'ماذا يفعل')}>
          <BarList rows={d.byName.map((r: any) => ({ k: r.name, n: r.n }))} />
        </Card>
        <Card title={L(lang, 'Devices & locations', 'الأجهزة والمواقع')}>
          {d.devices.length ? d.devices.map((v: any, i: number) => (
            <div key={i} style={{ fontSize: 12.5, padding: '3px 0' }} dir="ltr">
              {flag(v.country)} {v.city || v.country} · {v.device} {v.browser} {v.os} · <span style={dim}>{v.ip} · ×{v.n} · {ago(v.last)}</span>
            </div>
          )) : <div style={dim}>—</div>}
        </Card>
        <Card title={L(lang, 'Brand profile', 'ملف العلامة')}>
          {d.brand ? <pre dir="auto" style={{ margin: 0, fontSize: 11.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{JSON.stringify(d.brand, null, 2)}</pre> : <div style={dim}>—</div>}
        </Card>
        <Card title={`${L(lang, 'Agent memory', 'ذاكرة الوكيل')} (${d.memory.length})`}>
          {d.memory.length ? d.memory.map((m: any, i: number) => <div key={i} dir="auto" style={{ fontSize: 12.5, padding: '3px 0' }}>• {m.note}</div>) : <div style={dim}>—</div>}
        </Card>
      </div>
      <Card title={`${L(lang, 'Agent conversations', 'محادثات الوكيل')} (${(d.chats ?? []).length})`}>
        {(d.chats ?? []).length ? d.chats.map((ch: any) => (
          <details key={ch.id} style={{ padding: '4px 0' }}>
            <summary dir="auto" style={{ cursor: 'pointer', fontSize: 12.5 }}>{ch.title || ch.id} <span style={dim}>· {ch.updated_at}</span></summary>
            <div dir="auto" style={{ fontSize: 12.5, lineHeight: 1.8, padding: '6px 10px', whiteSpace: 'pre-wrap' }}>
              {(Array.isArray(ch.messages) ? ch.messages : []).map((m: any, i: number) => <div key={i}><b>{m.role}:</b> {m.text ?? m.content ?? ''}</div>)}
            </div>
          </details>
        )) : <div style={dim}>—</div>}
      </Card>
      <Card title={`${L(lang, 'Saved hooks', 'الهوكات المحفوظة')} (${d.saved.length})`}>
        {d.saved.length ? d.saved.map((s: any, i: number) => <div key={i} dir="auto" style={{ fontSize: 12.5, padding: '3px 0' }}>• {s.text ?? s.hook ?? JSON.stringify(s).slice(0, 160)}</div>) : <div style={dim}>—</div>}
      </Card>
      <Card title={L(lang, 'User journey', 'رحلة المستخدم')}>
        <button className="btn btn-primary btn-sm" onClick={() => open({ type: 'journey', user: u.id, label: u.email })}>{L(lang, 'Open full journey (sessions, searches, results)', 'فتح الرحلة الكاملة (الجلسات والبحث والنتائج)')}</button>
      </Card>
      <Card title={L(lang, 'Full activity timeline (latest 300)', 'السجل الكامل للنشاط (آخر ٣٠٠)')}>
        {d.timeline.map((e: any) => <EventRow key={e.id} e={e} lang={lang} onJourney={(x) => open({ type: 'journey', user: x.user_id || undefined, visitor: x.user_id ? undefined : x.visitor_id, label: x.email ?? x.visitor_id })} onResult={(id) => open({ type: 'result', id })} />)}
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ event log

const KINDS = ['', 'pageview', 'hit', 'api', 'auth', 'event', 'error', 'admin'];

export function EventsPane({ lang, open }: { lang: Lang; open: (v: View) => void }) {
  const [kind, setKind] = useState('');
  const [name, setName] = useState('');
  const [user, setUser] = useState('');
  const [q, setQ] = useState('');
  const [country, setCountry] = useState('');
  const [items, setItems] = useState<any[] | null>(null);
  const [more, setMore] = useState(true);
  const [auto, setAuto] = useState(false);

  const qs = (before?: number) => {
    const p = new URLSearchParams({ limit: '100' });
    if (kind) p.set('kind', kind);
    if (name.trim()) p.set('name', name.trim());
    if (user.trim()) p.set('user', user.trim());
    if (q.trim()) p.set('q', q.trim());
    if (country.trim()) p.set('country', country.trim());
    if (before) p.set('before', String(before));
    return p.toString();
  };
  const load = useCallback(() => {
    get<{ items: any[] }>(`/events?${qs()}`).then((r) => { setItems(r.items); setMore(r.items.length >= 100); }).catch(() => setItems([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, name, user, q, country]);
  useEffect(() => {
    const id = window.setTimeout(load, 300);
    return () => window.clearTimeout(id);
  }, [load]);
  useEffect(() => {
    if (!auto) return;
    const id = window.setInterval(load, 8000);
    return () => window.clearInterval(id);
  }, [auto, load]);

  const loadMore = async () => {
    const last = items?.[items.length - 1];
    if (!last) return;
    const r = await get<{ items: any[] }>(`/events?${qs(last.id)}`);
    setItems([...(items ?? []), ...r.items]);
    setMore(r.items.length >= 100);
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        <select className="input" style={{ width: 130 }} value={kind} onChange={(e) => setKind(e.target.value)}>
          {KINDS.map((k) => <option key={k} value={k}>{k || L(lang, 'all kinds', 'كل الأنواع')}</option>)}
        </select>
        <input className="input" style={{ width: 150 }} dir="ltr" placeholder={L(lang, 'name e.g. search', 'الاسم مثل search')} value={name} onChange={(e) => setName(e.target.value)} />
        <input className="input" style={{ width: 170 }} dir="ltr" placeholder={L(lang, 'user email / id', 'بريد / معرّف')} value={user} onChange={(e) => setUser(e.target.value)} />
        <input className="input" style={{ width: 80 }} dir="ltr" placeholder="EG" value={country} onChange={(e) => setCountry(e.target.value)} />
        <input className="input" style={{ flex: 1, minWidth: 180 }} dir="auto" placeholder={L(lang, 'search in details, path, IP, visitor…', 'بحث في التفاصيل أو المسار أو IP…')} value={q} onChange={(e) => setQ(e.target.value)} />
        <label style={{ ...dim, display: 'flex', alignItems: 'center', gap: 5 }}><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />{L(lang, 'live', 'مباشر')}</label>
        <button className="btn btn-ghost btn-sm" onClick={() => items && download('events.csv', toCsv(items))}>⬇ CSV</button>
      </div>
      <div className="card-soft">
        {items === null ? <Spinner /> : items.length ? (
          <>
            {items.map((e) => <EventRow key={e.id} e={e} lang={lang} onJourney={(x) => open({ type: 'journey', user: x.user_id || undefined, visitor: x.user_id ? undefined : x.visitor_id, label: x.email ?? x.visitor_id })} onResult={(id) => open({ type: 'result', id })} />)}
            {more ? <button className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={loadMore}>{L(lang, 'Load more', 'تحميل المزيد')}</button> : null}
          </>
        ) : <div style={dim}>—</div>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ export helpers

function toCsv(rows: Record<string, any>[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}

function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
