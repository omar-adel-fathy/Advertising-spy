// Authenticated application shell — sidebar (grouped nav), slim header, mobile
// drawer, account menu. The public landing (TopBar/Footer with the developer
// credit) is intentionally not rendered here; the app carries its own quiet
// legal footer line instead.
//
// The Agent is the app's home: `/app` renders every section STARTS here.
// Theme + language toggles live at the TOP (sidebar header on desktop, top
// bar on mobile); the account button shows the first name only.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, Route, Routes, useNavigate, useLocation } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { useLang } from '../i18n';
import { useTheme } from '../themeProvider';
import { DevCredit, LogoMark } from '../ui';
import '../app.css';
import {
  IconRadar, IconMonitorPlay, IconFlask, IconBookmark, IconTag,
  IconSun, IconMoon, IconGlobe, IconLogout, IconMenu, IconChevronDown, IconClose,
} from '../icons';
import Agent from './sections/Agent';
import Spy from './sections/Spy';
import Ads from './sections/Ads';
import ScriptLab from './sections/Script';
import Saved from './sections/Saved';
import BrandPage from './sections/Brand';

/** Nav with ONE highlight pill that glides to the active item (no per-item flash). */
function SlidingNav({ label, path, children }: { label: string; path: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const [pill, setPill] = useState<{ y: number; h: number; ready: boolean } | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      const el = ref.current?.querySelector<HTMLElement>('.app-nav-item.active');
      if (!el) return setPill(null);
      setPill((p) => ({ y: el.offsetTop, h: el.offsetHeight, ready: p?.ready ?? false }));
    };
    place();
    const raf = requestAnimationFrame(() => setPill((p) => (p ? { ...p, ready: true } : p)));
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', place);
    };
  }, [path]);
  return (
    <nav ref={ref} className="app-nav-slide" aria-label={label}>
      {pill ? <span className={`app-nav-pill${pill.ready ? ' ready' : ''}`} style={{ transform: `translateY(${pill.y}px)`, height: pill.h }} aria-hidden="true" /> : null}
      {children}
    </nav>
  );
}

type NavKey = 'nav_agent' | 'nav_spy' | 'nav_ads' | 'nav_script' | 'nav_saved' | 'nav_brand';
type NavItem = { path: string; labelKey: NavKey; Icon: typeof IconRadar; end?: boolean };

const ITEM_AGENT: NavItem = { path: '/app', labelKey: 'nav_agent', Icon: IconRadar, end: true };
const GROUPS: { labelKey: 'app_research' | 'app_workspace'; items: NavItem[] }[] = [
  {
    labelKey: 'app_research',
    items: [
      { path: '/app/spy', labelKey: 'nav_spy', Icon: IconRadar },
      { path: '/app/ads', labelKey: 'nav_ads', Icon: IconMonitorPlay },
    ],
  },
  {
    labelKey: 'app_workspace',
    items: [
      { path: '/app/script', labelKey: 'nav_script', Icon: IconFlask },
      { path: '/app/saved', labelKey: 'nav_saved', Icon: IconBookmark },
      { path: '/app/brand', labelKey: 'nav_brand', Icon: IconTag },
    ],
  },
];

const TITLES: Record<string, NavKey> = {
  agent: 'nav_agent',
  spy: 'nav_spy',
  ads: 'nav_ads',
  script: 'nav_script',
  saved: 'nav_saved',
  brand: 'nav_brand',
};

