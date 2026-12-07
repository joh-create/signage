import type { ReactNode } from 'react';

/** Every section opens the same way: mono eyebrow, serif heading with ONE italic accent, short intro. */
export function SectionHead({ id, eyebrow, title, intro, align = 'center', children }: {
  id: string; eyebrow: string; title: ReactNode; intro?: ReactNode; align?: 'center' | 'left'; children?: ReactNode;
}) {
  return (
    <header className={`lp-head lp-reveal ${align === 'left' ? 'is-left' : ''}`}>
      <p className="lp-eyebrow">{eyebrow}</p>
      <h2 id={id} className="lp-h2">{title}</h2>
      {intro && <p className="lp-lead">{intro}</p>}
      {children}
    </header>
  );
}
