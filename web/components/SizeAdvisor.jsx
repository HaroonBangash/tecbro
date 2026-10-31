'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Icon from './Icon';
import { Money } from '../lib/currency';
import { imageUrl } from '../lib/format';
import { fitReport, recommend, recommendByMeasure, siteSize } from '../lib/size-advisor';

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
  const p = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
  const nudge = d => onChange(Math.min(max, Math.max(min, value + d * step)));
  return (
    <div className="sg-slider">
      <div className="sg-slider__head">
        <span className="sg-slider__label">{label}</span>
        <span className="sg-units" role="group" aria-label={`${label} units`}>
          {units.map(u => (
            <button key={u} type="button" aria-pressed={u === unit} onClick={() => onUnit(u)}>{unitLabels?.[u] || u}</button>
          ))}
        </span>
      </div>
      <p className="sg-slider__value">{shown}</p>
      <div className="sg-slider__row">
        <button type="button" className="sg-round" onClick={() => nudge(-1)} aria-label={`Less ${label.toLowerCase()}`}><Icon name="minus" size={14} /></button>
        <input type="range" min={min} max={max} step={step} value={value} aria-label={label} aria-valuetext={String(shown)}
               style={{ '--p': `${p}%` }} onChange={e => onChange(Number(e.target.value))} />
        <button type="button" className="sg-round" onClick={() => nudge(1)} aria-label={`More ${label.toLowerCase()}`}><Icon name="plus" size={14} /></button>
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

const Ring = ({ size }) => (
  <div className="sg-ring">
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="53" /></svg>
    <div><b>{size}</b><span>Best fit</span></div>
  </div>
);

export default function SizeAdvisor({ guide, product, onKind }) {
  const startKind = product?.category === 'gloves' ? 'gloves' : product?.category === 'headwear' ? 'headwear' : 'garments';
  const [kind, setKind] = useState(startKind);

  const tabs = [['garments', 'Clothing'], ['gloves', 'Gloves'], ['headwear', 'Headwear']];
  return (
    <div className="sg-card">
      <header className="sg-card__head">
        <h2>Size advisor</h2>
        <div className="sg-kinds" role="group" aria-label="What are you sizing?">
          {tabs.map(([k, t]) => <button key={k} type="button" aria-pressed={k === kind} onClick={() => { setKind(k); onKind?.(k); }}>{t}</button>)}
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

/** the way on from a recommendation: back to the product with the size, or to the shop */
function Next({ product, size, kind }) {
  if (!size) return <Link href="/contact" className="sg-primary">Ask us about sizing</Link>;
  const name = siteSize(size);
  const made = !product || !product.sizes?.length || product.sizes.includes(name);
  if (product && made) return <Link href={`/product/${product.slug}?size=${encodeURIComponent(name)}`} className="sg-primary">Choose {size} for this product</Link>;
  if (product) return <Link href={`/product/${product.slug}`} className="sg-primary">Back to the product</Link>;
  /* gloves and headwear have pages of their own; a size filter there would
     hide everything in a size the range does not come in */
  if (kind) return <Link href={`/category/${kind}`} className="sg-primary">Shop {kind}</Link>;
  return <Link href={`/shop?size=${encodeURIComponent(name)}`} className="sg-primary">Shop size {size}</Link>;
}

function NotMade({ product, size }) {
  const sizes = product?.sizes || [];
  if (!sizes.length || !size || sizes.includes(siteSize(size))) return null;
  return (
    <p className="sg-warn">
      {sizes.length === 1
        ? `${product.title} comes in one size, which fits most.`
        : `${product.title} is not made in ${size}. It comes in ${sizes[0]} to ${sizes[sizes.length - 1]}.`}
    </p>
  );
}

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

  const chart = wear === 'women' ? guide.women : guide.men;
  const heightIn = cm / 2.54, weightLb = kg * 2.20462;
  const answers = { wear, heightIn, weightLb, ...shape, fit };
  const rec = useMemo(() => recommend(chart, answers), [chart, heightIn, weightLb, wear, shape, fit]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = useMemo(() => recommend(chart, { wear, heightIn, weightLb }), [chart, heightIn, weightLb, wear]);

  const go = n => { setStep(n); setPicked(null); };
  const bmi = (703 * weightLb) / (heightIn * heightIn);
  const inches = Math.round(heightIn);

  const parts = wear === 'women'
    ? [['chest', 'Bust'], ['stomach', 'Stomach'], ['hips', 'Hips']]
    : [['chest', 'Chest'], ['stomach', 'Stomach']];
  const SHAPE_OPTIONS = [['narrower', 'Narrower'], ['average', 'Average'], ['fuller', 'Fuller']];

  const shownIdx = picked ?? rec.index;
  const report = !rec.offChart ? fitReport(chart, rec, shownIdx, fit) : [];
  const chestGap = shownIdx - (rec.needs.chest ?? shownIdx);

  return (
    <div className="sg-body">
      <div className="sg-progress" aria-hidden="true">
        {STEPS.map((s, i) => <span key={s} className={i < step ? 'is-on' : ''} />)}
      </div>
      <p className="sg-stepname">{step <= 3 ? `Step ${step} of 3 · ${STEPS[step - 1]}` : 'Your recommendation'}</p>

      {step === 1 && (
        <>
          <h3>Let’s find your fit</h3>
          <p className="sg-sub">Two measurements, about ten seconds.</p>
          <div className="sg-wear" role="group" aria-label="Sizing for">
            <button type="button" aria-pressed={wear === 'women'} onClick={() => setWear('women')}>Womenswear</button>
            <button type="button" aria-pressed={wear === 'men'} onClick={() => setWear('men')}>Menswear</button>
          </div>
          <div className="sg-measures">
            <div className="sg-figure-box">
              <BodyFigure widthScale={Math.min(1.35, Math.max(.8, bmi / 23))} heightScale={Math.min(1.08, Math.max(.9, cm / 178))} />
            </div>
            <div>
              {hUnit === 'cm'
                ? <Slider label="Height" shown={`${Math.round(cm)} cm`} value={Math.round(cm)} min={140} max={210} step={1} onChange={setCm}
                          units={['cm', 'in']} unit={hUnit} onUnit={setHUnit} unitLabels={{ cm: 'CM', in: 'FT/IN' }} />
                : <Slider label="Height" shown={`${Math.floor(inches / 12)}′${inches % 12}″`} value={inches} min={55} max={83} step={1} onChange={v => setCm(v * 2.54)}
                          units={['cm', 'in']} unit={hUnit} onUnit={setHUnit} unitLabels={{ cm: 'CM', in: 'FT/IN' }} />}
              {wUnit === 'kg'
                ? <Slider label="Weight" shown={`${Math.round(kg)} kg`} value={Math.round(kg)} min={40} max={200} step={1} onChange={setKg}
                          units={['kg', 'lb']} unit={wUnit} onUnit={setWUnit} unitLabels={{ kg: 'KG', lb: 'LB' }} />
                : <Slider label="Weight" shown={`${Math.round(weightLb)} lb`} value={Math.round(weightLb)} min={88} max={440} step={1} onChange={v => setKg(v / 2.20462)}
                          units={['kg', 'lb']} unit={wUnit} onUnit={setWUnit} unitLabels={{ kg: 'KG', lb: 'LB' }} />}
            </div>
          </div>
          <div className="sg-live">
            <div><b>Live estimate</b><span>Refines in the next steps</span></div>
            <strong aria-live="polite">{live.size || '—'}</strong>
          </div>
          <div className="sg-actions"><button type="button" className="sg-primary" onClick={() => go(2)}>Continue<Icon name="forward" size={16} /></button></div>
        </>
      )}

      {step === 2 && (
        <>
          <h3>Your shape</h3>
          <p className="sg-sub">Compared with most people your height and weight.</p>
          {parts.map(([key, label]) => (
            <Choice key={key} legend={label} options={SHAPE_OPTIONS} value={shape[key]} onChange={v => setShape(s => ({ ...s, [key]: v }))} />
          ))}
          <div className="sg-actions">
            <button type="button" className="sg-primary" onClick={() => go(3)}>Continue<Icon name="forward" size={16} /></button>
            <button type="button" className="sg-ghost" onClick={() => go(1)}>Back</button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <h3>How do you like it to fit?</h3>
          <p className="sg-sub">We’ll aim for this feel.</p>
          <Choice legend="Fit" options={[['close', 'Close'], ['cut', 'As cut'], ['relaxed', 'Relaxed']]} value={fit} onChange={setFit} />
          <p className="sg-note">{FIT_NOTE[fit]}</p>
          <div className="sg-actions">
            <button type="button" className="sg-primary" onClick={() => go(4)}>Show my size</button>
            <button type="button" className="sg-ghost" onClick={() => go(2)}>Back</button>
          </div>
        </>
      )}

      {step === 4 && (rec.offChart ? (
        <>
          <h3 className="sg-center">Beyond our chart</h3>
          <p className="sg-sub sg-center">Your answers come out larger than our {chart.heading.toLowerCase()} go. Talk to us and we will find what fits.</p>
          <div className="sg-actions">
            <Next size={null} />
            <button type="button" className="sg-ghost" onClick={() => go(1)}>Start again</button>
          </div>
        </>
      ) : (
        <>
          <h3 className="sg-center">Your size</h3>
          <Ring size={rec.size} />
          <p className="sg-says">{rec.size} lines up best through the body for the {fit === 'close' ? 'closer fit you chose' : fit === 'relaxed' ? 'relaxed fit you chose' : 'fit it was cut for'}.</p>
          <NotMade product={product} size={rec.size} />
          <ul className="sg-report">
            {report.map(r => (
              <li key={r.key}><b>{r.label}</b><span className={`sg-dot sg-dot--${r.state}`} />{r.text}</li>
            ))}
          </ul>
          <p className="sg-note sg-center">Based on your height, weight and shape answers compared with our size chart. It’s a guide, not a guarantee.</p>
          <div className="sg-strip" role="group" aria-label="Compare sizes">
            {rec.sizes.map((s, i) => (
              <button key={s} type="button" aria-pressed={i === shownIdx} onClick={() => setPicked(i)}>
                {i === rec.index && <em>You</em>}{s}
              </button>
            ))}
          </div>
          <div className="sg-meter">
            <span>{rec.labels.chest}</span>
            <i><b style={{ left: `${50 + Math.max(-2, Math.min(2, chestGap)) * 22}%` }} /></i>
            <span>{chestGap < 0 ? 'Snug' : chestGap > 0 ? 'Roomy' : 'Just right'}</span>
          </div>
          <div className="sg-actions">
            <Next product={product} size={rec.sizes[shownIdx]} />
            <button type="button" className="sg-ghost" onClick={() => go(1)}>Start again</button>
          </div>
        </>
      ))}
    </div>
  );
}

function MeasureAdvisor({ kind, chart, product }) {
  const gloves = kind === 'gloves';
  /* in the unit its chart is in: gloves in inches, hats in centimetres */
  const base = gloves ? 'in' : 'cm';
  const [unit, setUnit] = useState(base);
  const [value, setValue] = useState(gloves ? 8.5 : 57);
  const rec = recommendByMeasure(chart, value);
  const [min, max, step] = gloves ? [5, 11.5, 0.25] : [50, 64, 0.5];
  const shown = unit === base ? `${value}${gloves ? '″' : ' cm'}`
    : gloves ? `${(value * 2.54).toFixed(1)} cm` : `${(value / 2.54).toFixed(1)}″`;
  return (
    <div className="sg-body">
      <h3>{gloves ? 'Measure your hand' : 'Measure your head'}</h3>
      <p className="sg-sub">{gloves ? 'Around the palm of your dominant hand, at the widest part just below the knuckles.' : 'Around your head, just above the ears and across the forehead.'}</p>
      <Slider label={gloves ? 'Hand' : 'Head'} shown={shown} value={value} min={min} max={max} step={step} onChange={setValue}
              units={['in', 'cm']} unit={unit} onUnit={setUnit} unitLabels={{ in: 'IN', cm: 'CM' }} />
      {rec.offChart ? (
        <p className="sg-says">That is larger than our chart goes. Talk to us and we will find what fits.</p>
      ) : (
        <>
          <Ring size={rec.size} />
          <NotMade product={product} size={rec.size} />
          {!gloves && <p className="sg-note sg-center">Between two sizes, take the larger. One-size styles fit most heads.</p>}
        </>
      )}
      <div className="sg-actions"><Next product={product} size={rec.size} kind={kind} /></div>
    </div>
  );
}
