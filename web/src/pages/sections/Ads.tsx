// Ads — curated feed of admin-approved harvested ads. Browsing-first:
// real filters from the API, the same creative grid as Spy, quiet harvest action.
import React, { useEffect, useState } from 'react';
import { api, AnalysisResult, friendlyError, MediaItem } from '../../api';
import { useLang } from '../../i18n';
import { useToast } from '../../ui';
import { AnalysisModal } from '../../components/AnalysisReport';
import CreativeCard from '../../components/CreativeCard';
import AdViewer from '../../components/AdViewer';
import { APP_PLATFORMS } from '../../lib/platforms';
import { useSavedAds } from '../../lib/savedAds';
import { IconInbox, IconZap, IconAlert } from '../../icons';

export default function Ads() {
  const { t, lang } = useLang();
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [niches, setNiches] = useState<string[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [niche, setNiche] = useState('');
  const [source, setSource] = useState('');
  const [loadBusy, setLoadBusy] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [harvestBusy, setHarvestBusy] = useState(false);
  // id of the ad being analyzed — only that card spins, not the whole grid
  const [analyzing, setAnalyzing] = useState<string | null>(null);
  const [report, setReport] = useState<{ item: MediaItem; result: AnalysisResult } | null>(null);
  const [viewer, setViewer] = useState<MediaItem | null>(null);
  const [, push] = useToast();
  const { isSaved, toggle } = useSavedAds();

  const save = async (item: MediaItem) => {
    try {
      push((await toggle(item)) ? t('save_ok') : t('removed'));
    } catch (err) {
      push(t(friendlyError((err as Error & { code?: string }).code)));
    }
  };

  const load = async () => {
    setLoadBusy(true);
    setLoadError(false);
    try {
      const [feed, filters] = await Promise.all([api.adsFeed({ niche, source }), api.adsFilters()]);
      setItems(feed.items);
      setNiches(filters.niches);
      setSources(filters.sources);
    } catch {
      setLoadError(true);
      setItems([]);
    } finally {
      setLoadBusy(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [niche, source]);

  const harvest = async () => {
    if (!niche.trim()) {
      push(t('niche'));
      return;
    }
    setHarvestBusy(true);
    try {
      await api.harvest({ platform: source || 'tiktok', niche: niche.trim(), query: niche.trim() });
      push(t('coming_soon'));
      setTimeout(load, 400);
    } catch (err) {
      push(t(friendlyError((err as Error & { code?: string }).code)));
    } finally {
      setHarvestBusy(false);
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

  return (
    <div>
      <div className="page-head page-head-row">
        <div>
          <p className="page-eyebrow">{t('nav_ads')}</p>
          <h1 className="page-title">{t('ads_heading')}</h1>
          <p className="page-lede">{t('ads_sub')}</p>
        </div>
        <span className="spacer" />
        <button className="abtn abtn-ghost" onClick={harvest} disabled={harvestBusy}>
          {harvestBusy ? <span className="bspin dim" /> : <IconZap size={15} />}
          {t('harvest')}
        </button>
      </div>

      {/* filters — niche chips from the API + platform select */}
      <div className="results-tools" style={{ marginTop: 0 }}>
        <button className={`achip${!niche ? ' on' : ''}`} onClick={() => setNiche('')}>{t('all')}</button>
        {(niches ?? []).map((n) => (
          <button key={n} className={`achip${niche === n ? ' on' : ''}`} onClick={() => setNiche(n)}>{n}</button>
        ))}
        {(sources ?? []).length ? <span className="spacer" /> : null}
        <select className="aselect" value={source} onChange={(e) => setSource(e.target.value)} aria-label={t('source')}>
          <option value="">{t('platform_all')}</option>
          {APP_PLATFORMS.map((p) => (
            <option key={p.key} value={p.key}>{p.label}</option>
          ))}
        </select>
      </div>

      {loadBusy ? (
        <div className="creative-grid" aria-hidden="true">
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

      {loadError ? (
        <div className="err-inline" role="alert">
          <IconAlert size={17} />
          <span style={{ flex: 1 }}>{t('err_generic_load')}</span>
          <button className="abtn abtn-sm abtn-ghost" onClick={load}>{t('retry')}</button>
        </div>
      ) : null}

      {items && items.length ? (
        <div className="creative-grid">
          {items.map((it) => (
            <CreativeCard
              key={it.id}
              item={it}
              inReview={it.status === 'pending'}
              labelReview={t('ads_in_review')}
              saved={isSaved(it.id)}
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
      ) : !loadBusy && !loadError ? (
        <div className="state-panel">
          <span className="state-ico"><IconInbox size={21} /></span>
          <p className="state-title">{t('empty_ads')}</p>
        </div>
      ) : null}

      {viewer ? <AdViewer item={viewer} onClose={() => setViewer(null)} onAnalyze={() => analyze(viewer)} analyzing={analyzing === viewer.id} /> : null}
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
