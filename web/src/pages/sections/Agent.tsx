// Agent — the app's home: a ChatGPT/Claude-style workspace that finds the
// user's competitors, reads the REAL creatives already stored in their
// workspace, and produces a downloadable ad plan. Nothing is invented: the
// backend (routes/agent.ts) only cites creatives and hooks that exist in D1.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, AgentReport, AgentStep, FoundAd, ChatSummary, friendlyError } from '../../api';
import AdEmbeds from '../../components/AdEmbed';
import { useLang } from '../../i18n';
import { useAuth } from '../../auth';
import { Portal, useToast } from '../../ui';
import { parseDoc as extractDocText } from '../../lib/docText';
import { applyKit, kitFromAnalysis } from '../../lib/brandKit';
import RichText from '../../components/RichText';
import { platformLabel, platformMark } from '../../lib/platforms';
import {
  IconPaperclip, IconMic, IconArrowUp, IconClose, IconFile, IconDownload,
  IconCopy, IconPrint, IconRadar, IconInbox, IconSpark, IconZap, IconHistory, IconPlus, IconTrash, IconBrain,
} from '../../icons';

interface Turn {
  role: 'user' | 'assistant';
  text?: string;
  report?: AgentReport;
  ads?: FoundAd[];
  judgedBy?: string;
  aiError?: string;
  /** attachment names carried by a user turn */
  files?: string[];
  /** small previews of images the user attached (shown in the bubble + history) */
  thumbs?: string[];
  meta?: { scanned: number; hooks: number; niche: string; nicheMatched?: boolean; livePulled?: number; liveQueries?: string[]; liveError?: string };
}

interface Attachment {
  /** stable identity — file names can collide within one pick */
  id: string;
  name: string;
  text: string;
  /** rendered page snapshots for image-only PDFs (AI reads them visually) */
  images?: string[];
  imageOnly?: boolean;
  /** small preview for image uploads */
  thumb?: string;
  /** true while parseDoc is still extracting — the chip shows a spinner */
  reading?: boolean;
}

/** Browser-side downscale so a phone photo becomes a ~150KB JPEG the vision model can read. */
async function shrinkImage(file: File, max: number, quality: number): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d');
  if (!g) throw new Error('NO_CANVAS');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL('image/jpeg', quality);
}

const SUGGEST_ICONS = [IconRadar, IconInbox, IconSpark, IconZap];

