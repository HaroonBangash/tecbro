/**
 * Custom sizes: a garment made to the customer's own measurements, asked for
 * on /custom-size/<product>. It goes in the basket like any size, priced as
 * the product's largest size in the colour chosen.
 *
 * Since 16 Nov 2026 the page is the shop's "Measurements & consent form":
 *
 *   - Garments ask for the form's nine body measurements (BODY). Chest, waist,
 *     hip, shoulder to shoulder and torso are required; thigh, side length,
 *     inseam and sleeve are optional. With them, the customer's exact weight
 *     and height.
 *   - Gloves ask for the gloves chart's hand measurement, as before.
 *   - Every custom size is signed: the customer's full name, their agreement
 *     to the made-to-measure terms (TERMS: about three weeks to make, no
 *     alteration, cancellation, refund or return once in production) and a
 *     drawn signature. A front photo is optional. The signature and photo are
 *     uploaded first (routes/custom-size.js) and travel in the basket as file
 *     names; they are kept in data/consents, which only the admin can see.
 *     When the order is placed, the time, address and browser are added
 *     (stampConsent), so the order holds a dated, signed form.
 *
 * The same fields are built for the form by customFields() in
 * web/lib/size-advisor.js. Change one, change the other.
 *
 * What is checked here: every required measurement is given, and every one
 * given is plausible -- inside BODY's bounds, or for gloves no less than half
 * the chart's smallest figure and no more than half again its largest. That
 * catches a typo (410 for 41.0) or the wrong unit, without refusing anyone
 * who is genuinely off the chart, which is who a custom size is for.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { CONSENT_DIR, getContent } from './db.js';

const NUM = /\d+(?:\.\d+)?/g;
const CM_PER_IN = 2.54;

/** the form's nine body measurements, in its order; bounds in inches */
export const BODY = [
  { name: 'Chest', required: true, low: 20, high: 80 },
  { name: 'Waist', required: true, low: 18, high: 80 },
  { name: 'Hip', required: true, low: 20, high: 85 },
  { name: 'Thigh', required: false, low: 10, high: 45 },
  { name: 'Side length', required: false, low: 20, high: 60 },
  { name: 'Inseam', required: false, low: 15, high: 45 },
  { name: 'Shoulders', required: true, low: 10, high: 30 },
  { name: 'Torso', required: true, low: 15, high: 50 },
  { name: 'Sleeve', required: false, low: 15, high: 45 },
];
/* exact weight (lb, or kg with centimetres) and height (in, or cm) */
const WEIGHT = { in: [60, 700, 'lb'], cm: [27, 318, 'kg'] };
const HEIGHT = { in: [36, 100, 'in'], cm: [91, 254, 'cm'] };

/** what the customer agrees to, word for word as the form shows it (in English) */
export const TERMS = 'By consenting to these terms, I understand that I am placing a "made to measure" order, '
  + 'manufactured in your factory specifically for me, which takes time to make and is typically completed '
  + 'within 3 weeks of the order being placed. Once my order is finalised and in manufacturing, no alteration, '
  + 'redesign, cancellation or refund is possible. The garment is made for me alone: it is mine to keep and '
  + 'cannot be returned.';
export const CONFIRM = 'I have read and agree to these terms, and I confirm that these are my own measurements, '
  + 'taken accurately, and that I am ordering this custom size willingly.';

/** a signature or photo uploaded by routes/custom-size.js */
export const CONSENT_FILE = /^[a-f0-9]{24}\.(png|jpg)$/;
const uploaded = name => CONSENT_FILE.test(String(name || '')) && existsSync(resolve(CONSENT_DIR, name));

/* Height and Weight in the men's chart are a reference, not tape measurements;
   the gloves chart has neither. Same rule as isTape() in the web's
   size-advisor.js. */
const isTape = name => !/^(height|weight)\b/i.test(String(name).trim());

const round1 = n => Math.round(n * 10) / 10;

/**
 * [{ name, required, low, high }] in inches: the nine body measurements, or
 * for gloves the gloves chart's columns; [] when there is nothing to ask.
 */
