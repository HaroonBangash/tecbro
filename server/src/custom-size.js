/**
 * Custom sizes: a garment made to the customer's own measurements, asked for
 * on /custom-size/<product>. It goes in the basket like any size, priced as
 * the product's largest size in the colour chosen.
 *
 * The measurements asked for are the columns of the product's own size chart
 * -- the gloves chart for gloves, the men's chart for everything else -- the
 * same rule as productChart() and customFields() in web/lib/size-advisor.js,
 * which build the chart and the form. Change one, change the others.
 *
 * What is checked here: every measurement in the chart is given, as a number,
 * and is plausible -- no less than half the chart's smallest figure and no
 * more than half again its largest. That catches a typo (410 for 41.0) or the
 * wrong unit, without refusing anyone who is genuinely off the chart, which
 * is who a custom size is for.
 */
import { getContent } from './db.js';

const NUM = /\d+(?:\.\d+)?/g;
const CM_PER_IN = 2.54;

/* Height and Weight in the men's chart are a reference, not tape measurements;
   a custom size does not ask for them. Same rule as isTape() in the web's
   size-advisor.js. */
const isTape = name => !/^(height|weight)\b/i.test(String(name).trim());

/** [{ name, min, max }] in inches, from the product's chart; [] when it has none */
export function customColumns(category) {
  const guide = getContent('size.guide') || {};
  const chart = category === 'gloves' ? guide.gloves : guide.men;
  if (!chart?.rows?.length) return [];
  const rows = chart.rows.map(r => String(r).split('|').map(c => c.trim()));
  return (chart.columns || []).slice(1).map((name, i) => {
    const nums = rows.flatMap(r => (String(r[i + 1] ?? '').match(NUM) || []).map(Number));
    return { name, min: Math.min(...nums), max: Math.max(...nums) };
  }).filter(c => isTape(c.name) && Number.isFinite(c.min) && Number.isFinite(c.max));
}

const round1 = n => Math.round(n * 10) / 10;

/**
 * The browser's custom-size answer, checked against the chart's columns:
 *   { custom: { unit, values: { Chest: 41, ... }, note } }  or  { error }
 * Only the chart's own columns are kept, in the chart's order.
 */
export function cleanCustom(input, category) {
  const columns = customColumns(category);
  if (!columns.length) return { error: 'This product is not made to custom sizes.' };
  const unit = input?.unit === 'cm' ? 'cm' : 'in';
  const scale = unit === 'cm' ? CM_PER_IN : 1;
  const given = input?.values && typeof input.values === 'object' ? input.values : {};

  const values = {};
  for (const c of columns) {
    const v = Number(given[c.name]);
    if (!Number.isFinite(v) || v <= 0) return { error: `Your ${c.name.toLowerCase()} measurement is missing.` };
    const low = round1((c.min / 2) * scale), high = round1(c.max * 1.5 * scale);
    if (v < low || v > high) {
      return { error: `Your ${c.name.toLowerCase()} measurement should be between ${low} and ${high} ${unit}.` };
    }
    values[c.name] = round1(v);
  }
  const note = String(input?.note || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  return { custom: { unit, values, ...(note ? { note } : {}) } };
}

/** "Chest 41 · Waist 36 · Sleeve 34 · Inseam 31 in" */
export const customSummary = custom =>
  `${Object.entries(custom.values).map(([k, v]) => `${k} ${v}`).join(' · ')} ${custom.unit}`;
