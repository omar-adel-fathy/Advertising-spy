// Client-side analytics beacon: page views, clicks, time on page, JS errors.
// Sent to /api/track (admin-only data). Never captures input values or passwords.
const VID_KEY = 'adspyer_vid';
const SID_KEY = 'adspyer_sid';

function rid(): string {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function stored(store: Storage, key: string): string {
  try {
    let v = store.getItem(key);
    if (!v) {
      v = rid();
      store.setItem(key, v);
    }
    return v;
  } catch {
    return 'anon';
  }
}

export const visitorId = () => stored(localStorage, VID_KEY);
export const sessionId = () => stored(sessionStorage, SID_KEY);

export const trackHeaders = (): Record<string, string> => ({ 'X-Visitor-Id': visitorId(), 'X-Session-Id': sessionId() });

interface Ev {
  kind: 'pageview' | 'event' | 'error';
  name: string;
  path: string;
  ref?: string;
  detail?: unknown;
}

let queue: Ev[] = [];
let timer: number | undefined;

function flush(useBeacon = false) {
  if (!queue.length) return;
  const payload = JSON.stringify({ vid: visitorId(), sid: sessionId(), lang: navigator.language, events: queue.splice(0, 20) });
  try {
    if (useBeacon && navigator.sendBeacon) {
      navigator.sendBeacon('/api/track', new Blob([payload], { type: 'application/json' }));
    } else {
      fetch('/api/track', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(() => {});
    }
  } catch {
    /* ignore */
  }
  if (queue.length) flush(useBeacon);
}

export function track(kind: Ev['kind'], name: string, detail?: unknown, extra?: Partial<Ev>) {
  if (location.pathname.startsWith('/admin')) return; // operator traffic is not visitor traffic
  queue.push({ kind, name, path: location.pathname + location.search, detail, ...extra });
  window.clearTimeout(timer);
  timer = window.setTimeout(() => flush(), 5000);
}

let lastPath = '';
let pageStart = Date.now();

function leavePage() {
  if (!lastPath) return;
  const seconds = Math.round((Date.now() - pageStart) / 1000);
  if (seconds >= 3) queue.push({ kind: 'event', name: 'time_on_page', path: lastPath, detail: { seconds } });
}

export function trackPageview(path: string) {
  if (path === lastPath) return;
  leavePage();
  const first = !lastPath;
  lastPath = path;
  pageStart = Date.now();
  const u = new URL(location.href);
  const utm: Record<string, string> = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref', 'gclid', 'fbclid', 'ttclid']) {
    const v = u.searchParams.get(k);
    if (v) utm[k] = v;
  }
  track('pageview', 'page', {
    title: document.title,
    screen: `${screen.width}x${screen.height}`,
    viewport: `${innerWidth}x${innerHeight}`,
    dpr: window.devicePixelRatio,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    langs: navigator.languages?.slice(0, 3),
    theme: document.documentElement.dataset.theme ?? undefined,
    entry: first || undefined,
    ...(Object.keys(utm).length ? { utm } : {}),
  }, { path, ref: first ? document.referrer : undefined });
}

export function initTracker() {
  window.addEventListener('error', (e) => track('error', 'js.error', { message: e.message, src: e.filename?.split('/').pop(), line: e.lineno, col: e.colno }));
  window.addEventListener('unhandledrejection', (e) => track('error', 'js.unhandled', { message: String((e.reason as Error)?.message ?? e.reason).slice(0, 300) }));
  document.addEventListener(
    'click',
    (e) => {
      const el = (e.target as HTMLElement | null)?.closest?.('button, a, [role="button"], [data-track]') as HTMLElement | null;
      if (!el) return;
      const label = (el.getAttribute('data-track') || el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      const href = el instanceof HTMLAnchorElement ? el.getAttribute('href') ?? undefined : undefined;
      if (!label && !href) return;
      track('event', 'click', { label, href, tag: el.tagName.toLowerCase() });
    },
    true,
  );
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      leavePage();
      pageStart = Date.now();
      flush(true);
    }
  });
  window.addEventListener('pagehide', () => {
    leavePage();
    flush(true);
  });
}
