// Straight answers to the questions that block sign-ups.
import React, { useState } from 'react';
import { useLang } from '../../i18n';

const QA = [1, 2, 3, 4, 5, 6] as const;

export default function Faq() {
  const { t } = useLang();
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section className="container section" id="faq">
      <h2 className="section-title">{t('faq_title')}</h2>
      <div className="faq">
        {QA.map((n, i) => {
          const isOpen = open === i;
          return (
            <div className={`faq-item ${isOpen ? 'on' : ''}`} key={n}>
              <button
                type="button"
                className="faq-q"
                onClick={() => setOpen(isOpen ? null : i)}
                aria-expanded={isOpen}
              >
                <span>{t(`faq_${n}_q` as never)}</span>
                <svg
                  className="faq-chev"
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>
              <div className="faq-a" role="region">
                <p>{t(`faq_${n}_a` as never)}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}