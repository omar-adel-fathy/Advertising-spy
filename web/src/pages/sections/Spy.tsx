// Spy — competitor research. Search-first page: a single strong composer,
// honest first-use state (examples + the user's own recent searches), and a
// creative grid fed by the real platform integrations. All original
// capabilities are preserved: per-item AI analysis, reverse account tracking,
// the landing hand-off (?q=&mode=direct|ai|track&run=1) and daily limits.
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, AnalysisResult, friendlyError, MediaItem, Advertiser } from '../../api';
import { useLang } from '../../i18n';
import { Modal, Spinner, useToast } from '../../ui';
import { APP_PLATFORMS, PlatformTag } from '../../lib/platforms';
import { AnalysisModal } from '../../components/AnalysisReport';
import CreativeCard from '../../components/CreativeCard';
import AdViewer from '../../components/AdViewer';
import { shortNum } from '../../ui';
import {
  IconSearch, IconExternal, IconClock, IconAlert, IconInbox, IconClose,
  IconArrowUpRight, IconZap, IconBookmark, IconRadar,
} from '../../icons';

const PLATFORMS = APP_PLATFORMS;

const EXAMPLES = ['nike', '@sennheiser', '#skincare', 'running shoes'];

// Ad Library countries offered in the picker (ALL = worldwide, like Meta's default)
const COUNTRIES = ['ALL', 'EG', 'SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'JO', 'MA', 'DZ', 'TN', 'IQ', 'LB', 'US', 'GB', 'CA', 'AU', 'FR', 'DE', 'TR', 'IN'];
const COUNTRY_KEY = 'adspyer_country';

interface ProfileHit {
  platform: string;
  handle: string;
  url: string;
  pageId?: string;
  avatar?: string;
}

interface RecentEntry {
  q: string;
  platform: string;
  /** Meta: the advertiser page that was picked (re-runs skip the picker) */
  pageId?: string;
  igUsername?: string;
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

function countryName(code: string, lang: string, allLabel: string): string {
  if (code === 'ALL') return allLabel;
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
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
  const [report, setReport] = useState<{ item: MediaItem; result: AnalysisResult } | null>(null);
  const [sort, setSort] = useState<SortKey>('recent');
  const [typeFilter, setTypeFilter] = useState<'all' | 'video' | 'image'>('all');
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [recent, setRecent] = useState<RecentEntry[]>(loadRecent);
  // one search bar, one button: the intent chips choose ads vs accounts
  const [intent, setIntent] = useState<'ads' | 'track'>('ads');
  const [pickHint, setPickHint] = useState(false);
  const [country, setCountry] = useState<string>(() => localStorage.getItem(COUNTRY_KEY) || 'ALL');
  // Meta advertiser-first flow: search -> pick the page -> that page's ads (+ its organic IG posts)
  const [advertisers, setAdvertisers] = useState<Advertiser[] | null>(null);
  const [advBusy, setAdvBusy] = useState(false);
  const [picked, setPicked] = useState<{ pageId: string; name: string; avatar?: string; igUsername?: string; likes?: number } | null>(null);
  const [tab, setTab] = useState<'paid' | 'organic'>('paid');
  const [organic, setOrganic] = useState<MediaItem[] | null>(null);
  const [organicBusy, setOrganicBusy] = useState(false);
  const [viewer, setViewer] = useState<MediaItem | null>(null);
  const [, push] = useToast();

  useEffect(() => {
    try {
      localStorage.setItem(COUNTRY_KEY, country);
    } catch {
      /* convenience only */
    }
  }, [country]);

  const searched = items !== null || hits !== null || error !== null || advertisers !== null;

  const resetResults = () => {
    setItems(null);
    setHits(null);
    setError(null);
    setAdvertisers(null);
    setPicked(null);
    setOrganic(null);
    setTab('paid');
  };

  /** Step 1 (Meta): which advertiser page? Falls back to keyword search when nothing resolves. */
  const findAdvertisers = async (q?: string, auto = false): Promise<MediaItem[]> => {
    const target = (q ?? query).trim().replace(/^@/, '');
    if (!target) return [];
    resetResults();
    setAdvBusy(true);
    try {
      const r = await api.spyAdvertisers(target, country);
      if (!r.items.length) {
        push(t('adv_none'));
        return await run(target, 'meta');
      }
      if (auto) return await pickAdvertiser(r.items[0], target);
      setAdvertisers(r.items);
      return [];
    } catch {
      // resolver down -> the keyword search still works
      return await run(target, 'meta');
    } finally {
      setAdvBusy(false);
    }
  };

  /** Step 2 (Meta): the picked page's ads only — exactly what the Ad Library shows. */
  const pickAdvertiser = async (a: { pageId: string; name: string; avatar?: string; igUsername?: string; likes?: number }, q?: string) => {
    setPicked(a);
    setTab('paid');
    setOrganic(null);
    setAdvertisers(null);
    setHits(null);
    return run(q ?? a.name, 'meta', { pageId: a.pageId, igUsername: a.igUsername });
  };

  const loadOrganic = async () => {
    setTab('organic');
    if (organic !== null || !picked?.igUsername) return;
    setOrganicBusy(true);
    try {
      const r = await api.spyLookup('instagram', `@${picked.igUsername}`);
      setOrganic(r.items);
      setRemaining(r.remainingToday);
    } catch (err) {
      push(t(friendlyError((err as Error & { code?: string }).code)));
      setOrganic([]);
    } finally {
      setOrganicBusy(false);
    }
  };

  const run = async (q?: string, plat?: string, opts?: { pageId?: string; igUsername?: string }): Promise<MediaItem[]> => {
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
      const r = await api.spyLookup(p, target, p === 'meta' ? { pageId: opts?.pageId, country } : undefined);
      setItems(r.items);
      setRemaining(r.remainingToday);
      setRecent(pushRecent({ q: target, platform: p, ...(opts?.pageId ? { pageId: opts.pageId, igUsername: opts.igUsername } : {}) }));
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

  /** Recents / examples: Meta queries go through the advertiser picker unless a page is already known. */
  const search = (q: string, plat: string, pageId?: string, igUsername?: string) => {
    if (plat === 'meta' && pageId) return pickAdvertiser({ pageId, name: q, igUsername }, q);
    if (plat === 'meta') return findAdvertisers(q);
    resetResults();
    return run(q, plat);
  };

  const analyze = async (item: MediaItem) => {
    if (analyzing) return;
    setAnalyzing(item.id);
    try {
      const r = await api.analyzeScript({ text: item.caption || item.title, lang, item });
      setViewer(null);
      setReport({ item, result: r.result });
      setRemaining(r.remainingToday);
    } catch (err) {
      const e = err as Error & { code?: string };
      push(e.name === 'TimeoutError' || e.name === 'AbortError' ? t('analysis_timeout') : t(friendlyError(e.code)));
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
        // the whole creative, so Saved can show + play + download it later
        item: { ...item, caption: (item.caption || '').slice(0, 2000) },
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
        // auto flows cannot wait for a pick: take the top advertiser match
        const got = plat === 'meta' ? await findAdvertisers(q0, true) : await run(q0, plat);
        if (mode0 === 'ai' && got.length) await analyze(got[0]);
      }
    })();
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = tab === 'organic' && picked ? organic : items;
  const visible = useMemo(() => {
    let arr = shown ?? [];
    if (typeFilter !== 'all') arr = arr.filter((x) => x.type === typeFilter);
    if (sort === 'views') arr = [...arr].sort((a, b) => b.metrics.views - a.metrics.views);
    else if (sort === 'likes') arr = [...arr].sort((a, b) => b.metrics.likes - a.metrics.likes);
    return arr;
  }, [shown, sort, typeFilter]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || tracking || advBusy || !query.trim()) return;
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
    if (intent === 'ads' && platform === 'meta') {
      void findAdvertisers();
      return;
    }
    if (intent === 'ads') resetResults();
    void (intent === 'ads' ? run() : track());
  };

  const busyAny = busy || tracking || advBusy;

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
            disabled={busyAny}
            dir="auto"
            autoComplete="off"
            enterKeyHint="search"
          />
          {query ? (
            <button type="button" className="composer-clear" aria-label={t('recent_clear')} onClick={() => { setQuery(''); resetResults(); }}>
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
                  disabled={busyAny}
                  aria-pressed={platform === p.key}
                >
                  {Mark ? <Mark size={13} /> : null}
                  {p.label}
                </button>
              );
            })}
          </div>
          {platform === 'meta' ? (
            <label className="country-pick" title={t('country')}>
              <span className="sr-only">{t('country')}</span>
              <select className="aselect" value={country} onChange={(e) => setCountry(e.target.value)} disabled={busyAny}>
                {COUNTRIES.map((cc) => (
                  <option key={cc} value={cc}>{countryName(cc, lang, t('country_all'))}</option>
                ))}
              </select>
            </label>
          ) : null}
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
          <button className="abtn abtn-primary abtn-lg" type="submit" disabled={busyAny || !query.trim()}>
            {busyAny ? <span className="bspin" /> : <IconSearch size={17} />}
            {busyAny ? t('loading') : t('spy_go')}
          </button>
        </div>
      </form>

      {/* ---- first-use: examples + the user's own recent searches ---- */}
      {!searched && !busyAny ? (
        <>
          <div className="try-row" style={{ justifyContent: 'center' }}>
            <span className="try-label">{t('try_examples')}:</span>
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" className="try-chip" onClick={() => { setQuery(ex); search(ex, platform || 'meta'); }}>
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
                      search(r.q, r.platform || platform || 'meta', r.pageId, r.igUsername);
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

      {/* ---- Meta step 1: pick the advertiser (the Ad Library suggestion list) ---- */}
      {advBusy ? <div className="center-page"><Spinner label={t('adv_pick_title')} /></div> : null}
      {advertisers && advertisers.length && !advBusy ? (
        <section className="found-panel adv-panel">
          <h4 className="found-head">
            <IconRadar size={16} />
            {t('adv_pick_title')} <span className="count">({advertisers.length})</span>
          </h4>
          <p className="adv-hint">{t('adv_pick_hint')}</p>
          <div className="adv-grid">
            {advertisers.map((a) => (
              <button key={a.pageId} type="button" className="adv-row" onClick={() => pickAdvertiser(a)}>
                {a.avatar ? <img src={a.avatar} alt="" referrerPolicy="no-referrer" loading="lazy" /> : <span className="adv-ph">{a.name.slice(0, 2)}</span>}
                <span className="adv-meta">
                  <span className="adv-name">
                    {a.name}
                    {a.verified ? <span className="adv-verified" aria-label="verified">✓</span> : null}
                  </span>
                  <span className="adv-sub">
                    {[a.category, a.likes ? t('adv_likes', { n: shortNum(a.likes) }) : '', a.igUsername ? t('adv_ig', { h: a.igUsername, n: shortNum(a.igFollowers) }) : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <IconArrowUpRight size={15} className="recent-go" />
              </button>
            ))}
          </div>
          <button type="button" className="abtn abtn-sm abtn-ghost adv-keyword" onClick={() => { setAdvertisers(null); run(query, 'meta'); }}>
            {t('adv_keyword_instead', { q: query.trim() })}
          </button>
        </section>
      ) : null}

      {/* ---- searching: skeletons ---- */}
      {busy || (organicBusy && tab === 'organic') ? (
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
                {h.avatar ? <img className="found-avatar" src={h.avatar} alt="" referrerPolicy="no-referrer" loading="lazy" /> : null}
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
                      if (h.platform === 'meta' && h.pageId) {
                        setPlatform('meta');
                        setQuery(h.handle);
                        pickAdvertiser({ pageId: h.pageId, name: h.handle, avatar: h.avatar });
                        return;
                      }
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
      {picked && items !== null && !busy ? (
        <div className="adv-picked">
          {picked.avatar ? <img src={picked.avatar} alt="" referrerPolicy="no-referrer" /> : <span className="adv-ph">{picked.name.slice(0, 2)}</span>}
          <span className="adv-name">{picked.name}</span>
          <div className="seg seg-mini" role="tablist">
            <button type="button" role="tab" className={tab === 'paid' ? 'on' : ''} aria-selected={tab === 'paid'} onClick={() => setTab('paid')}>
              {t('tab_paid')} {items ? `(${items.length})` : ''}
            </button>
            <button type="button" role="tab" className={tab === 'organic' ? 'on' : ''} aria-selected={tab === 'organic'} onClick={loadOrganic} disabled={!picked.igUsername} title={picked.igUsername ? `@${picked.igUsername}` : t('organic_no_ig')}>
              {t('tab_organic')} {organic ? `(${organic.length})` : ''}
            </button>
          </div>
          <span className="spacer" />
          <button type="button" className="abtn abtn-sm abtn-ghost" onClick={() => findAdvertisers(query)}>{t('adv_change')}</button>
        </div>
      ) : null}

      {shown && shown.length && !(organicBusy && tab === 'organic') ? (
        <>
          <div className="results-head">
            <span className="results-q">“{query.trim()}”</span>
            <span className="results-meta">
              · {tab === 'organic' && picked ? 'Instagram' : PLATFORMS.find((p) => p.key === platform)?.label ?? platform}
              {platform === 'meta' && tab === 'paid' ? ` · ${countryName(country, lang, t('country_all'))}` : ''} · {t('results_count', { n: String(visible.length) })}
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
                  onOpen={() => setViewer(it)}
                  runningLabel={it.runningDays ? t('running_days', { n: String(it.runningDays) }) : undefined}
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
      ) : shown && !shown.length && !busy && !organicBusy ? (
        <div className="state-panel">
          <span className="state-ico"><IconInbox size={21} /></span>
          <p className="state-title">{t('state_empty_title')}</p>
          <p className="state-hint">{t('state_empty_hint')}</p>
        </div>
      ) : null}

      {viewer ? (
        <AdViewer
          item={viewer}
          onClose={() => setViewer(null)}
          onAnalyze={() => analyze(viewer)}
          analyzing={analyzing === viewer.id}
          onSave={() => save(viewer)}
          saved={savedIds.has(viewer.id)}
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
    </div>
  );
}
