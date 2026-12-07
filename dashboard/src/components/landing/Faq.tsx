import { useId, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';

export interface FaqItem { q: string; a: ReactNode }

/**
 * Accessible accordion (WAI pattern): heading > button[aria-expanded] controls a labelled region.
 * Height animates with grid-template-rows 0fr → 1fr; closed panels are visibility:hidden so they
 * leave the tab order and the accessibility tree. The plus rotates into a minus-like cross.
 */
export function Faq({ items }: { items: FaqItem[] }) {
  const [open, setOpen] = useState<number | null>(0);
  const base = useId();

  return (
    <div className="lp-faq">
      {items.map((item, i) => {
        const isOpen = open === i;
        const btnId = `${base}-q${i}`;
        const panelId = `${base}-a${i}`;
        return (
          <div key={item.q} className={`lp-faq-item ${isOpen ? 'is-open' : ''}`}>
            <h3>
              <button id={btnId} type="button" aria-expanded={isOpen} aria-controls={panelId} onClick={() => setOpen(isOpen ? null : i)}>
                <span className="lp-faq-n lp-mono" aria-hidden>{String(i + 1).padStart(2, '0')}</span>
                <span className="lp-faq-q">{item.q}</span>
                <span className="lp-faq-icon" aria-hidden><Plus size={18} /></span>
              </button>
            </h3>
            <div id={panelId} role="region" aria-labelledby={btnId} className="lp-faq-panel">
              <div className="lp-faq-inner"><div className="lp-faq-answer">{item.a}</div></div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
