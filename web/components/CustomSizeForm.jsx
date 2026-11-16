'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import SignaturePad from './SignaturePad';
import { useCart } from '../lib/cart';
import { imageUrl } from '../lib/format';
import { Money } from '../lib/currency';
import { useLang, useT } from '../lib/i18n/client';
import { serverText } from '../lib/i18n/config';

const CM_PER_IN = 2.54;
const KG_PER_LB = 0.45359237;
const round1 = n => Math.round(n * 10) / 10;
/* exact weight and height: the bounds server/src/custom-size.js holds them to */
const WEIGHT = { in: [60, 700], cm: [27, 318] };
const HEIGHT = { in: [36, 100], cm: [91, 254] };

/**
 * The custom-size form, laid out as the shop's "Measurements & consent form"
 * (Nov 2026):
 *
 *   - the customer's full name, and for garments their exact weight and
 *     height (lb and feet/inches, or kg and cm, with the units switch);
 *   - the measurements (`fields`, from customFields()): the form's nine for
 *     garments, numbered as on paper -- chest, waist, hip, shoulder to
 *     shoulder and torso required, the rest optional -- or the hand for
 *     gloves;
 *   - comments, and a front photo if they like (the face can be hidden);
 *   - the made-to-measure terms, a box to tick and a drawn signature.
 *
 * On "Add to basket" the signature (and photo) are uploaded first, then the
 * line goes in the basket carrying their file names; the order, once placed,
 * holds the signed form, dated, for the admin (server/src/custom-size.js).
 *
 * Priced as the product's largest size in that colour -- the dearest variant,
 * which the server charges whatever is sent from here. Each box refuses a
 * figure that can only be a slip, the same bounds the server holds it to.
 */
