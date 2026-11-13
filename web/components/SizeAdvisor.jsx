'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { Money } from '../lib/currency';
import { imageUrl } from '../lib/format';
import { fitReport, recommend, recommendByMeasure } from '../lib/size-advisor';
import { useT, useLang } from '../lib/i18n/client';
import { apiUrl } from '../lib/i18n/config';

/**
 * The size advisor: a few questions, one recommended size.
 *
 *   Garments, three steps: height and weight, body shape, how it should fit;
 *            then the size, how it sits on each measurement, and the sizes
 *            either side of it to compare.
 *   Gloves and headwear, one step: the measurement itself.
 *
 * Opened from a product (?product=slug) it names the product and offers the
 * way back with the size chosen. The reckoning is in lib/size-advisor.js.
 *
 * Nobody is left without an answer (Nov 2026): when the answers come out
 * beyond the chart, or at a size the product is not made in, the way on is
 * a custom size -- the product made to their own measurements
 * (/custom-size/<product>), with that product, or a choice of the garments
 * that can be made to measure when the advisor was opened on its own.
 */
const STEPS = ['Measurements', 'Body shape', 'Fit preference'];
const FIT_NOTE = {
  close: 'A closer fit, with less room for layers.',
  cut: 'The fit the garment was made for.',
  relaxed: 'Extra room for thick layers underneath.',
};

export function BodyFigure({ widthScale = 1, heightScale = 1 }) {
  return (
    <svg className="sg-figure" viewBox="0 0 100 220" aria-hidden="true"
         style={{ transform: `scale(${widthScale}, ${heightScale})` }}>
      <circle cx="50" cy="22" r="14" />
      <path d="M36 42Q50 38 64 42L82 50Q88 54 89 64L94 118 86 120 78 72 74 72 72 118 76 210H58L52 130H48L42 210H24L28 118 26 72 22 72 14 120 6 118 11 64Q12 54 18 50Z" />
    </svg>
  );
}

function Slider({ label, shown, value, min, max, step, onChange, units, unit, onUnit, unitLabels }) {
  const t = useT();
  const p = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
  const nudge = d => onChange(Math.min(max, Math.max(min, value + d * step)));
  return (
    <div className="sg-slider">
      <div className="sg-slider__head">
        <span className="sg-slider__label">{label}</span>
        <span className="sg-units" role="group" aria-label={t('{label} units', { label })}>
          {units.map(u => (
            <button key={u} type="button" aria-pressed={u === unit} onClick={() => onUnit(u)}>{unitLabels?.[u] || u}</button>
          ))}
        </span>
      </div>
      <p className="sg-slider__value">{shown}</p>
      <div className="sg-slider__row">
        <button type="button" className="sg-round" onClick={() => nudge(-1)} aria-label={t('Less {label}', { label: label.toLowerCase() })}><Icon name="minus" size={14} /></button>
        <input type="range" min={min} max={max} step={step} value={value} aria-label={label} aria-valuetext={String(shown)}
               style={{ '--p': `${p}%` }} onChange={e => onChange(Number(e.target.value))} />
        <button type="button" className="sg-round" onClick={() => nudge(1)} aria-label={t('More {label}', { label: label.toLowerCase() })}><Icon name="plus" size={14} /></button>
      </div>
    </div>
  );
}

const Choice = ({ legend, options, value, onChange }) => (
  <fieldset className="sg-choice">
    <legend>{legend}</legend>
    <div>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  </fieldset>
);

const Ring = ({ size }) => {
  const t = useT();
  return (
  <div className="sg-ring">
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="53" /></svg>
    <div><b>{size}</b><span>{t('Best fit')}</span></div>
  </div>
  );
};

