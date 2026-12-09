'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Icon from './Icon';
import { imageUrl } from '../lib/format';
import { useT } from '../lib/i18n/client';
import { saleSummary } from '../lib/sale';

/**
 * The top of the sale page, one full screen: a jacket in the middle on a band
 * of its own colour, the next one waiting small in the bottom right corner.
 * Each turn the waiting jacket travels up the diagonal to the middle, its
 * colour spreading from that corner as it comes, stays a second, and the next
 * follows. The words stay put while the jackets change.
 *
 * Every slide is always on the page and takes its place from its `data-role`
 * (on, next, gone, wait), so the moves are CSS transitions and all the images
 * are loaded before they are needed. Content: shop.saleBanner; the title and
 * the percentage come from the sale itself (shop.sale).
 */
const MOVE = 1000;      // the journey up the diagonal; --sb-move in the stylesheet
const HOLD = 1000;      // how long a jacket stays in the middle
const SOCIAL_ICONS = new Set(['instagram', 'tiktok']);

export default function SaleShowcase({ block, sale, social = [], target = '#sale-products' }) {
  const summary = saleSummary(sale);   // each product its own discount: the biggest, "up to" when they differ
  const t = useT();
  const slides = block.slides || [];
  const count = slides.length;
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const root = useRef(null);
  const seen = useRef(true);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true);
    const io = new IntersectionObserver(([e]) => { seen.current = e.isIntersecting; });
    io.observe(root.current);
    return () => io.disconnect();
  }, []);

  // restarted by every change, so an arrow press gets its full hold too
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => {
      if (seen.current && !document.hidden) setAt(n => (n + 1) % count);
    }, MOVE + HOLD);
    return () => clearInterval(t);
  }, [at, paused, count]);

  const role = n => {
    if (n === at) return 'on';
    if (n === (at + 1) % count) return 'next';
    if (n === (at - 1 + count) % count) return 'gone';
    return 'wait';
  };
  const step = d => setAt(n => (n + d + count) % count);

  return (
    <section ref={root} className="sb" aria-roledescription={t('carousel')} aria-label={sale.title}>
      {slides.map((s, n) => (
        <div key={s.image} className="sb__bg" data-role={role(n)} style={{ '--tone': s.tone }} aria-hidden="true" />
      ))}

      {slides.map((s, n) => (
        <div key={s.image} className="sb__item" data-role={role(n)} aria-hidden={n === at ? undefined : 'true'}>
          <Image
            src={imageUrl(s.image)} alt={n === at ? s.name : ''} fill priority={n < 2} loading={n < 2 ? undefined : 'eager'}
            sizes="(max-width: 900px) 70vw, 40vw"
          />
        </div>
      ))}

      <div className="sb__left">
        <div className="sb__arrows">
          <button type="button" onClick={() => step(-1)} aria-label={t('Previous jacket')}><Icon name="back" size={18} /></button>
          <button type="button" onClick={() => step(1)} aria-label={t('Next jacket')}><Icon name="forward" size={18} /></button>
          <button type="button" onClick={() => setPaused(p => !p)} aria-label={paused ? t('Play') : t('Pause')} aria-pressed={paused}>
            <Icon name={paused ? 'play' : 'pause'} size={16} />
          </button>
        </div>
        <p className="sb__eyebrow">{sale.title}</p>
        <h1 className="sb__title">{block.heading}</h1>
        {block.blurb && <p className="sb__blurb">{block.blurb}</p>}
      </div>

      <div className="sb__right">
        <p className="sb__off">{!summary.uniform && <>{t('Up to')} </>}<b>{summary.percent}%</b> {t('off')}</p>
        {block.note && <p className="sb__note">{block.note}</p>}
        <a href={target} className="sb__cta">{block.ctaText}<Icon name="chevron" size={16} /></a>
      </div>

      <p className="sb__caption" key={at} aria-live={paused ? 'polite' : 'off'}>{slides[at]?.name}</p>

      {!!social.length && (
        <ul className="sb__social">
          {social.map(s => (
            <li key={s.label}>
              <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={t('Tecbro on {network}', { network: s.label })}>
                {SOCIAL_ICONS.has(s.label.toLowerCase()) ? <Icon name={s.label.toLowerCase()} size={20} stroke={1.7} /> : s.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
