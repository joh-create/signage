import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { EASE_OUT } from './kit';
import { usePrefersReducedMotion } from './motion';

interface Token { word: string; accent: boolean }

/** Flattens a title like `<>See every play, <em>as it happens.</em></>` into words; <em> words keep the accent. */
function tokens(node: ReactNode, accent = false): Token[] {
  const out: Token[] = [];
  Children.forEach(node, (child) => {
    if (typeof child === 'string' || typeof child === 'number') {
      String(child).split(/\s+/).filter(Boolean).forEach((w) => out.push({ word: w, accent }));
    } else if (isValidElement(child)) {
      const el = child as ReactElement<{ children?: ReactNode }>;
      out.push(...tokens(el.props.children, accent || el.type === 'em'));
    }
  });
  return out;
}

function plainText(node: ReactNode): string {
  return tokens(node).map((t) => t.word).join(' ');
}

/**
 * Every section opens the same way: an eyebrow that slides in from the left, a heading whose
 * words rise out of descender-safe masks (one accent word in <em>), and a short intro.
 */
export function SectionHead({ id, eyebrow, title, intro, align = 'center', children }: {
  id: string; eyebrow: string; title: ReactNode; intro?: ReactNode; align?: 'center' | 'left'; children?: ReactNode;
}) {
  const reduced = usePrefersReducedMotion();
  const words = tokens(title);
  const viewport = { once: true, margin: '0px 0px -10% 0px' };
  return (
    <header className={`lp-head ${align === 'left' ? 'is-left' : ''}`}>
      <motion.p
        className="lp-eyebrow"
        initial={reduced ? false : { opacity: 0, x: -28 }}
        whileInView={{ opacity: 1, x: 0 }}
        viewport={viewport}
        transition={{ duration: 0.55, ease: EASE_OUT }}
      >
        {eyebrow}
      </motion.p>
      <h2 id={id} className="lp-h2">
        <span className="sr-only">{plainText(title)}</span>
        <motion.span
          aria-hidden="true"
          initial={reduced ? false : 'hidden'}
          whileInView="shown"
          viewport={viewport}
          transition={{ staggerChildren: 0.06, delayChildren: 0.08 }}
        >
          {words.map((t, i) => (
            <Fragment key={`${t.word}-${i}`}>
              <span className="kit-word">
                <motion.span
                  className="kit-word-inner"
                  variants={{ hidden: { y: '110%', opacity: 0 }, shown: { y: '0%', opacity: 1, transition: { duration: 0.55, ease: EASE_OUT } } }}
                >
                  {t.accent ? <em>{t.word}</em> : t.word}
                </motion.span>
              </span>
              {i < words.length - 1 ? ' ' : null}
            </Fragment>
          ))}
        </motion.span>
      </h2>
      {intro && (
        <motion.p
          className="lp-lead"
          initial={reduced ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={viewport}
          transition={{ duration: 0.55, delay: 0.25, ease: EASE_OUT }}
        >
          {intro}
        </motion.p>
      )}
      {children}
    </header>
  );
}