export default function AppShell() {
  const { t, lang, setLang } = useLang();
  const { theme, toggle: toggleTheme } = useTheme();
  const { me, refresh, signOut } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const [consentChecked, setConsentChecked] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // users who skipped onboarding on an old session get pushed there once
    if (!consentChecked && me && !me.user.consentAt) {
      setConsentChecked(true);
      api.onboardingDone(false).then((r) => {
        if (!r.done) nav('/onboarding');
      });
    }
  }, [me, consentChecked, nav]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // close the account menu on outside click / Escape
  useEffect(() => {
    if (!accountOpen) return;
    const onDown = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setAccountOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountOpen]);

  // drawer: close on route change, section click, Escape — and lock scroll
  useEffect(() => setDrawer(false), [location.pathname]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [drawer]);

  const seg = location.pathname.split('/')[2] ?? 'agent';
  const titleKey = TITLES[seg] ?? 'nav_agent';
  // the Agent is a chat: it owns the viewport and scrolls its own thread
  const isAgent = !seg || seg === 'agent';

  const firstName = () => {
    const raw = (me?.user.name || me?.user.email || '').trim();
    return raw.split(/[\s@._-]+/)[0] || 'AdSpyer';
  };
  const initial = firstName().charAt(0).toUpperCase();

  const toggles = (
    <div className="app-util-row">
      <button
        className="app-icon-btn"
        onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
        aria-label={t('lang_toggle')}
        title={t('lang_toggle')}
        lang={lang === 'ar' ? 'en' : 'ar'}
      >
        <IconGlobe size={16} />
      </button>
      <button
        className="app-icon-btn"
        onClick={toggleTheme}
        aria-label="Toggle theme"
        title={theme === 'light' ? 'Dark mode' : 'Light mode'}
      >
        {theme === 'light' ? <IconMoon size={16} /> : <IconSun size={16} />}
      </button>
    </div>
  );

  const navLink = (x: NavItem) => (
    <NavLink
      key={x.path}
      to={x.path}
      end={x.end}
      className={({ isActive }) => `app-nav-item${isActive ? ' active' : ''}`}
      onClick={() => setDrawer(false)}
    >
      <x.Icon size={17} />
      <span>{t(x.labelKey)}</span>
    </NavLink>
  );

  const side = (
    <>
      <div className="app-side-head">
        {/* logo returns to the public homepage, not back into the app */}
        <NavLink to="/" className="app-side-logo">
          <LogoMark size={26} />
          <span>AdSpyer</span>
        </NavLink>
        {toggles}
      </div>
      <SlidingNav label={t('app_research')} path={location.pathname}>
        <div className="app-nav-list">{navLink(ITEM_AGENT)}</div>
        {GROUPS.map((g) => (
          <React.Fragment key={g.labelKey}>
            <div className="app-nav-group" aria-hidden="true">{t(g.labelKey)}</div>
            <div className="app-nav-list">{g.items.map(navLink)}</div>
          </React.Fragment>
        ))}
      </SlidingNav>

      <div className="app-side-foot">
        <div className="app-account-wrap" ref={accountRef}>
          <button
            className="app-account-btn"
            onClick={() => setAccountOpen((v) => !v)}
            aria-expanded={accountOpen}
            aria-haspopup="menu"
          >
            <span className="avatar">{initial}</span>
            <span className="acc-meta">
              <span className="acc-name">{firstName()}</span>
            </span>
            <IconChevronDown size={15} className="chev" />
          </button>
          {accountOpen ? (
            <div className="app-menu" role="menu">
              <div className="app-menu-note">
                <b>{me?.user.name}</b>
                {me?.user.email}
              </div>
              <button
                className="app-menu-item danger"
                role="menuitem"
                onClick={async () => {
                  setAccountOpen(false);
                  await signOut();
                  nav('/');
                }}
              >
                <IconLogout size={16} />
                {t('logout')}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );

  return (
    <div className="app-shell">
      <aside className={`app-side${drawer ? ' open' : ''}`} aria-label="App navigation">
        {side}
      </aside>
      {drawer ? (
        <div
          className="drawer-overlay"
          onClick={() => setDrawer(false)}
          onPointerDown={() => setDrawer(false)}
          aria-hidden="true"
        />
      ) : null}

      <div className={`app-frame${isAgent ? ' is-agent' : ''}`}>
        <header className="app-top">
          <button className="app-icon-btn" aria-label="Menu" aria-expanded={drawer} onClick={() => setDrawer((v) => !v)}>
            {drawer ? <IconClose size={17} /> : <IconMenu size={17} />}
          </button>
          <span className="top-title">{t(titleKey)}</span>
          <span className="spacer" />
          <button className="app-icon-btn" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'light' ? <IconMoon size={16} /> : <IconSun size={16} />}
          </button>
          <button
            className="app-icon-btn"
            onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
            aria-label={t('lang_toggle')}
            lang={lang === 'ar' ? 'en' : 'ar'}
          >
            <IconGlobe size={16} />
          </button>
        </header>

        <main className="app-content" key={location.pathname}>
          <Routes>
            <Route index element={<Agent />} />
            <Route path="agent" element={<Agent />} />
            <Route path="spy" element={<Spy />} />
            <Route path="ads" element={<Ads />} />
            <Route path="script" element={<ScriptLab />} />
            <Route path="saved" element={<Saved />} />
            <Route path="brand" element={<BrandPage />} />
          </Routes>
        </main>

        {isAgent ? null : (<footer className="app-foot">
          <span>© {new Date().getFullYear()} AdSpyer</span>
          <span className="fsep">·</span>
          <DevCredit />
          <span className="fsep">·</span>
          <a href="/privacy">{t('footer_privacy')}</a>
          <span className="fsep">·</span>
          <a href="/terms">{t('footer_terms')}</a>
        </footer>)}
      </div>
    </div>
  );
}
