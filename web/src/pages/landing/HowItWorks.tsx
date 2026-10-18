// The three-beat flow, with a rail that fills as the steps come into view.
import React from 'react';
import { useLang } from '../../i18n';

const STEPS = [1, 2, 3] as const;

export default function HowItWorks() {
  const { t } = useLang();
  return (
    <section className="container section" id="how">
      <h2 className="section-title">{t('how_t')}</h2>
      <div className="flow">
        {STEPS.map((n, i) => (
          <div className="flow-step rise" key={n} style={{ animationDelay: `${0.08 * i}s` }}>
            <span className="flow-dot">
              <b>0{n}</b>
            </span>
            <h3>{t(`how_${n}` as never)}</h3>
            <p>{t(`how_${n}_d` as never)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}