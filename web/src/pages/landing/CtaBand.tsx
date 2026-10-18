// Closing band: the promise, the proof line, one button.
import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth';
import { useLang } from '../../i18n';

export default function CtaBand() {
  const { t } = useLang();
  const { me } = useAuth();
  return (
    <section className="container section">
      <div className="cta2 rise">
        <div className="cta2-glow" aria-hidden />
        <h2>
          {t('hero_h1_a')}
          <br />
          <span className="grad">{t('hero_h1_b')}</span>
        </h2>
        <p className="cta2-sub">{t('cta_sub')}</p>
        <Link to={me ? '/app' : '/login'} className="btn btn-primary cta2-btn">
          {me ? t('go_to_app') : t('get_started')}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12h14" /><path d="M13 6l6 6-6 6" />
          </svg>
        </Link>
        <p className="cta2-note">{t('cta_note')}</p>
      </div>
    </section>
  );
}