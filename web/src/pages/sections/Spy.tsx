// Spy — competitor research. Search-first page: a single strong composer,
// honest first-use state (examples + the user's own recent searches), and a
// creative grid fed by the real platform integrations. All original
// capabilities are preserved: per-item AI analysis, reverse account tracking,
// the landing hand-off (?q=&mode=direct|ai|track&run=1) and daily limits.
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, friendlyError, MediaItem } from '../../api';
import { useLang } from '../../i18n';
import { Modal, Spinner, useToast } from '../../ui';
import { APP_PLATFORMS, PlatformTag } from '../../lib/platforms';
import AnalysisReport from '../../components/AnalysisReport';
import CreativeCard from '../../components/CreativeCard';
import {
  IconSearch, IconExternal, IconClock, IconAlert, IconInbox, IconClose,
  IconArrowUpRight, IconZap, IconBookmark, IconRadar,
} from '../../icons';

const PLATFORMS = APP_PLATFORMS;

const EXAMPLES = ['nike.com', '@sennheiser', '#skincare', 'running shoes'];

interface ProfileHit {
  platform: string;
  handle: string;
  url: string;
}

interface RecentEntry {
  q: string;
  platform: string;
}
const RECENT_KEY = 'adspyer_recent_searches';
function loadRecent(): RecentEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const arr: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? (arr as RecentEntry[]).slice(0, 6) : [];
  } catch {
    return [];
  }
}
function pushRecent(entry: RecentEntry): RecentEntry[] {
  const next = [entry, ...loadRecent().filter((x) => !(x.q === entry.q && x.platform === entry.platform))].slice(0, 6);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable — recents are a convenience, never a blocker */
  }
  return next;
}

type SortKey = 'recent' | 'views' | 'likes';

