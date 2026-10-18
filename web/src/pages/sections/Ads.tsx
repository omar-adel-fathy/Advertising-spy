// Ads — curated feed of admin-approved harvested ads. Browsing-first:
// real filters from the API, the same creative grid as Spy, quiet harvest action.
import React, { useEffect, useState } from 'react';
import { api, friendlyError, MediaItem } from '../../api';
import { useLang } from '../../i18n';
import { Modal, Spinner, useToast } from '../../ui';
import AnalysisReport from '../../components/AnalysisReport';
import CreativeCard from '../../components/CreativeCard';
import { APP_PLATFORMS } from '../../lib/platforms';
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
  const [analyzing, setAnalyzing] = useState(false);
  const [reportData, setReportData] = useState<Parameters<typeof AnalysisReport>[0]['result'] | null>(null);
  const [, push] = useToast();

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
    setAnalyzing(true);
    try {
      const r = await api.analyzeScript({ text: item.caption || item.title, lang, item });
      setReportData(r.result);
    } catch (err) {
      push(t(friendlyError((err as Error & { code?: string }).code)));
    } finally {
      setAnalyzing(false);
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
              onAnalyze={() => analyze(it)}
              analyzing={analyzing}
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

      {reportData ? (
        <Modal onClose={() => setReportData(null)}>
          <AnalysisReport result={reportData} itemText={reportData ? '' : undefined} />
        </Modal>
      ) : null}
    </div>
  );
}