export function customColumns(category) {
  if (category !== 'gloves') return BODY;
  const chart = (getContent('size.guide') || {}).gloves;
  if (!chart?.rows?.length) return [];
  const rows = chart.rows.map(r => String(r).split('|').map(c => c.trim()));
  return (chart.columns || []).slice(1).map((name, i) => {
    const nums = rows.flatMap(r => (String(r[i + 1] ?? '').match(NUM) || []).map(Number));
    return { name, required: true, low: Math.min(...nums) / 2, high: Math.max(...nums) * 1.5 };
  }).filter(c => isTape(c.name) && Number.isFinite(c.low) && Number.isFinite(c.high));
}

/** the signed part of the form; { consent } or { error } */
function cleanConsent(input, unit, body) {
  const c = input && typeof input === 'object' ? input : {};
  const name = String(c.name || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  if (name.length < 2) return { error: 'Your full name is missing from the consent form.' };
  const out = { name };
  if (body) {
    for (const [key, [low, high, u]] of [['weight', WEIGHT[unit]], ['height', HEIGHT[unit]]]) {
      const v = Number(c[key]);
      if (!Number.isFinite(v) || v <= 0) return { error: `Your exact ${key} is missing.` };
      if (v < low || v > high) return { error: `Your ${key} should be between ${low} and ${high} ${u}.` };
      out[key] = round1(v);
    }
    out.weightUnit = WEIGHT[unit][2];
  }
  if (c.agreed !== true) return { error: 'Please agree to the made-to-measure terms.' };
  if (!uploaded(c.signature)) return { error: 'Please sign the consent form.' };
  out.signature = c.signature;
  if (c.photo) {
    if (!uploaded(c.photo)) return { error: 'Your photo did not upload. Add it again, or leave it out.' };
    out.photo = c.photo;
  }
  out.terms = `${TERMS} ${CONFIRM}`;
  out.lang = c.lang === 'es' ? 'es' : 'en';
  return { consent: out };
}

/**
 * The browser's custom-size answer, checked:
 *   { custom: { unit, values: { Chest: 41, ... }, note, consent } }  or  { error }
 * Only the fields asked for are kept, in the form's order; an optional one
 * left empty is left out.
 */
export function cleanCustom(input, category) {
  const columns = customColumns(category);
  if (!columns.length) return { error: 'This product is not made to custom sizes.' };
  const unit = input?.unit === 'cm' ? 'cm' : 'in';
  const scale = unit === 'cm' ? CM_PER_IN : 1;
  const given = input?.values && typeof input.values === 'object' ? input.values : {};

  const values = {};
  for (const c of columns) {
    const raw = given[c.name];
    if (!c.required && (raw === undefined || raw === null || raw === '')) continue;
    const v = Number(raw);
    if (!Number.isFinite(v) || v <= 0) return { error: `Your ${c.name.toLowerCase()} measurement is missing.` };
    const low = round1(c.low * scale), high = round1(c.high * scale);
    if (v < low || v > high) {
      return { error: `Your ${c.name.toLowerCase()} measurement should be between ${low} and ${high} ${unit}.` };
    }
    values[c.name] = round1(v);
  }
  const { consent, error } = cleanConsent(input?.consent, unit, category !== 'gloves');
  if (error) return { error };
  const note = String(input?.note || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  return { custom: { unit, values, ...(note ? { note } : {}), consent } };
}

/**
 * When the order is placed: when, from where and on what the form was signed,
 * and the order's reference. `items` are priceBasket()'s lines; changed in place.
 */
export function stampConsent(items, req, reference) {
  const at = new Date().toISOString();
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
  const agent = String(req.headers['user-agent'] || '').slice(0, 300);
  for (const item of items) {
    if (item.custom?.consent) Object.assign(item.custom.consent, { signedAt: at, ip, agent, order: reference });
  }
}

/**
 * An order line as an order lookup shows it (the confirmation and tracking
 * pages, which a reference alone opens): the signed form shrinks to who
 * signed it and when. The signature, photo, address and browser are only
 * for the admin.
 */
export const publicCustom = item => (item?.custom?.consent
  ? { ...item, custom: { ...item.custom, consent: { name: item.custom.consent.name, signedAt: item.custom.consent.signedAt } } }
  : item);

/** "Chest 41 · Waist 36 · Hip 40 · Shoulders 18 · Torso 30 in" */
export const customSummary = custom =>
  `${Object.entries(custom.values).map(([k, v]) => `${k} ${v}`).join(' · ')} ${custom.unit}`;