export default function SizeAdvisor({ guide, product }) {
  const startKind = product?.category === 'gloves' ? 'gloves' : product?.category === 'headwear' ? 'headwear' : 'garments';
  const [kind, setKind] = useState(startKind);
  const t = useT();

  const tabs = [['garments', t('Clothing')], ['gloves', t('Gloves')], ['headwear', t('Headwear')]];
  return (
    <div className="sg-card">
      <header className="sg-card__head">
        <h2>{t('Size advisor')}</h2>
        <div className="sg-kinds" role="group" aria-label={t('What are you sizing?')}>
          {tabs.map(([k, label]) => <button key={k} type="button" aria-pressed={k === kind} onClick={() => setKind(k)}>{label}</button>)}
        </div>
      </header>
      {product && (
        <div className="sg-product">
          <span className="sg-product__img"><Image src={imageUrl(product.images?.[0])} alt="" fill sizes="56px" /></span>
          <div><b>{product.title}</b><span><Money usd={product.minPrice} /></span></div>
        </div>
      )}
      {kind === 'garments'
        ? <GarmentAdvisor guide={guide} product={product} />
        : <MeasureAdvisor key={kind} kind={kind} chart={guide[kind]} product={product} />}
    </div>
  );
}

/* a product can be made to measure when it has a size chart: more than one
   size, and not headwear or accessories (one size) -- as the custom size page */
const CUSTOM_KINDS = { garments: ['coveralls', 'jackets-parkas', 'bib-overalls'], gloves: ['gloves'], headwear: [] };
const CATEGORY_LABELS = { coveralls: 'Coveralls', 'jackets-parkas': 'Jackets & Parkas', 'bib-overalls': 'Bib Overalls', gloves: 'Gloves' };
const customable = p => (p?.sizes?.length || 0) >= 2 && Object.values(CUSTOM_KINDS).flat().includes(p.category);

/**
 * The way to a custom size: for the product the advisor was opened on, its
 * custom size page; on its own, the garments that can be made to measure,
 * by kind, each opening its custom size page.
 */