export default function Agent() {
  const { t, lang, rtl } = useLang();
  const { me } = useAuth();
  const [, push] = useToast();
  const [params, setParams] = useSearchParams();
  const askedRef = useRef(false);
  const turnsRef = useRef<Turn[]>([]);

  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'chat' | 'report'>('chat');
  const [busy, setBusy] = useState(false);
  const [greetName, setGreetName] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [listening, setListening] = useState(false);
  const [copyDone, setCopyDone] = useState(false);
  const [replies, setReplies] = useState(0);
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [liveAds, setLiveAds] = useState<FoundAd[]>([]);
  const [chatId, setChatId] = useState(() => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
  const [drawer, setDrawer] = useState(false);
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [memory, setMemory] = useState<string[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const firstName = () => {
    const raw = (me?.user.name || me?.user.email || '').trim();
    return raw.split(/[\s@._-]+/)[0] || '';
  };
  const started = turns.length > 0 || busy;
  /** a file is still being read in the browser — sending now would ship empty text */
  const parsing = files.some((f) => f.reading);

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  // follow the conversation: a new message always jumps to the bottom; live progress
  // (thinking steps, ads streaming in, images finishing loading) keeps following
  // unless the user scrolled up to read. Scrolling is instant on purpose: a smooth
  // scroll fires intermediate scroll events that read as "user scrolled away" and
  // used to unpin the thread after the first jump.
  const pinnedRef = useRef(true);
  const lastCountRef = useRef(0);
  const toBottom = () => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };
  const onThreadScroll = () => {
    const el = scrollRef.current;
    if (el) pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };
  useEffect(() => {
    const newTurn = turns.length !== lastCountRef.current;
    lastCountRef.current = turns.length;
    if (newTurn) pinnedRef.current = true;
    if (!pinnedRef.current) return;
    toBottom();
    requestAnimationFrame(toBottom); // again after layout
  }, [turns, busy, liveAds, steps]);
  // content that grows on its own (images, videos, expanding cards) — stay glued to the bottom
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (pinnedRef.current) toBottom();
    });
    const watch = () => Array.from(el.children).forEach((c) => ro.observe(c));
    watch();
    const mo = new MutationObserver(watch);
    mo.observe(el, { childList: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [started]);

  // the greeting speaks to the BUSINESS, not the personal Google account —
  // the brand name wins once the user has named their company
  useEffect(() => {
    api.brandGet().then((r) => setGreetName((r.brand?.name ?? '').trim())).catch(() => undefined);
  }, [replies]);

  // ------------------------------------------------------------ attachments
  const onFiles = async (list: FileList) => {
    const picked = Array.from(list);
    if (files.length + picked.length > 5) {
      push(t('agent_files_max'));
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    // placeholder chips appear instantly — attaching is never invisible even
    // while a big PDF is still being parsed
    const placeholders = picked.map((f) => ({ id: `f${Date.now()}${Math.random().toString(36).slice(2, 8)}`, name: f.name, text: '', reading: true as const }));
    setFiles((prev) => [...prev, ...placeholders]);
    picked.forEach((f, i) => {
      const ph = placeholders[i];
      const drop = () => setFiles((prev) => prev.filter((x) => x.id !== ph.id));
      const apply = (patch: Partial<Attachment>) =>
        setFiles((prev) => prev.map((x) => (x.id === ph.id ? { ...x, ...patch, reading: false } : x)));
      const task = (async () => {
        try {
          if (f.type.startsWith('image/')) {
            const [full, thumb] = await Promise.all([shrinkImage(f, 1280, 0.82), shrinkImage(f, 220, 0.7)]);
            apply({ name: f.name, text: '', images: [full], imageOnly: true, thumb });
            return;
          }
          const parsed = await extractDocText(f);
          if (!parsed.text.trim() && !parsed.images?.length) {
            drop();
            push(t('agent_files_empty').replace('{name}', f.name));
            return;
          }
          apply({ name: f.name, text: parsed.text, images: parsed.images, imageOnly: parsed.imageOnly });
        } catch {
          drop();
          push(t('agent_files_badtype').replace('{name}', f.name));
        }
      })();
      void task;
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  const removeFile = (id: string) => setFiles((prev) => prev.filter((f) => f.id !== id));

  // The file input is wired through a NATIVE change listener on purpose.
  // React's synthetic onChange is delegated and can drop change events from
  // file inputs in some browser builds — the native event always fires, so
  // the handler is bound directly to the element (latest onFiles via ref).
  const onFilesRef = useRef(onFiles);
  onFilesRef.current = onFiles;
  useEffect(() => {
    const inp = fileRef.current;
    if (!inp) return;
    const handler = (e: Event) => {
      const t = e.target as HTMLInputElement;
      if (t.files?.length) onFilesRef.current(t.files);
      // reset immediately so picking the same file again re-fires change
      t.value = '';
    };
    inp.addEventListener('change', handler);
    return () => inp.removeEventListener('change', handler);
  }, []);

  // ------------------------------------------------------------ voice
  const toggleVoice = () => {
    const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    const Ctor = (w.SpeechRecognition ?? w.webkitSpeechRecognition) as
      | (new (o?: object) => {
          lang: string;
          interimResults: boolean;
          onresult: ((e: { results: { 0: { 0: { transcript: string } } } }) => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        })
      | undefined;
    if (!Ctor) {
      push(t('err_generic'));
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new Ctor();
    rec.lang = lang === 'ar' ? 'ar-EG' : 'en-US';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const said = e.results?.[0]?.[0]?.transcript ?? '';
      if (said) setInput((v) => (v ? `${v} ${said}` : said));
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  // ------------------------------------------------------------ deliverable builders
  const reportToMarkdown = (r: AgentReport): string => {
    const en = lang !== 'ar';
    const L: string[] = [];
    L.push(`# AdSpyer — ${en ? 'Competitor Ad Plan' : 'خطة الإعلان'}`);
    if (r.summary) L.push('', r.summary);
    if (r.competitors.length) {
      L.push('', en ? '## Competitors' : '## المنافسين');
      for (const c of r.competitors) L.push(`- **${c.name}** — ${c.evidence}`);
    }
    if (r.marketPatterns.length) {
      L.push('', en ? '## Market patterns' : '## أنماط السوق');
      for (const p of r.marketPatterns) L.push(`- ${p}`);
    }
    if (r.hooks.length) {
      L.push('', en ? '## Winning hooks' : '## الهوكات الرابحة');
      for (const h of r.hooks) L.push(`- **${h.text}** (${h.type}, ${platformLabel(h.platform)}) — ${h.why}`);
    }
    if (r.objections.length) {
      L.push('', en ? '## Objections and fixes' : '## الاعتراضات والحلول');
      for (const o of r.objections) L.push(`- ${o.objection} → ${o.fix}`);
    }
    if (r.plan.length) {
      L.push('', en ? '## 7-day plan' : '## خطة 7 أيام');
      for (const s of r.plan) L.push(`- **${s.step} — ${s.action}**: ${s.detail}`);
    }
    return L.join('\n');
  };

  const markdownToHtml = (md: string): string => {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const out: string[] = [];
    let inList = false;
    for (const line of md.split('\n')) {
      if (/^#+ /.test(line)) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<h1>${esc(line.replace(/^#+ /, ''))}</h1>`);
      } else if (/^[-*] /.test(line)) {
        if (!inList) { out.push('<ul>'); inList = true; }
        out.push(`<li>${esc(line.replace(/^[-*] /, '')).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</li>`);
      } else if (line.trim()) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<p>${esc(line).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</p>`);
      }
    }
    if (inList) out.push('</ul>');
    return out.join('\n');
  };

  const download = (name: string, mime: string, data: string) => {
    const blob = new Blob([data], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const lastReport = [...turns].reverse().find((x) => x.report)?.report;

  const copyReport = async () => {
    if (!lastReport) return;
    try {
      await navigator.clipboard.writeText(reportToMarkdown(lastReport));
      setCopyDone(true);
      setTimeout(() => setCopyDone(false), 1600);
    } catch {
      push(t('err_generic'));
    }
  };

  const printReport = () => {
    if (!lastReport) return;
    const holder = document.getElementById('agent-print-holder');
    if (!holder) return;
    holder.innerHTML = `<div class="agent-print-doc">${markdownToHtml(reportToMarkdown(lastReport))}</div>`;
    window.print();
  };

  const applyToBrand = async () => {
    const rep = lastReport;
    if (!rep?.applyToBrand) return;
    const patch = kitFromAnalysis(
      {
        hookText: rep.applyToBrand.tagline ?? rep.hooks[0]?.text,
        recommendation: rep.summary,
        rewriteHook: rep.applyToBrand.tagline,
        hookOpener: rep.hooks[0]?.text,
        hookType: rep.hooks[0]?.type,
      },
      lang,
    );
    const merged = {
      ...patch,
      tone: rep.applyToBrand.tone ?? patch.tone,
      tagline: rep.applyToBrand.tagline ?? patch.tagline,
      niche: rep.applyToBrand.niche ?? patch.niche,
      description: rep.applyToBrand.description ?? patch.description,
      character: rep.applyToBrand.character ?? patch.character,
      audience: rep.applyToBrand.audience ?? patch.audience,
      colors: rep.applyToBrand.colors ?? patch.colors,
      keywords: rep.applyToBrand.keywords?.length ? rep.applyToBrand.keywords : patch.keywords,
    };
    try {
      const current = await api.brandGet();
      await applyKit(merged, current.brand);
      push(t('apply_to_brand_ok'));
    } catch (err) {
      push(t(friendlyError((err as Error & { code?: string }).code)));
    }
  };

  // ------------------------------------------------------------ history
  const saveChat = (id: string, all: Turn[]) => {
    const first = all.find((x) => x.role === 'user')?.text ?? '';
    void api.agentChatSave(id, first.slice(0, 70), all.slice(-60)).catch(() => undefined);
  };

  const openHistory = () => {
    setDrawer(true);
    api.agentChats().then((r) => setChats(r.chats)).catch(() => undefined);
    api.agentMemory().then((r) => setMemory(r.notes)).catch(() => undefined);
  };

  const newChat = () => {
    if (busy) return;
    setTurns([]);
    setChatId(`c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
    setDrawer(false);
  };

  const loadChat = async (id: string) => {
    if (busy) return;
    try {
      const r = await api.agentChatGet(id);
      setTurns(r.turns as Turn[]);
      setChatId(id);
      setDrawer(false);
    } catch {
      push(t('err_generic'));
    }
  };

  const deleteChat = async (id: string) => {
    await api.agentChatDelete(id).catch(() => undefined);
    setChats((prev) => prev.filter((c) => c.id !== id));
    if (id === chatId) newChat();
  };

  const patchAd = (turnIdx: number, n: number, patch: Partial<FoundAd>) => {
    const next = turnsRef.current.map((x, i) => (i === turnIdx && x.ads ? { ...x, ads: x.ads.map((a) => (a.n === n ? { ...a, ...patch } : a)) } : x));
    turnsRef.current = next;
    setTurns(next);
    saveChat(chatId, next);
  };

  // ------------------------------------------------------------ send
  const send = useCallback(
    async (raw?: string) => {
      const hasImg = files.some((f) => f.thumb && !f.reading);
      const message = (raw ?? input).trim() || (hasImg ? t('agent_img_default') : '');
      if (!message || busy || parsing) return;
      setInput('');
      // snapshot usable attachments only — never ship a still-reading file
      const sentFiles = files
        .filter((f) => !f.reading)
        .map((f) => ({ name: f.name, text: f.text, images: f.images ?? undefined, thumb: f.thumb }));
      if (sentFiles.length) setFiles([]);
      {
        const n: Turn[] = [...turnsRef.current, { role: 'user', text: message, files: sentFiles.filter((f) => !f.thumb).map((f) => f.name), thumbs: sentFiles.flatMap((f) => (f.thumb ? [f.thumb] : [])) }];
        turnsRef.current = n;
        setTurns(n);
      }
      setBusy(true);
      try {
        const history = turns
          .filter((x) => x.text)
          .slice(-10)
          .map((x) => ({ role: x.role as 'user' | 'assistant', text: x.text as string }));
        setSteps([]);
        setLiveAds([]);
        let seenAds: FoundAd[] = [];
        const onAds = (ads: FoundAd[]) => {
          seenAds = [...seenAds.filter((a) => !ads.some((b) => b.n === a.n)), ...ads];
          setLiveAds(seenAds);
        };
        const onStep = (st: AgentStep) =>
          setSteps((prev) => (prev.some((x) => x.id === st.id) ? prev.map((x) => (x.id === st.id ? st : x)) : [...prev, st]));
        const r = await api.agentRunStream({ message, mode, lang, attachments: sentFiles.map(({ name, text, images }) => ({ name, text, images })), history }, onStep, onAds);
        const meta = r.data;
        let after: Turn[];
        if (mode === 'chat' && r.chat) {
          after = [...turnsRef.current, { role: 'assistant', text: r.chat.text, judgedBy: r.chat.judgedBy, meta, ads: r.ads?.length ? r.ads : seenAds }];
        } else if (r.report) {
          after = [...turnsRef.current, { role: 'assistant', report: r.report, judgedBy: r.judgedBy, aiError: r.aiError, meta }];
        } else {
          throw new Error('EMPTY');
        }
        turnsRef.current = after;
        setTurns(after);
        saveChat(chatId, after);
        setReplies((n) => n + 1);
      } catch (err) {
        // a visible, persistent error bubble (a toast vanishes before it can be read)
        const code = (err as Error & { code?: string }).code;
        setTurns((prev) => [...prev, { role: 'assistant', text: `${t('agent_error_title')} — ${t(friendlyError(code))}${code ? ` (${code})` : ''}` }]);
      } finally {
        setSteps([]);
        setLiveAds([]);
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [input, busy, parsing, mode, lang, files, turns, chatId],
  );

  // hand-off from the landing search bar with the AI chip on: start researching right away
  useEffect(() => {
    const ask = (params.get('ask') ?? '').trim();
    if (!ask || askedRef.current) return;
    askedRef.current = true;
    setParams({}, { replace: true });
    void send(`Research "${ask.slice(0, 80)}": who they are, what they sell and how their ads look. Use real ads.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ------------------------------------------------------------ render
  const greetBase = greetName || firstName();
  const greet = greetBase ? t('agent_greeting').replace('{name}', greetBase) : t('agent_hero_fallback');

  return (
    <div className={`agent-page${started ? ' started' : ''}`}>
      <div id="agent-print-holder" aria-hidden="true" />

      <div className="agent-topbar">
        {started ? (
          <button type="button" className="abtn abtn-sm abtn-ghost" onClick={newChat} disabled={busy}>
            <IconPlus size={14} /> {t('agent_new_chat')}
          </button>
        ) : null}
        <button type="button" className="abtn abtn-sm abtn-ghost" onClick={openHistory}>
          <IconHistory size={14} /> {t('agent_history')}
        </button>
      </div>

      {drawer ? (
        <Portal>
          <div className="agent-drawer-back" onClick={() => setDrawer(false)} />
          <aside className="agent-drawer" dir={rtl ? 'rtl' : 'ltr'} aria-label={t('agent_history_title')}>
            <div className="agent-drawer-head">
              <span>{t('agent_history_title')}</span>
              <button type="button" className="save-btn" onClick={() => setDrawer(false)} aria-label={t('recent_clear')}>
                <IconClose size={16} />
              </button>
            </div>
            <div className="agent-drawer-body">
              <button type="button" className="abtn abtn-primary" onClick={newChat} disabled={busy}>
                <IconPlus size={14} /> {t('agent_new_chat')}
              </button>
              {chats.length ? (
                chats.map((c) => (
                  <div key={c.id} className={`agent-chat-row${c.id === chatId ? ' on' : ''}`}>
                    <button type="button" className="agent-chat-open" onClick={() => loadChat(c.id)}>
                      <b dir="auto">{c.title || '—'}</b>
                      <span>{c.updated_at.slice(0, 16).replace('T', ' ')}</span>
                    </button>
                    <button type="button" className="save-btn" onClick={() => deleteChat(c.id)} aria-label={t('agent_chat_delete')} title={t('agent_chat_delete')}>
                      <IconTrash size={14} />
                    </button>
                  </div>
                ))
              ) : (
                <p className="agent-empty">{t('agent_history_empty')}</p>
              )}
            </div>
            <div className="agent-mem">
              <h4><IconBrain size={13} /> {t('agent_memory_title')}</h4>
              {memory.length ? (
                <>
                  <ul>{memory.map((m, i) => <li key={i} dir="auto">{m}</li>)}</ul>
                  <button
                    type="button"
                    className="abtn abtn-sm abtn-ghost"
                    onClick={() => api.agentMemoryClear().then(() => setMemory([])).catch(() => undefined)}
                  >
                    {t('agent_memory_clear')}
                  </button>
                </>
              ) : (
                <p className="agent-empty">{t('agent_memory_empty')}</p>
              )}
            </div>
          </aside>
        </Portal>
      ) : null}

      {!started ? (
        <div className="agent-hero">
          <div className="agent-eye-wrap" aria-hidden="true">
            <AgentEye />
          </div>
          <h1 className="agent-greet">{greet}</h1>
          <p className="agent-hero-sub">{t('app_assistant')}</p>
        </div>
      ) : (
        <div className="agent-thread" ref={scrollRef} onScroll={onThreadScroll}>
          {turns.map((x, i) => (
            <div key={i} className={`agent-msg agent-msg-${x.role}`}>
              {x.role === 'user' ? (
                <div className="agent-bubble agent-bubble-user">
                  {x.thumbs?.length ? (
                    <div className="agent-msg-thumbs">
                      {x.thumbs.map((u, k) => (
                        <img key={k} src={u} alt="" />
                      ))}
                    </div>
                  ) : null}
                  <div>{x.text}</div>
                  {x.files && x.files.length ? (
                    <div className="agent-msg-files">
                      {x.files.map((name) => (
                        <span key={name} className="agent-msg-file" dir="ltr">
                          {name}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : x.report ? (
                <div className="agent-bubble agent-bubble-assistant">
                  <PlanReport report={x.report} judgedBy={x.judgedBy} aiError={x.aiError} />
                  <DownloadsBar
                    report={x.report}
                    onMd={() => download('adspyer-plan.md', 'text/markdown;charset=utf-8', reportToMarkdown(x.report!))}
                    onWord={() =>
                      download(
                        'adspyer-plan.doc',
                        'application/msword;charset=utf-8',
                        `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><meta name='ProgId' content='Word.Document'><meta name='Generator' content='AdSpyer'><!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]--><style>body{font-family:Calibri,Arial,sans-serif;}h1,h2,h3{color:#0f172a;}li{margin:4px 0;}</style></head><body dir="${rtl ? 'rtl' : 'ltr'}">${markdownToHtml(reportToMarkdown(x.report!))}</body></html>`,
                      )
                    }
                    onPrint={printReport}
                    onCopy={copyReport}
                    copyDone={copyDone}
                    onApply={applyToBrand}
                    hasApply={Boolean(x.report!.applyToBrand)}
                  />
                  {x.meta ? <DataReceipt meta={x.meta} /> : null}
                </div>
              ) : (
                <div className="agent-bubble agent-bubble-assistant">
                  <RichText text={x.text ?? ''} />
                  {x.ads?.length ? <AdEmbeds ads={x.ads} onPatch={(n, patch) => patchAd(i, n, patch)} /> : null}
                  {x.meta ? <DataReceipt meta={x.meta} /> : null}
                  {x.judgedBy === 'heuristic' ? <p className="agent-note">{t('agent_local_note')}</p> : null}
                </div>
              )}
            </div>
          ))}
          {busy ? <ThinkingBubble steps={steps} ads={liveAds} /> : null}
        </div>
      )}

      {!started ? (
        <div className="agent-suggest">
          {[1, 2, 3, 4].map((n, idx) => {
            const Icon = SUGGEST_ICONS[idx];
            return (
              <button key={n} className="agent-suggest-chip" onClick={() => send(t(`agent_suggest_${n}`))}>
                <Icon size={14} />
                {t(`agent_suggest_${n}`)}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="agent-dock" dir={rtl ? 'rtl' : 'ltr'}>
        <div className="agent-dock-inner">
          <div className="agent-mode-chips" role="radiogroup" aria-label={t('agent_mode_report')}>
            <button type="button" className={`agent-chip${mode === 'report' ? ' on' : ''}`} onClick={() => setMode('report')}>
              {t('agent_mode_report')}
            </button>
            <button type="button" className={`agent-chip${mode === 'chat' ? ' on' : ''}`} onClick={() => setMode('chat')}>
              {t('agent_mode_chat')}
            </button>
          </div>

          {files.length ? (
            <div className="agent-files">
              {files.map((f) => (
                <span className={`agent-file${f.reading ? ' reading' : ''}`} key={f.id}>
                  {f.thumb ? <img className="agent-file-thumb" src={f.thumb} alt="" /> : <IconFile size={13} />}
                  <span className="agent-file-name" dir="ltr">{f.name}</span>
                  <span className="agent-file-meta">
                    {f.reading
                      ? t('agent_files_reading')
                      : f.thumb
                        ? t('agent_files_photo')
                      : f.imageOnly && f.images?.length
                        ? t('agent_files_images').replace('{n}', String(f.images.length))
                        : t('brand_docs_chars').replace('{n}', String(f.text.length))}
                  </span>
                  {f.reading ? (
                    <span className="bspin dim agent-file-spin" aria-hidden="true" />
                  ) : (
                    <button type="button" onClick={() => removeFile(f.id)} aria-label={t('recent_clear')}>
                      <IconClose size={12} />
                    </button>
                  )}
                </span>
              ))}
            </div>
          ) : null}

          {listening ? (
            <div className="agent-listening" role="status">
              <span className="listening-bar" />
              <span className="listening-bar" />
              <span className="listening-bar" />
              {t('agent_listening')}
            </div>
          ) : null}

          <form
            className="agent-composer"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input
              ref={fileRef}
              id="agent-attach-input"
              type="file"
              className="agent-file-input"
              multiple
              accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.md,.csv,.json,image/*"
            />
            {/* label association opens the OS file dialog natively — no JS in
                the critical path; the button look lives on the label */}
            <label className="agent-tool agent-attach" htmlFor="agent-attach-input" aria-label={t('agent_attach')} title={t('agent_attach')}>
              <IconPaperclip size={17} />
            </label>
            <button
              type="button"
              className={`agent-tool${listening ? ' listening' : ''}`}
              onClick={toggleVoice}
              aria-label={t('agent_voice')}
              title={t('agent_voice')}
            >
              <IconMic size={17} />
            </button>
            <input
              ref={inputRef}
              className="agent-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? t('agent_listening') : t('agent_composer_ph')}
              dir="auto"
              onPaste={(e) => {
                const imgs = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
                if (imgs.length) {
                  e.preventDefault();
                  const dt = new DataTransfer();
                  imgs.forEach((f) => dt.items.add(f));
                  void onFilesRef.current(dt.files);
                }
              }}
              disabled={busy}
              aria-label={t('agent_composer_ph')}
            />
            <button type="submit" className="agent-send" disabled={busy || parsing || (!input.trim() && !files.some((f) => f.thumb))} aria-label={t('agent_send')}>
              {busy || parsing ? <span className="bspin" /> : <IconArrowUp size={17} />}
            </button>
          </form>
          <p className="agent-dock-hint">{t('agent_attach_note')}</p>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ parts

function AgentEye() {
  return (
    <div className="agent-eye">
      <svg viewBox="0 0 64 40" width="96" height="60" aria-hidden="true">
        <path d="M4 20 C 12 6, 52 6, 60 20 C 52 34, 12 34, 4 20 Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        <g className="agent-eye-p">
          <circle className="agent-eye-pupil" cx="32" cy="20" r="7" fill="currentColor" />
          <circle className="agent-eye-glint" cx="35" cy="17" r="2" fill="var(--abg)" />
        </g>
      </svg>
    </div>
  );
}

function ThinkingBubble({ steps, ads }: { steps: AgentStep[]; ads: FoundAd[] }) {
  const { t } = useLang();
  return (
    <div className="agent-msg agent-msg-assistant">
      <div className="agent-bubble agent-bubble-assistant agent-thinking agent-steps" aria-live="polite">
        {steps.length ? (
          <ul className="agent-step-list">
            {steps.map((s) => (
              <li key={s.id} className={`agent-step agent-step-${s.state}`}>
                {s.state === 'run' ? <span className="bspin" /> : <span className="agent-step-dot">{s.state === 'ok' ? '✓' : '!'}</span>}
                <span>{s.text}</span>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <span className="bspin" />
            <span>{t('agent_thinking')}</span>
          </>
        )}
        {ads.length ? <AdEmbeds ads={ads} /> : null}
      </div>
    </div>
  );
}

function DownloadsBar({
  report,
  onMd,
  onWord,
  onPrint,
  onCopy,
  copyDone,
  onApply,
  hasApply,
}: {  report: AgentReport;
  onMd: () => void;
  onWord: () => void;
  onPrint: () => void;
  onCopy: () => void;
  copyDone: boolean;
  onApply: () => void;
  hasApply: boolean;
}) {
  const { t } = useLang();
  void report;
  return (
    <div className="agent-downloads">
      {hasApply ? (
        <button className="abtn abtn-primary" onClick={onApply}>
          {t('apply_to_brand')}
        </button>
      ) : null}
      <span className="agent-downloads-label">{t('agent_downloads_label')}</span>
      <button className="abtn abtn-sm abtn-ghost" onClick={onMd}>
        <IconDownload size={14} /> {t('agent_btn_md')}
      </button>
      <button className="abtn abtn-sm abtn-ghost" onClick={onWord}>
        <IconDownload size={14} /> {t('agent_btn_word')}
      </button>
      <button className="abtn abtn-sm abtn-ghost" onClick={onPrint}>
        <IconPrint size={14} /> {t('agent_btn_print')}
      </button>
      <button className="abtn abtn-sm abtn-ghost" onClick={onCopy}>
        <IconCopy size={14} /> {copyDone ? t('saved') : t('agent_btn_copy')}
      </button>
    </div>
  );
}

function PlanReport({ report, judgedBy, aiError }: { report: AgentReport; judgedBy?: string; aiError?: string }) {
  const { t, lang } = useLang();
  const mark = (source: string) => {
    const M = platformMark(source);
    return M ? <M size={12} /> : null;
  };
  // errorcode 'NO_NIM_KEYS' = deployment simply has no AI keys; anything else
  // (RPM cooldown, bad JSON, 5xx…) = temporary — invite a retry
  const note =
    judgedBy === 'nvidia_ai'
      ? t('agent_ai_note')
      : aiError && aiError !== 'NO_NIM_KEYS'
        ? t('agent_local_note_busy')
        : t('agent_local_note');
  return (
    <div className="agent-plan">
      <p className="agent-plan-signal">{note}</p>
      <p className="agent-plan-summary">{report.summary}</p>

      <section>
        <h3>{t('agent_tool_competitors')}</h3>
        {report.competitors.length ? (
          <ul className="agent-list">
            {report.competitors.map((c, i) => (
              <li key={i}>
                <b>{c.name}</b>
                {c.evidence ? <span className="agent-dim sm"> · {c.evidence}</span> : null}
                <span className={`agent-origin${c.origin === 'provided' ? ' provided' : ''}`}>
                  {c.origin === 'provided' ? (lang === 'ar' ? 'منك' : 'yours') : (lang === 'ar' ? 'مكتشف' : 'discovered')}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="agent-empty">{t('agent_competitors_none')}</p>
        )}
      </section>

      {report.marketPatterns.length ? (
        <section>
          <h3>{t('agent_tool_patterns')}</h3>
          <ul className="agent-list">
            {report.marketPatterns.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {report.hooks.length ? (
        <section>
          <h3>{t('agent_tool_hooks')}</h3>
          <ul className="agent-list hooks">
            {report.hooks.map((h, i) => (
              <li key={i}>
                <span className="agent-hook-row">
                  {mark(h.platform)}
                  {h.platform ? <span className="agent-dim sm">{platformLabel(h.platform)}</span> : null}
                  <span className="agent-hook-type">{h.type}</span>
                </span>
                <b>“{h.text}”</b>
                <span className="agent-dim sm"> {h.why}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {report.objections.length ? (
        <section>
          <h3>{t('agent_tool_objections')}</h3>
          <ul className="agent-list">
            {report.objections.map((o, i) => (
              <li key={i}>
                <b>{o.objection}</b> → {o.fix}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {report.plan.length ? (
        <section>
          <h3>{t('agent_tool_plan')}</h3>
          <ul className="agent-plan-steps">
            {report.plan.map((s, i) => (
              <li key={i}>
                <span className="agent-step-tag">{s.step}</span>
                <b>{s.action}</b>
                <p className="agent-dim sm">{s.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/** What the turn actually scanned — keeps every verdict auditable. */
function DataReceipt({ meta }: { meta: { scanned: number; hooks: number; niche: string; nicheMatched?: boolean; livePulled?: number; liveQueries?: string[]; liveError?: string } }) {
  const { t } = useLang();
  return (
    <p className="agent-receipt">
      {meta.nicheMatched === false
        ? t('agent_data_note_nomatch')
            .replace('{n}', String(meta.scanned))
            .replace('{h}', String(meta.hooks))
            .replace('{niche}', meta.niche || '—')
        : t('agent_data_note').replace('{n}', String(meta.scanned)).replace('{h}', String(meta.hooks)).replace('{niche}', meta.niche || '—')}
      {meta.livePulled ? (
        <>
          {' · '}
          {t('agent_live_note').replace('{n}', String(meta.livePulled)).replace('{q}', meta.liveQueries?.[0] ?? '')}
        </>
      ) : null}
      {meta.liveError ? (
        <>
          {' · '}
          {t('agent_live_err').replace('{code}', meta.liveError)}
        </>
      ) : null}
    </p>
  );
}