export default function CustomSizeForm({ product, fields }) {
  const { addCustom } = useCart();
  const t = useT();
  const lang = useLang();
  const colors = product.colors || [];
  const body = product.category !== 'gloves';
  const [color, setColor] = useState(colors[0]?.name || '');
  const [unit, setUnit] = useState('in');
  const [values, setValues] = useState({});
  const [name, setName] = useState('');
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState({ ft: '', in: '', cm: '' });
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState(null);        // { blob, url }
  const [agreed, setAgreed] = useState(false);
  const [signature, setSignature] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const [added, setAdded] = useState(false);

  useEffect(() => () => { if (photo?.url) URL.revokeObjectURL(photo.url); }, [photo]);

  /* the largest size: the dearest variant in the colour chosen */
  const variant = useMemo(() => (product.variants || [])
    .filter(v => !colors.length || v.color === color)
    .sort((a, b) => b.price - a.price || b.id - a.id)[0], [product.variants, colors.length, color]);
  const sale = product.salePercent > 0 ? product.salePercent : 0;
  const unitPrice = variant ? Math.round(variant.price * (100 - sale)) / 100 : 0;

  const scale = unit === 'cm' ? CM_PER_IN : 1;
  const bounds = f => [round1(f.low * scale), round1(f.high * scale)];
  const shown = n => round1(n * scale);
  const wUnit = unit === 'cm' ? 'kg' : 'lb';
  const heightValue = () => (unit === 'cm' ? Number(height.cm)
    : (height.ft === '' && height.in === '') ? NaN : (Number(height.ft) || 0) * 12 + (Number(height.in) || 0));

  /* switching units converts what is already typed, so nothing is lost */
  const switchUnit = next => {
    if (next === unit) return;
    const k = next === 'cm' ? CM_PER_IN : 1 / CM_PER_IN;
    setValues(v => Object.fromEntries(Object.entries(v).map(([n, x]) => [n, x === '' ? '' : String(round1(Number(x) * k))])));
    if (weight !== '') setWeight(String(round1(next === 'cm' ? Number(weight) * KG_PER_LB : Number(weight) / KG_PER_LB)));
    const h = heightValue();
    if (Number.isFinite(h) && h > 0) {
      setHeight(next === 'cm'
        ? { ft: '', in: '', cm: String(Math.round(h * CM_PER_IN)) }
        : { ft: String(Math.floor(h / CM_PER_IN / 12)), in: String(Math.round((h / CM_PER_IN) % 12)), cm: '' });
    }
    setErrors({});
    setUnit(next);
  };

  const check = () => {
    const out = {};
    if (name.trim().length < 2) out.name = t('Enter your full name.');
    if (body) {
      const w = Number(weight), [wl, wh] = WEIGHT[unit];
      if (weight === '' || !(w > 0)) out.weight = t('Enter your exact weight.');
      else if (w < wl || w > wh) out.weight = t('That looks off: between {low} and {high} {unit}.', { low: wl, high: wh, unit: wUnit });
      const h = heightValue(), [hl, hh] = HEIGHT[unit];
      if (!(h > 0)) out.height = t('Enter your exact height.');
      else if (h < hl || h > hh) out.height = unit === 'cm'
        ? t('That looks off: between {low} and {high} {unit}.', { low: hl, high: hh, unit: 'cm' })
        : t('That looks off: between {low} and {high}.', { low: `${Math.floor(hl / 12)} ft`, high: `${Math.floor(hh / 12)} ft ${hh % 12} in` });
    }
    for (const f of fields) {
      const raw = values[f.name];
      const empty = raw === undefined || raw === '';
      if (empty && !f.required) continue;
      const v = Number(raw);
      const [low, high] = bounds(f);
      if (empty || !Number.isFinite(v) || v <= 0) out[f.name] = t('Enter your {name}.', { name: t(f.label || f.name).toLowerCase() });
      else if (v < low || v > high) out[f.name] = t('That looks off: between {low} and {high} {unit}.', { low, high, unit });
    }
    if (!agreed) out.agreed = t('Please tick to agree to the terms.');
    if (!signature) out.signature = t('Please sign in the box.');
    return out;
  };

  const ORDER = ['name', 'weight', 'height', ...fields.map(f => f.name), 'agreed', 'signature'];
  const focusFirst = found => {
    const first = ORDER.find(k => found[k]);
    document.getElementById(`csz-${first}`)?.focus();
    document.getElementById(`csz-${first}`)?.scrollIntoView?.({ block: 'center' });
  };

  const uploadFile = async (kind, blob, filename) => {
    const fd = new FormData();
    fd.append('kind', kind);
    fd.append('file', blob, filename);
    const res = await fetch('/api/custom-size/files', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.file) throw new Error(serverText(t, data.error) || t('Something went wrong. Please try again.'));
    return data.file;
  };

  const choosePhoto = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFailed('');
    let blob = file;
    try {
      /* shrunk here, so a phone's camera photo uploads quickly */
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)) || file;
    } catch { /* a type this browser cannot draw: sent as it is */ }
    setPhoto({ blob, url: URL.createObjectURL(blob) });
  };

  const submit = async e => {
    e.preventDefault();
    if (busy) return;
    const found = check();
    setErrors(found);
    setFailed('');
    if (Object.keys(found).length) { focusFirst(found); return; }
    if (!variant) return;
    setBusy(true);
    try {
      const sig = await uploadFile('signature', signature, 'signature.png');
      const pic = photo ? await uploadFile('photo', photo.blob, 'photo.jpg') : null;
      const given = fields.filter(f => values[f.name] !== undefined && values[f.name] !== '');
      addCustom(variant.id, quantity, {
        unit,
        values: Object.fromEntries(given.map(f => [f.name, round1(Number(values[f.name]))])),
        ...(note.trim() ? { note: note.trim() } : {}),
        consent: {
          name: name.trim(),
          ...(body ? { weight: round1(Number(weight)), height: round1(heightValue()) } : {}),
          agreed: true,
          signature: sig,
          ...(pic ? { photo: pic } : {}),
          lang,
        },
      }, t('{name}, custom size, added to your basket', { name: product.title }));
      setAdded(true);
    } catch (err) {
      setFailed(err.message);
    } finally {
      setBusy(false);
    }
  };

  /* a box being changed: its message goes, and "Added" with it */
  const touched = k => {
    setAdded(false);
    setErrors(e => { if (!e[k]) return e; const next = { ...e }; delete next[k]; return next; });
  };

  const err = k => errors[k] && <p className="csz__hint csz__hint--error" id={`csz-${k}-err`}>{errors[k]}</p>;

  return (
    <form className="csz__grid" onSubmit={submit} noValidate>
      {/* ------------------------------------------------ what is being made */}
      <aside className="csz__product">
        <Link href={`/product/${product.slug}`} className="csz__shot">
          <Image src={imageUrl(product.images?.[0])} alt="" width={480} height={480} sizes="(max-width: 767px) 40vw, 360px" />
        </Link>
        <div className="csz__product-text">
          {product.categoryName && <p className="csz__cat">{product.categoryName}</p>}
          <h2 className="csz__title"><Link href={`/product/${product.slug}`}>{product.title}</Link></h2>
          <p className="csz__price">
            {sale > 0 && variant && <s><Money usd={variant.price} /></s>}
            <Money usd={unitPrice} />
          </p>
          <p className="csz__fine">{t('Custom sizes are priced as our largest size.')}</p>
        </div>
      </aside>

      {/* --------------------------------------- the measurements & consent form */}
      <div className="csz__form">
        {colors.length > 1 && (
          <fieldset className="csz__set">
            <legend className="pdp__label">{t('Colour')}</legend>
            <div className="swatches">
              {colors.map(c => (
                <button key={c.name} type="button" className="swatch" aria-pressed={color === c.name}
                        onClick={() => setColor(c.name)}>
                  {t(c.name)}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className="csz__head">
          <h2 className="csz__h">{t('Measurements & consent form')}</h2>
          <div className="csz__units" role="group" aria-label={t('Units')}>
            {[['in', t('Inches')], ['cm', t('Centimetres')]].map(([u, label]) => (
              <button key={u} type="button" aria-pressed={unit === u} onClick={() => switchUnit(u)}>{label}</button>
            ))}
          </div>
        </div>
        <p className="csz__lead">
          {t('We make your garment to these measurements, so please take them accurately: body measurements, with a soft tape over one thin layer (see')}{' '}
          <a href="#how-to-measure">{t('how to measure')}</a>{t('). We add the room the garment needs.')}
        </p>

        {/* ---- who it is for */}
        <div className="csz__people">
          <div className={`csz__field csz__field--wide${errors.name ? ' has-error' : ''}`}>
            <label htmlFor="csz-name">{t('Full name')}</label>
            <input id="csz-name" type="text" autoComplete="name" maxLength={100} value={name}
                   onChange={e => { setName(e.target.value); touched('name'); }}
                   aria-invalid={!!errors.name} aria-describedby={errors.name ? 'csz-name-err' : undefined} />
            {err('name')}
          </div>
          {body && (
            <>
              <div className={`csz__field${errors.weight ? ' has-error' : ''}`}>
                <label htmlFor="csz-weight">{t('Exact weight')}</label>
                <div className="csz__input">
                  <input id="csz-weight" type="number" inputMode="decimal" step="0.1" min="0" value={weight}
                         onChange={e => { setWeight(e.target.value); touched('weight'); }}
                         aria-invalid={!!errors.weight} aria-describedby={errors.weight ? 'csz-weight-err' : undefined} />
                  <span className="csz__unit" aria-hidden="true">{wUnit}</span>
                </div>
                {err('weight')}
              </div>
              <div className={`csz__field${errors.height ? ' has-error' : ''}`}>
                <label htmlFor="csz-height">{t('Exact height')}</label>
                {unit === 'cm' ? (
                  <div className="csz__input">
                    <input id="csz-height" type="number" inputMode="decimal" step="1" min="0" value={height.cm}
                           onChange={e => { setHeight(h => ({ ...h, cm: e.target.value })); touched('height'); }}
                           aria-invalid={!!errors.height} aria-describedby={errors.height ? 'csz-height-err' : undefined} />
                    <span className="csz__unit" aria-hidden="true">cm</span>
                  </div>
                ) : (
                  <div className="csz__pair">
                    <div className="csz__input">
                      <input id="csz-height" type="number" inputMode="numeric" step="1" min="0" value={height.ft}
                             onChange={e => { setHeight(h => ({ ...h, ft: e.target.value })); touched('height'); }}
                             aria-label={t('Height, feet')} aria-invalid={!!errors.height}
                             aria-describedby={errors.height ? 'csz-height-err' : undefined} />
                      <span className="csz__unit" aria-hidden="true">ft</span>
                    </div>
                    <div className="csz__input">
                      <input type="number" inputMode="decimal" step="0.5" min="0" max="11.5" value={height.in}
                             onChange={e => { setHeight(h => ({ ...h, in: e.target.value })); touched('height'); }}
                             aria-label={t('Height, inches')} aria-invalid={!!errors.height} />
                      <span className="csz__unit" aria-hidden="true">in</span>
                    </div>
                  </div>
                )}
                {err('height')}
              </div>
            </>
          )}
        </div>

        {/* ---- the measurements, numbered as on the paper form */}
        <h3 className="csz__sub">{t('Your measurements')}</h3>
        <div className="csz__fields">
          {fields.map((f, i) => (
            <div className={`csz__field${errors[f.name] ? ' has-error' : ''}`} key={f.name}>
              <label htmlFor={`csz-${f.name}`}>
                {body && <span className="csz__num" aria-hidden="true">{i + 1}</span>}
                {t(f.label || f.name)}
                {!f.required && <span className="csz__opt"> {t('(optional)')}</span>}
              </label>
              <div className="csz__input">
                <input
                  id={`csz-${f.name}`} type="number" inputMode="decimal" step="0.1" min="0"
                  value={values[f.name] ?? ''} required={f.required}
                  onChange={e => { setValues(v => ({ ...v, [f.name]: e.target.value })); touched(f.name); }}
                  aria-invalid={!!errors[f.name]}
                  aria-describedby={`csz-${f.name}-hint`}
                />
                <span className="csz__unit" aria-hidden="true">{unit}</span>
              </div>
              <p className={`csz__hint${errors[f.name] ? ' csz__hint--error' : ''}`} id={`csz-${f.name}-hint`}>
                {errors[f.name] || (f.min !== undefined ? t('Our sizes run {min} to {max} {unit}.', { min: shown(f.min), max: shown(f.max), unit }) : '')}
              </p>
              {f.how && <p className="csz__how">{t(f.how)}</p>}
            </div>
          ))}
        </div>

        <div className="csz__field csz__field--note">
          <label htmlFor="csz-note">{t('Comments & suggestions')} <span>{t('(optional)')}</span></label>
          <textarea id="csz-note" rows={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)}
                    placeholder={t('For example: a longer leg, or room for a thick layer underneath')} />
        </div>

        {/* ---- a photo, if they like */}
        <div className="csz__photo">
          <span className="csz__label">{t('Your photo from the front')} <span>{t('(optional)')}</span></span>
          <p className="csz__how">{t('It helps us get the fit right. You can hide your face. Only our team sees it.')}</p>
          {photo ? (
            <div className="csz__photo-row">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt={t('Your photo')} className="csz__photo-img" />
              <button type="button" className="btn btn--sm" onClick={() => setPhoto(null)}>{t('Remove photo')}</button>
            </div>
          ) : (
            <label className="btn btn--sm csz__photo-pick">
              <Icon name="plus" size={15} />{t('Add a photo')}
              <input type="file" accept="image/*" onChange={choosePhoto} className="sr-only" />
            </label>
          )}
        </div>

        {/* ---- the consent */}
        <section className="csz__consent" aria-labelledby="csz-consent-h">
          <h3 className="csz__sub" id="csz-consent-h">{t('Consent')}</h3>
          <p className="csz__terms">
            {t('By consenting to these terms, I understand that I am placing a "made to measure" order, manufactured in your factory specifically for me, which takes time to make and is typically completed within 3 weeks of the order being placed. Once my order is finalised and in manufacturing, no alteration, redesign, cancellation or refund is possible. The garment is made for me alone: it is mine to keep and cannot be returned.')}
            {' '}<Link href="/returns-policy">{t('Returns policy')}</Link>
          </p>
          <label className={`csz__agree${errors.agreed ? ' has-error' : ''}`}>
            <input id="csz-agreed" type="checkbox" checked={agreed} onChange={e => { setAgreed(e.target.checked); touched('agreed'); }}
                   aria-invalid={!!errors.agreed} aria-describedby={errors.agreed ? 'csz-agreed-err' : undefined} />
            <span>{t('I have read and agree to these terms, and I confirm that these are my own measurements, taken accurately, and that I am ordering this custom size willingly.')}</span>
          </label>
          {err('agreed')}

          <div className="csz__sign">
            <span className="csz__label" id="csz-signature-label">{t('Your signature')}</span>
            <div id="csz-signature" tabIndex={-1}>
              <SignaturePad onChange={b => { setSignature(b); if (b) touched('signature'); }} invalid={!!errors.signature}
                            describedBy={errors.signature ? 'csz-signature-err' : 'csz-signature-label'} />
            </div>
            {err('signature')}
            <p className="csz__how">{t('Your order number is added to this form when you place the order. We keep the signed form with your order.')}</p>
          </div>
        </section>

        <div className="csz__buy">
          <div className="qty">
            <button type="button" onClick={() => setQuantity(q => Math.max(1, q - 1))} aria-label={t('Decrease quantity')}>
              <Icon name="minus" size={15} />
            </button>
            <input type="number" min="1" max="99" value={quantity} aria-label={t('Quantity')}
                   onChange={e => setQuantity(Math.max(1, Math.min(99, Number(e.target.value) || 1)))} />
            <button type="button" onClick={() => setQuantity(q => Math.min(99, q + 1))} aria-label={t('Increase quantity')}>
              <Icon name="plus" size={15} />
            </button>
          </div>
          <button type="submit" className="btn btn--primary csz__add" disabled={!variant || busy} aria-busy={busy}>
            <Icon name="bag" size={18} />{busy ? t('Saving your form…') : t('Sign and add to basket')}
          </button>
        </div>
        {Object.keys(errors).length > 0 && (
          <p className="csz__failed" role="alert">{t('Please check the highlighted boxes.')}</p>
        )}
        {failed && <p className="csz__failed" role="alert">{failed}</p>}
        {added && (
          <p className="csz__done" role="status">
            <Icon name="check" size={16} /> {t('Added.')} <Link href="/cart">{t('View basket')}</Link> {t('or')} <Link href={`/product/${product.slug}`}>{t('back to the product')}</Link>.
          </p>
        )}
      </div>
    </form>
  );
}