export default function Spy() {
  const { t, lang } = useLang();
  const [params, setParams] = useSearchParams();
  const [platform, setPlatform] = useState('meta');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [hits, setHits] = useState<ProfileHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [analyzing, setAnalyzing] = useState<string | null>(null);
  const [report, setReport] = useState<{ id: string; text: string } | null>(null);
  const [reportData, setReportData] = useState<Parameters<typeof AnalysisReport>[0]['result'] | null>(null);
  const [sort, setSort] = useState<SortKey>('recent');
  const [typeFilter, setTypeFilter] = useState<'all' | 'video' | 'image'>('all');
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [recent, setRecent] = useState<RecentEntry[]>(loadRecent);
  // one search bar, one button: the intent chips choose ads vs accounts
  const [intent, setIntent] = useState<'ads' | 'track'>('ads');
  const [pickHint, setPickHint] = useState(false);
  const [, push] = useToast();

  const searched = items !== null || hits !== null || error !== null;

  const run = async (q?: string, plat?: string): Promise<MediaItem[]> => {
    const target = (q ?? query).trim();
    if (!target) return [];
    const p = plat ?? platform;
    if (!p) {
      setPickHint(true);
      return [];
    }
    setBusy(true);
    setError(null);
    try {
      const r = await api.spyLookup(p, target);
      setItems(r.items);
      setRemaining(r.remainingToday);
      setRecent(pushRecent({ q: target, platform: p }));
      if (!r.items.length) push(t('empty_spy'));
      return r.items;
    } catch (err) {
      setError(t(friendlyError((err as Error & { code?: string }).code)));
      setItems(null);
      return [];
    } finally {
      setBusy(false);
    }
  };

  const analyze = async (item: MediaItem) => {
    setAnalyzing(item.id);
    try {
      const r = await api.analyzeScript({ text: item.caption || item.title, lang, item });
      setReport({ id: item.id, text: item.caption || item.title });
      setReportData(r.result);
      setRemaining(r.remainingToday);
    } catch (err) {
      push(t(friendlyError((err as Error & { code?: string }).code)));
    } finally {
      setAnalyzing(null);
    }
  };

  const track = async (q?: string, plat?: string) => {
    const target = (q ?? query).trim();
    if (!target) return;
    setTracking(true);
    setHits(null);
    setError(null);
    try {
      const r = await api.spyProfiles(target, (plat ?? platform) || undefined);
      setHits(r.hits);
      if (!r.hits.length) push(t('track_empty'));
    } catch (err) {
      push(t(friendlyError((err as Error & { code?: string }).code)));
      // keep hits null so the "no accounts matched" empty state doesn't lie
      // over a real failure — the toast carries the actual error
    } finally {
      setTracking(false);
    }
  };

  const save = async (item: MediaItem) => {
    try {
      await api.savedAdd({
        text: (item.caption || item.title || '').slice(0, 300),
        source: item.source,
        author: item.author,
      });
      setSavedIds((prev) => new Set(prev).add(item.id));
      push(t('save_ok'));
    } catch (err) {
      push(t(friendlyError((err as Error & { code?: string }).code)));
    }
  };

  // Consume the landing hand-off once (?q=&mode=&run=), then clean the URL.
  // Auto flows must complete without user input, so they pin Meta (the default
  // — the Ad Library search works for brand keywords) if none was picked.
  useEffect(() => {
    const q0 = params.get('q');
    const mode0 = params.get('mode');
    const run0 = params.get('run');
    if (!q0) return;
    setQuery(q0);
    // plain hand-off (no run/track flag): just prefill — the user picks the platform and searches
    if (mode0 !== 'track' && run0 !== '1') {
      setParams({}, { replace: true });
      return;
    }
    const plat = platform || 'meta';
    setPlatform(plat);
    (async () => {
      if (mode0 === 'track') await track(q0, plat);
      else if (run0 === '1') {
        const got = await run(q0, plat);
        if (mode0 === 'ai' && got.length) await analyze(got[0]);
      }
    })();
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visible = useMemo(() => {
    let arr = items ?? [];
    if (typeFilter !== 'all') arr = arr.filter((x) => x.type === typeFilter);
    if (sort === 'views') arr = [...arr].sort((a, b) => b.metrics.views - a.metrics.views);
    else if (sort === 'likes') arr = [...arr].sort((a, b) => b.metrics.likes - a.metrics.likes);
    return arr;
  }, [items, sort, typeFilter]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || tracking || !query.trim()) return;
    // one button, one submit — the intent chips decide what runs
    if (!intent) {
      setPickHint(true);
      return;
    }
    setPickHint(false);
    if (intent === 'track' && !platform) {
      // no platform chosen → let the smart cascade decide
      track();
      return;
    }
    if (intent === 'ads' && !platform) {
      setPickHint(true);
      return;
    }
    void (intent === 'ads' ? run() : track());
  };

  return (
    <div>
      {/* ---- search-first hero ---- */}
      <div className={`spy-hero${searched ? ' compact' : ''}`}>
        <div className="page-eyebrow" style={{ marginInline: 'auto' }}>{t('spy_eyebrow')}</div>
        <h1 className="page-title">{t('spy_title')}</h1>
        <p className="page-lede" style={{ marginInline: 'auto' }}>{t('spy_lede')}</p>
      </div>

      {/* ---- the composer ---- */}
      <form className="composer" onSubmit={submit}>
        <div className="composer-field">
          <IconSearch size={19} />
          <input
            aria-label={t('spy_input_label')}
            placeholder={t('spy_placeholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={busy}
            dir="auto"
            autoComplete="off"
            enterKeyHint="search"
          />
          {query ? (
            <button type="button" className="composer-clear" aria-label={t('recent_clear')} onClick={() => { setQuery(''); setItems(null); setHits(null); setError(null); }}>
              <IconClose size={15} />
            </button>
          ) : null}
        </div>

        <div className="composer-row2">
          <div className={`seg${pickHint && !platform ? ' nudge' : ''}`} role="group" aria-label={t('platform')}>
            {PLATFORMS.map((p) => {
              const Mark = p.Mark;
              return (
                <button
                  key={p.key}
                  type="button"
                  className={platform === p.key ? 'on' : ''}
                  onClick={() => { setPlatform(p.key); setPickHint(false); }}
                  disabled={busy || tracking}
                  aria-pressed={platform === p.key}
                >
                  {Mark ? <Mark size={13} /> : null}
                  {p.label}
                </button>
              );
            })}
          </div>
          <span className="spacer" />
          {pickHint && !platform ? (
            <span className="pick-hint" role="status">{t('spy_pick_platform')}</span>
          ) : null}
          <div className="seg seg-mini" role="group" aria-label={t('spy_intent')}>
            <button type="button" className={intent === 'ads' ? 'on' : ''} onClick={() => setIntent('ads')} aria-pressed={intent === 'ads'}>
              {t('spy_intent_ads')}
            </button>
            <button type="button" className={intent === 'track' ? 'on' : ''} onClick={() => setIntent('track')} aria-pressed={intent === 'track'}>
              {t('spy_intent_track')}
            </button>
          </div>
          <button className="abtn abtn-primary abtn-lg" type="submit" disabled={busy || tracking || !query.trim()}>
            {busy || tracking ? <span className="bspin" /> : <IconSearch size={17} />}
            {busy || tracking ? t('loading') : t('spy_go')}
          </button>
        </div>
      </form>

      {/* ---- first-use: examples + the user's own recent searches ---- */}
      {!searched && !busy && !tracking ? (
        <>
          <div className="try-row" style={{ justifyContent: 'center' }}>
            <span className="try-label">{t('try_examples')}:</span>
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" className="try-chip" onClick={() => { setQuery(ex); run(ex); }}>
                {ex}
              </button>
            ))}
          </div>

          {recent.length ? (
            <section className="recent-panel" style={{ maxWidth: 620, marginInline: 'auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}>
                <span className="sec-label" style={{ margin: 0 }}>{t('recent_title')}</span>
                <span style={{ flex: 1 }} />
                <button className="recent-clear" onClick={() => { localStorage.removeItem(RECENT_KEY); setRecent([]); }}>
                  {t('recent_clear')}
                </button>
              </div>
              <div className="recent-list">
                {recent.map((r, i) => (
                  <button
                    key={`${r.q}:${r.platform}:${i}`}
                    className="recent-item"
                    onClick={() => {
                      setQuery(r.q);
                      if (r.platform) setPlatform(r.platform);
                      run(r.q, r.platform || undefined);
                    }}
                  >
                    <IconClock size={15} />
                    <span className="recent-q">{r.q}</span>
                    {r.platform ? (
                      <span className="recent-plat">
                        <PlatformTag source={r.platform} size={12} />
                      </span>
                    ) : null}
                    <span className="spacer" />
                    <IconArrowUpRight size={15} className="recent-go" />
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          <div className="intro-grid">
            <div className="intro-item">
              <span className="intro-ico"><IconRadar size={16} /></span>
              <p>{t('intro_1')}</p>
            </div>
            <div className="intro-item">
              <span className="intro-ico"><IconZap size={16} /></span>
              <p>{t('intro_2')}</p>
            </div>
            <div className="intro-item">
              <span className="intro-ico"><IconBookmark size={16} /></span>
              <p>{t('intro_3')}</p>
            </div>
          </div>
        </>
      ) : null}

      {/* ---- searching: skeletons ---- */}
      {busy ? (
        <div className="creative-grid" style={{ marginTop: 30 }} aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => (
            <div className="sk-creative" key={i}>
              <div className="sk sk-thumb" />
              <div className="sk-body">
                <div className="sk" style={{ height: 12, width: '55%' }} />
                <div className="sk" style={{ height: 12, width: '92%' }} />
                <div className="sk" style={{ height: 12, width: '70%' }} />
                <div className="sk" style={{ height: 26, width: '45%', borderRadius: 8 }} />
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {tracking ? <div className="center-page"><Spinner label={t('track_heading')} /></div> : null}

      {/* ---- reverse tracking: honest empty state (no silent blank) ---- */}
      {hits !== null && !hits.length && !tracking && !busy ? (
        <div className="state-panel">
          <span className="state-ico"><IconInbox size={21} /></span>
          <p className="state-title">{t('track_none_title')}</p>
          <p className="state-hint">{t('track_none_hint')}</p>
        </div>
      ) : null}

      {/* ---- error ---- */}
      {error && !busy ? (
        <div className="err-inline" role="alert">
          <IconAlert size={17} />
          <span style={{ flex: 1 }}>{error}</span>
          <button className="abtn abtn-sm abtn-ghost" onClick={() => run()}>{t('retry')}</button>
        </div>
      ) : null}

      {/* ---- reverse tracking: accounts discovered from a name/handle ---- */}
      {hits && hits.length ? (
        <section className="found-panel">
          <h4 className="found-head">
            <IconRadar size={16} />
            {t('track_found')} <span className="count">({hits.length})</span>
          </h4>
          <div className="found-grid">
            {hits.map((h, i) => (
              <div className="found-row" key={`${h.platform}:${h.handle}:${i}`}>
                <PlatformTag source={h.platform} />
                <span className="found-meta">
                  <span className="found-handle">@{h.handle.replace(/^@+/, '')}</span>
                </span>
                <span className="found-actions">
                  <a className="abtn abtn-sm abtn-ghost" href={h.url} target="_blank" rel="noreferrer noopener" aria-label={`${t('track_open')} @${h.handle}`}>
                    <IconExternal size={14} />
                  </a>
                  <button
                    className="abtn abtn-sm abtn-primary"
                    onClick={() => {
                      // scoop on the account's OWN platform, not whatever is selected
                      const plat = PLATFORMS.some((p) => p.key === h.platform) ? h.platform : platform;
                      setPlatform(plat);
                      setQuery(h.handle);
                      run(h.handle, plat);
                    }}
                  >
                    {t('track_scoop')}
                  </button>
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* ---- results ---- */}
      {items && items.length ? (
        <>
          <div className="results-head">
            <span className="results-q">“{query.trim()}”</span>
            <span className="results-meta">
              · {PLATFORMS.find((p) => p.key === platform)?.label ?? platform} · {t('results_count', { n: String(visible.length) })}
            </span>
            <span className="spacer" />
            {remaining !== null ? (
              <span className="usage-chip">{t('remaining_today')}: <b>{remaining}</b></span>
            ) : null}
          </div>

          <div className="results-tools">
            <button className={`achip${typeFilter === 'all' ? ' on' : ''}`} onClick={() => setTypeFilter('all')}>{t('type_all')}</button>
            <button className={`achip${typeFilter === 'video' ? ' on' : ''}`} onClick={() => setTypeFilter('video')}>{t('type_video')}</button>
            <button className={`achip${typeFilter === 'image' ? ' on' : ''}`} onClick={() => setTypeFilter('image')}>{t('type_image')}</button>
            <span className="spacer" />
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12.5, color: 'var(--atext-dim)', fontWeight: 600 }}>{t('sort_label')}</span>
              <select className="aselect" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                <option value="recent">{t('sort_recent')}</option>
                <option value="views">{t('sort_views')}</option>
                <option value="likes">{t('sort_likes')}</option>
              </select>
            </label>
          </div>

          {visible.length ? (
            <div className="creative-grid">
              {visible.map((it) => (
                <CreativeCard
                  key={it.id}
                  item={it}
                  saved={savedIds.has(it.id)}
                  onSave={() => save(it)}
                  onAnalyze={() => analyze(it)}
                  analyzing={analyzing === it.id}
                  analyzingLabel={t('analyzing')}
                  analyzeLabel={t('analyze')}
                  openLabel={t('open_source')}
                  saveLabel={t('save_ad')}
                />
              ))}
            </div>
          ) : (
            <div className="state-panel">
              <span className="state-ico"><IconInbox size={21} /></span>
              <p className="state-title">{t('state_empty_title')}</p>
              <p className="state-hint">{t('state_empty_hint')}</p>
            </div>
          )}
        </>
      ) : items && !items.length && !busy ? (
        <div className="state-panel">
          <span className="state-ico"><IconInbox size={21} /></span>
          <p className="state-title">{t('state_empty_title')}</p>
          <p className="state-hint">{t('state_empty_hint')}</p>
        </div>
      ) : null}

      {reportData && report ? (
        <Modal onClose={() => { setReport(null); setReportData(null); }}>
          <AnalysisReport
            key={report.id}
            result={reportData}
            itemText={report.text}
            onSaved={() => push(t('save_ok'))}
          />
        </Modal>
      ) : null}
    </div>
  );
}