function CustomOffer({ product, kind }) {
  const t = useT();
  const lang = useLang();
  const cats = CUSTOM_KINDS[kind] || [];
  const [items, setItems] = useState(null);
  const [cat, setCat] = useState(cats[0]);
  useEffect(() => {
    if (product || !cats.length) return;
    let gone = false;
    fetch(apiUrl('/api/products', lang)).then(r => (r.ok ? r.json() : { items: [] }))
      .then(d => { if (!gone) setItems((d.items || []).filter(p => cats.includes(p.category) && customable(p))); })
      .catch(() => { if (!gone) setItems([]); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, kind, lang]);

  if (product) {
    return customable(product)
      ? <Link href={`/custom-size/${product.slug}`} className="sg-primary"><Icon name="ruler" size={18} />{t('Get it made to your measurements')}</Link>
      : null;
  }
  if (!cats.length) return null;
  const shown = (items || []).filter(p => p.category === cat);
  return (
    <div className="sg-custom">
      <p className="sg-custom__ask">{t('Which garment would you like made to measure?')}</p>
      {cats.length > 1 && (
        <div className="sg-custom__cats" role="group" aria-label={t('Kind of garment')}>
          {cats.map(c => <button key={c} type="button" aria-pressed={c === cat} onClick={() => setCat(c)}>{t(CATEGORY_LABELS[c])}</button>)}
        </div>
      )}
      {items === null ? <p className="sg-note sg-center">{t('Loading…')}</p> : (
        <ul className="sg-custom__list">
          {shown.map(p => (
            <li key={p.id}>
              <Link href={`/custom-size/${p.slug}`}>
                <span className="sg-custom__img"><Image src={imageUrl(p.images?.[0])} alt="" fill sizes="48px" /></span>
                <b>{p.title}</b>
                <Icon name="chevron" size={16} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** the way on from a recommendation: back to the product with the size, or to the shop */
function Next({ product, size }) {
  const t = useT();
  if (!size) return <Link href="/contact" className="sg-primary">{t('Ask us about sizing')}</Link>;
  const made = !product || !product.sizes?.length || product.sizes.includes(size);
  if (product && made) return <Link href={`/product/${product.slug}?size=${encodeURIComponent(size)}`} className="sg-primary">{t('Choose {size} for this product', { size })}</Link>;
  if (product) return <Link href={`/product/${product.slug}`} className="sg-primary">{t('Back to the product')}</Link>;
  return <Link href={`/shop?size=${encodeURIComponent(size)}`} className="sg-primary">{t('Shop size {size}', { size })}</Link>;
}

const NotMade = ({ product, size }) => {
  const t = useT();
  return (product?.sizes?.length && size && !product.sizes.includes(size) ? (
    <>
      <p className="sg-warn">{t('{name} is not made in {size}. It comes in {from} to {to}.', { name: product.title, size, from: product.sizes[0], to: product.sizes[product.sizes.length - 1] })}</p>
      {customable(product) && (
        <p className="sg-note sg-center sg-customline">
          {t('We can make it to your measurements instead.')} <Link href={`/custom-size/${product.slug}`}>{t('Get a custom size')}</Link>
        </p>
      )}
    </>
  ) : null);
};

function GarmentAdvisor({ guide, product }) {
  const [step, setStep] = useState(1);
  const [wear, setWear] = useState('men');
  const [cm, setCm] = useState(178);
  const [kg, setKg] = useState(72);
  const [hUnit, setHUnit] = useState('in');
  const [wUnit, setWUnit] = useState('lb');
  const [shape, setShape] = useState({ chest: 'average', stomach: 'average', hips: 'average' });
  const [fit, setFit] = useState('cut');
  const [picked, setPicked] = useState(null);       // a size chosen to compare; null is the recommended one
  const t = useT();

  const chart = wear === 'women' ? guide.women : guide.men;
  const heightIn = cm / 2.54, weightLb = kg * 2.20462;
  const answers = { wear, heightIn, weightLb, ...shape, fit };
  const rec = useMemo(() => recommend(chart, answers), [chart, heightIn, weightLb, wear, shape, fit]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = useMemo(() => recommend(chart, { wear, heightIn, weightLb }), [chart, heightIn, weightLb, wear]);

  const go = n => { setStep(n); setPicked(null); };
  const bmi = (703 * weightLb) / (heightIn * heightIn);
  const inches = Math.round(heightIn);

  const parts = wear === 'women'
    ? [['chest', t('Bust')], ['stomach', t('Stomach')], ['hips', t('Hips')]]
    : [['chest', t('Chest')], ['stomach', t('Stomach')]];
  const SHAPE_OPTIONS = [['narrower', t('Narrower')], ['average', t('Average')], ['fuller', t('Fuller')]];

  const shownIdx = picked ?? rec.index;
  const report = !rec.offChart ? fitReport(chart, rec, shownIdx, fit, t) : [];
  const chestGap = shownIdx - (rec.needs.chest ?? shownIdx);

  return (
    <div className="sg-body">
      <div className="sg-progress" aria-hidden="true">
        {STEPS.map((s, i) => <span key={s} className={i < step ? 'is-on' : ''} />)}
      </div>
      <p className="sg-stepname">{step <= 3 ? t('Step {n} of 3 · {name}', { n: step, name: t(STEPS[step - 1]) }) : t('Your recommendation')}</p>

      {step === 1 && (
        <>
          <h3>{t('Let’s find your fit')}</h3>
          <p className="sg-sub">{t('Two measurements, about ten seconds.')}</p>
          <div className="sg-wear" role="group" aria-label={t('Sizing for')}>
            <button type="button" aria-pressed={wear === 'women'} onClick={() => setWear('women')}>{t('Womenswear')}</button>
            <button type="button" aria-pressed={wear === 'men'} onClick={() => setWear('men')}>{t('Menswear')}</button>
          </div>
          <div className="sg-measures">
            <div className="sg-figure-box">
              <BodyFigure widthScale={Math.min(1.35, Math.max(.8, bmi / 23))} heightScale={Math.min(1.08, Math.max(.9, cm / 178))} />
            </div>
            <div>
              {hUnit === 'cm'
                ? <Slider label={t('Height')} shown={`${Math.round(cm)} cm`} value={Math.round(cm)} min={140} max={210} step={1} onChange={setCm}
                          units={['cm', 'in']} unit={hUnit} onUnit={setHUnit} unitLabels={{ cm: 'CM', in: 'FT/IN' }} />
                : <Slider label={t('Height')} shown={`${Math.floor(inches / 12)}′${inches % 12}″`} value={inches} min={55} max={83} step={1} onChange={v => setCm(v * 2.54)}
                          units={['cm', 'in']} unit={hUnit} onUnit={setHUnit} unitLabels={{ cm: 'CM', in: 'FT/IN' }} />}
              {wUnit === 'kg'
                ? <Slider label={t('Weight')} shown={`${Math.round(kg)} kg`} value={Math.round(kg)} min={40} max={200} step={1} onChange={setKg}
                          units={['kg', 'lb']} unit={wUnit} onUnit={setWUnit} unitLabels={{ kg: 'KG', lb: 'LB' }} />
                : <Slider label={t('Weight')} shown={`${Math.round(weightLb)} lb`} value={Math.round(weightLb)} min={88} max={440} step={1} onChange={v => setKg(v / 2.20462)}
                          units={['kg', 'lb']} unit={wUnit} onUnit={setWUnit} unitLabels={{ kg: 'KG', lb: 'LB' }} />}
            </div>
          </div>
          <div className="sg-live">
            <div><b>{t('Live estimate')}</b><span>{t('Refines in the next steps')}</span></div>
            <strong aria-live="polite">{live.size || '—'}</strong>
          </div>
          <div className="sg-actions"><button type="button" className="sg-primary" onClick={() => go(2)}>{t('Continue')}<Icon name="forward" size={16} /></button></div>
        </>
      )}

      {step === 2 && (
        <>
          <h3>{t('Your shape')}</h3>
          <p className="sg-sub">{t('Compared with most people your height and weight.')}</p>
          {parts.map(([key, label]) => (
            <Choice key={key} legend={label} options={SHAPE_OPTIONS} value={shape[key]} onChange={v => setShape(s => ({ ...s, [key]: v }))} />
          ))}
          <div className="sg-actions">
            <button type="button" className="sg-primary" onClick={() => go(3)}>{t('Continue')}<Icon name="forward" size={16} /></button>
            <button type="button" className="sg-ghost" onClick={() => go(1)}>{t('Back')}</button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <h3>{t('How do you like it to fit?')}</h3>
          <p className="sg-sub">{t('We’ll aim for this feel.')}</p>
          <Choice legend={t('Fit')} options={[['close', t('Close (fit)') === 'Close (fit)' ? 'Close' : t('Close (fit)')], ['cut', t('As cut')], ['relaxed', t('Relaxed')]]} value={fit} onChange={setFit} />
          <p className="sg-note">{t(FIT_NOTE[fit])}</p>
          <div className="sg-actions">
            <button type="button" className="sg-primary" onClick={() => go(4)}>{t('Show my size')}</button>
            <button type="button" className="sg-ghost" onClick={() => go(2)}>{t('Back')}</button>
          </div>
        </>
      )}

      {step === 4 && (rec.offChart ? (
        <>
          <h3 className="sg-center">{t('We can make it to fit you')}</h3>
          <p className="sg-sub sg-center">{t('Your answers come out larger than our {chart} go, so give us your measurements and we make it to fit you.', { chart: chart.heading.toLowerCase() })}</p>
          <CustomOffer product={product} kind="garments" />
          <div className="sg-actions">
            <Link href="/contact" className="sg-ghost">{t('Ask us about sizing')}</Link>
            <button type="button" className="sg-ghost" onClick={() => go(1)}>{t('Start again')}</button>
          </div>
        </>
      ) : (
        <>
          <h3 className="sg-center">{t('Your size')}</h3>
          <Ring size={rec.size} />
          <p className="sg-says">{fit === 'close'
            ? t('{size} lines up best through the body for the closer fit you chose.', { size: rec.size })
            : fit === 'relaxed'
              ? t('{size} lines up best through the body for the relaxed fit you chose.', { size: rec.size })
              : t('{size} lines up best through the body for the fit it was cut for.', { size: rec.size })}</p>
          <NotMade product={product} size={rec.size} />
          <ul className="sg-report">
            {report.map(r => (
              <li key={r.key}><b>{r.label}</b><span className={`sg-dot sg-dot--${r.state}`} />{r.text}</li>
            ))}
          </ul>
          <p className="sg-note sg-center">{t('Based on your height, weight and shape answers compared with our size chart. It’s a guide, not a guarantee.')}</p>
          <div className="sg-strip" role="group" aria-label={t('Compare sizes')}>
            {rec.sizes.map((s, i) => (
              <button key={s} type="button" aria-pressed={i === shownIdx} onClick={() => setPicked(i)}>
                {i === rec.index && <em>{t('You')}</em>}{s}
              </button>
            ))}
          </div>
          <div className="sg-meter">
            <span>{rec.labels.chest}</span>
            <i><b style={{ left: `${50 + Math.max(-2, Math.min(2, chestGap)) * 22}%` }} /></i>
            <span>{chestGap < 0 ? t('Snug') : chestGap > 0 ? t('Roomy') : t('Just right')}</span>
          </div>
          <div className="sg-actions">
            <Next product={product} size={rec.sizes[shownIdx]} />
            <button type="button" className="sg-ghost" onClick={() => go(1)}>{t('Start again')}</button>
          </div>
        </>
      ))}
    </div>
  );
}

function MeasureAdvisor({ kind, chart, product }) {
  const gloves = kind === 'gloves';
  const t = useT();
  const [unit, setUnit] = useState('in');
  const [inches, setInches] = useState(gloves ? 8.5 : 22);
  const rec = recommendByMeasure(chart, inches);
  const min = gloves ? 6.5 : 19.5, max = gloves ? 11 : 25;
  const shown = unit === 'in' ? `${inches}″` : `${(inches * 2.54).toFixed(1)} cm`;
  return (
    <div className="sg-body">
      <h3>{gloves ? t('Measure your hand') : t('Measure your head')}</h3>
      <p className="sg-sub">{gloves ? t('Around the widest part of your dominant hand, just below the knuckles.') : t('Around your head, just above the ears and across the forehead.')}</p>
      <Slider label={gloves ? t('Hand') : t('Head')} shown={shown} value={inches} min={min} max={max} step={0.25} onChange={setInches}
              units={['in', 'cm']} unit={unit} onUnit={setUnit} unitLabels={{ in: 'IN', cm: 'CM' }} />
      {rec.offChart ? (
        gloves ? (
          <>
            <p className="sg-says">{t('That is larger than our chart goes, so give us your measurements and we make your gloves to fit.')}</p>
            <CustomOffer product={product} kind="gloves" />
          </>
        ) : <p className="sg-says">{t('That is larger than our chart goes. Talk to us and we will find what fits.')}</p>
      ) : (
        <>
          <Ring size={rec.size} />
          <NotMade product={product} size={rec.size} />
          {!gloves && <p className="sg-note sg-center">{t('One-size styles fit most heads.')}</p>}
        </>
      )}
      <div className="sg-actions">
        {rec.offChart && gloves ? <Link href="/contact" className="sg-ghost">{t('Ask us about sizing')}</Link> : <Next product={product} size={rec.size} />}
      </div>
    </div>
  );
}
