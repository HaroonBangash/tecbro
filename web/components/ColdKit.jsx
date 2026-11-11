'use client';

import { useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { useCart } from '../lib/cart';
import { imageUrl } from '../lib/format';
import { unitPrice as saleUnit } from '../lib/bundles';
import { Money } from '../lib/currency';
import { useT } from '../lib/i18n/client';

/**
 * "How cold is your shift?" -- a temperature dial that puts a kit together.
 *
 * Drag the slider (or tap a preset) and the kit on the right changes with the
 * zone the temperature falls in: three of our own products, priced as the
 * basket will price them, with one body size and one glove size to add the
 * lot in a click.
 *
 * Honesty about temperature. Only some products carry a stated rating (the
 * coveralls, −50°F; the Coldshield gloves, −25°F). A product shows a °F figure
 * only if it has one, and when the dial goes colder than a product's stated
 * rating the card says so instead of implying it covers it. The zones are
 * guidance -- "a starting point, not a safety rating" -- and they, their
 * ranges and their picks are all content (`home.coldKit`), not code. A pick
 * can name its own `image` -- a plain product shot on white sits on the light
 * tile better than a model photographed against a grey studio wall.
 */

const minus = n => (n < 0 ? `−${Math.abs(n)}` : String(n));
const ratingOf = p => {
  const m = /(-|−)?\s*(\d+)\s*°?F/i.exec(p.rating || '');
  return m ? (m[1] ? -Number(m[2]) : Number(m[2])) : null;
};
const shortName = p => (p.title || '').replace(/^CHILL-BLOC®\s*/i, '');
const sizesOf = p => {
  const run = (p.sizes || []).filter(s => p.variants.some(v => v.size === s && v.inStock));
  return run.length > 1 ? run : [];
};
const isGlove = p => p.category === 'gloves';
/* the thermometer colours of the dial, coldest zone first; with more or fewer
   than four zones each takes the nearest step */
const TONES = ['cold', 'cool', 'comfort', 'warm'];
const toneOf = (i, n) => TONES[n > 1 ? Math.round((i * (TONES.length - 1)) / (n - 1)) : 0];
const cents = n => Math.round(n * 100);

export default function ColdKit({ block = {}, products = [] }) {
  const t = useT();
  const { addMany } = useCart();
  const bySlug = useMemo(() => new Map(products.map(p => [p.slug, p])), [products]);

  /* zones whose picks all exist; anything half-built is dropped */
  const zones = useMemo(() => (block.zones || [])
    .map(z => ({ ...z, picks: (z.picks || []).map(k => ({ ...k, product: bySlug.get(k.slug) })).filter(k => k.product) }))
    .filter(z => z.picks.length)
    .sort((a, b) => a.from - b.from), [block.zones, bySlug]);

  const min = block.min ?? -50, max = block.max ?? 40;
  const [temp, setTemp] = useState(() => Math.min(max, Math.max(min, block.start ?? -5)));
  const zone = zones.find(z => temp >= z.from && temp <= z.to) || zones[0];

  /* which way the kit slides in: from the side the dial moved towards */
  const last = useRef(zone?.id);
  const dir = useRef('none');
  if (zone && zone.id !== last.current) {
    const prev = zones.findIndex(z => z.id === last.current), now = zones.indexOf(zone);
    dir.current = now > prev ? 'warmer' : 'colder';
    last.current = zone.id;
  }

  const [bodySize, setBodySize] = useState('');
  const [gloveSize, setGloveSize] = useState('');
  const [note, setNote] = useState('');

  if (!zone) return null;

  const picks = zone.picks.map(k => k.product);
  const bodies = picks.filter(p => !isGlove(p) && sizesOf(p).length);
  const glove = picks.find(p => isGlove(p) && sizesOf(p).length);
  /* one body size has to fit every garment in the kit, so offer the sizes
     they all come in */
  const bodyRun = bodies.length ? sizesOf(bodies[0]).filter(s => bodies.every(p => sizesOf(p).includes(s))) : [];
  const gloveRun = glove ? sizesOf(glove) : [];
  const body = bodyRun.includes(bodySize) ? bodySize : '';
  const gloveSz = gloveRun.includes(gloveSize) ? gloveSize : '';

  const sizeFor = p => (!sizesOf(p).length ? null : isGlove(p) ? gloveSz : body);
  const variantFor = p => {
    const stock = p.variants.filter(v => v.inStock);
    if (!sizesOf(p).length) return [...stock].sort((a, b) => a.price - b.price)[0] || null;
    const s = sizeFor(p);
    return s ? stock.find(v => v.size === s) || null : null;
  };
  /* priced as the basket will: the chosen size if there is one, else "from" */
  const lineOf = p => saleUnit(p, variantFor(p)?.price ?? p.minPrice);
  const total = picks.reduce((sum, p) => sum + cents(lineOf(p).now), 0) / 100;
  const allChosen = picks.every(p => !sizesOf(p).length || sizeFor(p));

  const pct = ((temp - min) / (max - min)) * 100;
  const ticks = block.ticks || [min, -25, 0, 20, max];

  const addKit = () => {
    if (bodies.length && !body) { setNote(t('Choose a body size.')); return; }
    if (glove && !gloveSz) { setNote(t('Choose a glove size.')); return; }
    const lines = [];
    for (const p of picks) {
      const v = variantFor(p);
      if (!v) { setNote(t('{name} is out of stock in that size.', { name: shortName(p) })); return; }
      lines.push({ variantId: v.id, quantity: 1 });
    }
    setNote('');
    addMany(lines, t('{name} added', { name: zone.kit || zone.name }));
  };

  return (
    <section
      className={`section coldkit${block.background ? ' coldkit--photo' : ''}`}
      aria-labelledby="coldkit-heading"
      data-header-theme={block.background ? 'dark' : undefined}
      data-tone={toneOf(zones.indexOf(zone), zones.length)}
    >
      {/* an optional photograph behind the section (`background` in the
          content); without one the band is the site orange */}
      {block.background && (
        <div className="coldkit__bg" aria-hidden="true">
          <Image
            src={imageUrl(block.background)}
            alt=""
            fill
            sizes="100vw"
            style={block.backgroundFocus ? { objectPosition: block.backgroundFocus } : undefined}
          />
        </div>
      )}
      <div className="wrap coldkit__grid">
        {/* ------------------------------------------------------ the dial */}
        <div className="coldkit__dial">
          <h2 className="coldkit__heading" id="coldkit-heading">{block.heading || t('How cold is your shift?')}</h2>

          <p className="coldkit__temp" aria-hidden="true">
            <span className="coldkit__num">{minus(temp)}</span><span className="coldkit__unit">°F</span>
          </p>

          <div className="coldkit__zone" aria-live="polite">
            <h3 className="coldkit__zone-name">{zone.name}</h3>
            {zone.blurb && <p className="coldkit__blurb">{zone.blurb}</p>}
          </div>

          <input
            type="range"
            className="coldkit__range"
            min={min} max={max} step={1}
            value={temp}
            onChange={e => { setTemp(Number(e.target.value)); setNote(''); }}
            aria-label={t('Shift temperature')}
            aria-valuetext={`${minus(temp)}°F, ${zone.name}`}
            style={{ '--p': `${pct}%` }}
          />
          <div className="coldkit__ticks" aria-hidden="true">
            {ticks.map(t => (
              <span key={t} style={{ left: `${((t - min) / (max - min)) * 100}%` }}>{minus(t)}°F</span>
            ))}
          </div>

          <div className="coldkit__presets" role="group" aria-label={t('Jump to a workplace')}>
            {/* coldest first, in the order the slider runs */}
            {zones.map(z => (
              <button
                key={z.id}
                type="button"
                className="coldkit__preset"
                aria-pressed={z.id === zone.id}
                onClick={() => { setTemp(z.presetAt ?? Math.round((z.from + z.to) / 2)); setNote(''); }}
              >
                {z.preset || z.name}
              </button>
            ))}
          </div>
        </div>

        {/* ------------------------------------------------------- the kit */}
        <div className="coldkit__card">
          <div className="coldkit__card-head">
            <h3 className="coldkit__kit-name">{zone.kit || t('{name} kit', { name: zone.name })}</h3>
            <span className="coldkit__badge">{t('Recommended')}</span>
          </div>

          <ul className="coldkit__picks" key={zone.id} data-dir={dir.current}>
            {zone.picks.map(({ slot, image, product: p }, i) => {
              const r = ratingOf(p);
              const below = r !== null && temp < r;
              const line = lineOf(p);
              const from = !variantFor(p) && p.maxPrice > p.minPrice;
              return (
                <li className="coldkit__pick" key={p.slug} style={{ '--i': i }}>
                  <Link href={`/product/${p.slug}`} className="coldkit__shot" aria-label={p.title}>
                    <Image src={imageUrl(image || p.images?.[0])} alt="" fill sizes="(max-width: 767px) 30vw, 200px" />
                  </Link>
                  <p className="coldkit__slot">
                    {slot}{r !== null && <> · {t('rated {temp}°F', { temp: minus(r) })}</>}
                  </p>
                  <Link href={`/product/${p.slug}`} className="coldkit__name">{shortName(p)}</Link>
                  <p className="coldkit__price">
                    {from && <span className="coldkit__from">{t('From')}</span>}
                    <Money usd={line.now} />
                    {line.off > 0 && <s><Money usd={line.list} /></s>}
                  </p>
                  {below && <p className="coldkit__warn">{t('Colder than its stated rating')}</p>}
                </li>
              );
            })}
          </ul>

          <div className="coldkit__foot">
            <p className="coldkit__total">
              <span>{allChosen ? t('Kit price') : t('Kit from')}</span>
              <b><Money usd={total} /></b>
            </p>
            <div className="coldkit__actions">
              {bodyRun.length > 0 && (
                <select className="coldkit__select" value={body} onChange={e => { setBodySize(e.target.value); setNote(''); }} aria-label={t('Body size')}>
                  <option value="">{t('Body size')}</option>
                  {bodyRun.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              )}
              {gloveRun.length > 0 && (
                <select className="coldkit__select" value={gloveSz} onChange={e => { setGloveSize(e.target.value); setNote(''); }} aria-label={t('Glove size')}>
                  <option value="">{t('Glove size')}</option>
                  {gloveRun.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              )}
              <button type="button" className="btn coldkit__add" onClick={addKit}>
                {t('Add kit to cart')}<Icon name="arrow" size={16} />
              </button>
            </div>
          </div>
          {note && <p className="coldkit__note" role="alert">{note}</p>}
          {block.note && <p className="coldkit__fine">{block.note}</p>}
        </div>
      </div>
    </section>
  );
}
