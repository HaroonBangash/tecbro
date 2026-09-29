'use client';

/**
 * Reveals a heading word by word, each word rising out of a clipped line.
 *
 * Accessibility is the part that is usually got wrong. Splitting text into a
 * span per word makes some screen readers announce it as disconnected
 * fragments, so the real string is carried on `aria-label` and the fragments
 * are hidden from the accessibility tree. What is read aloud is the sentence;
 * what is seen is the animation.
 *
 * Selection and search still work -- the words are real text nodes, not
 * pseudo-element content, so Ctrl+F finds them.
 *
 * Implemented with CSS transitions rather than a library: a heading is a dozen
 * spans, and this runs on pages that already have plenty to do.
 */
import { useEffect, useRef } from 'react';

export default function SplitText({
  text,
  as: Tag = 'span',
  className = '',
  stagger = 45,
  delay = 0,
  ...rest
}) {
  const ref = useRef(null);
  const words = String(text || '').split(/(\s+)/);   // keep the spaces as tokens

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        typeof IntersectionObserver === 'undefined') {
      el.classList.add('is-in');
      return;
    }

    const io = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        el.classList.add('is-in');
        io.unobserve(el);
      }
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.2 });

    io.observe(el);
    return () => io.disconnect();
  }, []);

  let wordIndex = 0;

  return (
    <Tag ref={ref} className={`splitw ${className}`} aria-label={text} {...rest}>
      {words.map((w, i) => {
        if (/^\s+$/.test(w)) return <span key={i} aria-hidden="true"> </span>;
        const style = { '--i': wordIndex++, '--stagger': `${stagger}ms`, '--delay': `${delay}ms` };
        return (
          <span key={i} className="splitw__mask" aria-hidden="true">
            <span className="splitw__word" style={style}>{w}</span>
          </span>
        );
      })}
    </Tag>
  );
}
