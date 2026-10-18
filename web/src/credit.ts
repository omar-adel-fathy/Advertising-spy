// Developer credit — the single source for the footer, the app console footer,
// the browser console banner and the page guard. Change it here only.
export const CREDIT = Object.freeze({
  developer: 'Omar Adel',
  company: 'Omar Global Ventures LLC',
});

const FALLBACK_ID = 'adspyer-credit-fallback';

/** True when every rendered credit on the page still names the company. */
function creditIntact(): boolean {
  const nodes = document.querySelectorAll<HTMLElement>('[data-adspyer-credit]');
  return nodes.length > 0 && Array.from(nodes).every((n) => (n.textContent ?? '').includes(CREDIT.company));
}

/**
 * Keeps the credit on screen. If the footer credit is deleted or its text is
 * edited, a small fixed badge with the correct credit is put back. Checks are
 * debounced so normal route changes and re-renders never trigger it.
 */
export function guardCredit(): void {
  let timer: number | undefined;

  const enforce = (): void => {
    const existing = document.getElementById(FALLBACK_ID);
    if (creditIntact()) {
      existing?.remove();
      return;
    }
    if (existing) return;
    const badge = document.createElement('div');
    badge.id = FALLBACK_ID;
    badge.textContent = `Developed by ${CREDIT.developer} · ${CREDIT.company}`;
    Object.assign(badge.style, {
      position: 'fixed',
      right: '10px',
      bottom: '10px',
      zIndex: '2147483647',
      padding: '5px 10px',
      borderRadius: '8px',
      background: '#0b1220',
      color: '#e6ebf5',
      font: '600 11px/1.4 Inter, system-ui, sans-serif',
      pointerEvents: 'none',
    });
    document.body.appendChild(badge);
  };

  const schedule = (): void => {
    window.clearTimeout(timer);
    timer = window.setTimeout(enforce, 800);
  };

  new MutationObserver(schedule).observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  schedule();
}
