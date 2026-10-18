// Brand profile — feeds the remix engine and the Agent. Concise form +
// document upload (≤3 files: PDF/Word/Excel/text) that extracts a full
// brand kit A→Z via /brandkit/generate (LLM when NIM keys exist, honest
// deterministic heuristics otherwise). kitSource records where it came from.
import React, { useEffect, useRef, useState } from 'react';
import { api, Brand, BrandKit, friendlyError } from '../../api';
import { useLang } from '../../i18n';
import { useToast } from '../../ui';
import { parseDoc, SUPPORTED } from '../../lib/docText';
import { IconTag, IconPaperclip, IconClose, IconFile } from '../../icons';

interface DocChip {
  name: string;
  chars: number;
  text: string;
}

export default function BrandPage() {
  const { t, lang } = useLang();
  const [brand, setBrand] = useState<Brand>({ name: '', description: '', niche: '', tone: '' });
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [docs, setDocs] = useState<DocChip[]>([]);
  const [reading, setReading] = useState(false);
  const [building, setBuilding] = useState(false);
  const [kitFrom, setKitFrom] = useState('');
  const [, push] = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.brandGet().then((r) => {
      if (r.brand) {
        setBrand(r.brand);
        setKitFrom(r.brand.kitSource ?? '');
      }
    }).catch(() => undefined).finally(() => setLoaded(true));
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      await api.brandSet(brand);
      localStorage.setItem('adspyer_brand', JSON.stringify(brand));
      push(t('brand_saved_ok'));
    } catch {
      push(t('err_generic'));
    } finally {
      setBusy(false);
    }
  };

  // ------------------------------------------------------------ uploads
  const supported = (name: string) => {
    const ext = name.split('.').pop()?.toLowerCase() ?? '';
    return (SUPPORTED as readonly string[]).includes(ext);
  };

  const onFiles = async (list: FileList) => {
    const picked = Array.from(list);
    if (docs.length + picked.length > 3) {
      push(t('brand_docs_capped'));
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    setReading(true);
    for (const f of picked) {
      if (!supported(f.name)) {
        push(t('brand_docs_unsupported').replace('{name}', f.name));
        continue;
      }
      try {
        const parsed = await parseDoc(f);
        if (!parsed.text.trim()) {
          push(t('agent_files_empty').replace('{name}', f.name));
          continue;
        }
        setDocs((prev) => [...prev, { name: f.name, chars: parsed.chars, text: parsed.text }]);
      } catch {
        push(t('agent_files_badtype').replace('{name}', f.name));
      }
    }
    setReading(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const removeDoc = (name: string) => setDocs((prev) => prev.filter((d) => d.name !== name));

  const buildKit = async () => {
    setBuilding(true);
    try {
      const r = await api.brandkitGenerate({
        profile: {
          name: brand.name || undefined,
          description: brand.description || undefined,
          niche: brand.niche || undefined,
        },
        docs: docs.map((d) => ({ name: d.name, text: d.text })),
        lang,
      });
      const src = r.judgedBy === 'nvidia_ai' ? 'brandkit' : 'brandkit-heuristic';
      const merged = mergeKit(brand, r.kit, src);
      setBrand(merged);
      setKitFrom(src);
      await api.brandSet(merged);
      push(t(r.judgedBy === 'nvidia_ai' ? 'brand_kit_by_ai' : 'brand_kit_by_heuristic'));
    } catch (err) {
      push(t(friendlyError((err as Error & { code?: string }).code)));
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div>
      <div className="page-head page-head-row">
        <div>
          <p className="page-eyebrow">{t('nav_brand')}</p>
          <h1 className="page-title">{t('brand_heading')}</h1>
          <p className="page-lede">{t('brand_sub')}</p>
        </div>
        <span className="spacer" />
        <span className="state-ico" style={{ width: 40, height: 40, borderRadius: 12 }}>
          <IconTag size={18} />
        </span>
      </div>

      {loaded ? (
        <div className="brand-grid">
          <div className="panel" style={{ display: 'grid', gap: 16 }}>
            {/* documents */}
            <input
              ref={fileRef}
              type="file"
              hidden
              multiple
              accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.md,.csv,.json"
              onChange={(e) => {
                if (e.target.files?.length) onFiles(e.target.files);
              }}
            />
            <div className="brand-docs">
              <span className="afield-label">{t('brand_docs_label')}</span>
              <div className="brand-docs-row">
                <button type="button" className="abtn abtn-ghost" onClick={() => fileRef.current?.click()} disabled={reading || building}>
                  {reading ? <span className="bspin dim" /> : <IconPaperclip size={15} />}
                  {reading ? t('brand_docs_read') : t('brand_docs_pick')}
                </button>
                {docs.map((d) => (
                  <span className="agent-file" key={d.name}>
                    <IconFile size={13} />
                    <span className="agent-file-name" dir="ltr">{d.name}</span>
                    <span className="agent-file-meta">{t('brand_docs_chars').replace('{n}', String(d.chars))}</span>
                    <button type="button" onClick={() => removeDoc(d.name)} aria-label={t('recent_clear')}>
                      <IconClose size={12} />
                    </button>
                  </span>
                ))}
              </div>
              <span className="afield-hint">{t('brand_docs_hint')}</span>
            </div>

            <button className="abtn abtn-primary" disabled={building || reading || (!docs.length && !brand.description && !brand.name)} onClick={buildKit}>
              {building ? <span className="bspin" /> : null}
              {building ? t('brand_generating') : t('brand_generate')}
            </button>

            <label className="afield">
              <span className="afield-label">{t('brand_name')}</span>
              <input className="ainput" value={brand.name} onChange={(e) => setBrand({ ...brand, name: e.target.value })} />
            </label>
            <label className="afield">
              <span className="afield-label">{t('brand_desc')}</span>
              <textarea
                className="atextarea"
                style={{ minHeight: 100 }}
                value={brand.description}
                onChange={(e) => setBrand({ ...brand, description: e.target.value })}
              />
            </label>
            <label className="afield">
              <span className="afield-label">{t('niche')}</span>
              <input className="ainput" value={brand.niche} onChange={(e) => setBrand({ ...brand, niche: e.target.value })} />
            </label>
            <label className="afield">
              <span className="afield-label">{t('brand_tone')}</span>
              <input
                className="ainput"
                value={brand.tone}
                onChange={(e) => setBrand({ ...brand, tone: e.target.value })}
                placeholder="confident / واثق / playful"
              />
              <span className="afield-hint">{t('brand_sub')}</span>
            </label>

            {/* generated kit display */}
            {kitFrom && (brand.tagline || brand.character || brand.audience || brand.colors) ? (
              <div className="brand-kit card-soft">
                <div className="brand-kit-head">
                  <h4 style={{ margin: 0, fontSize: 14 }}>{t('brand_kit_title')}</h4>
                  <span className="agent-origin provided">{kitFrom === 'brandkit' ? t('brand_kit_by_ai') : t('brand_kit_by_heuristic')}</span>
                </div>
                <div className="brand-kit-grid">
                  {brand.tagline ? <div><span className="afield-label">{t('brand_kit_tagline')}</span><p>{brand.tagline}</p></div> : null}
                  {brand.tone ? <div><span className="afield-label">{t('brand_kit_voice')}</span><p>{brand.tone}</p></div> : null}
                  {brand.character ? <div><span className="afield-label">{t('brand_kit_character')}</span><p>{brand.character}</p></div> : null}
                  {brand.audience ? <div><span className="afield-label">{t('brand_kit_audience')}</span><p>{brand.audience}</p></div> : null}
                  {brand.keywords?.length ? (
                    <div><span className="afield-label">{t('brand_kit_keywords')}</span><p>{brand.keywords.join(' · ')}</p></div>
                  ) : null}
                  {brand.colors ? (
                    <div>
                      <span className="afield-label">{t('brand_kit_colors')}</span>
                      <span className="brand-kit-colors">
                        <span className="brand-swatch" style={{ background: brand.colors.primary }} />
                        <code dir="ltr">{brand.colors.primary}</code>
                        <span className="brand-swatch" style={{ background: brand.colors.secondary }} />
                        <code dir="ltr">{brand.colors.secondary}</code>
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="abtn abtn-primary" disabled={busy} onClick={save}>
                {busy ? <span className="bspin" /> : null}
                {t('brand_save')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function mergeKit(base: Brand, kit: BrandKit, source: string): Brand {
  return {
    ...base,
    name: kit.name || base.name,
    tagline: kit.tagline || base.tagline,
    niche: kit.niche?.toLowerCase() || base.niche,
    tone: kit.tone || base.tone,
    description: kit.description || base.description,
    character: kit.character || base.character,
    audience: kit.audience || base.audience,
    colors: kit.colors ?? base.colors,
    keywords: kit.keywords?.length ? kit.keywords : base.keywords,
    kitSource: source,
  };
}
