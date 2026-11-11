/**
 * The size advisor's reckoning. Plain functions, no React, so it can be tested
 * on its own.
 *
 * Body measurements are estimated from height and weight with a simple model
 * fitted to typical adult proportions, nudged by the shape answers, then read
 * against the size chart. An estimate, which is why the page says it is a
 * guide: anyone with a tape measure gets a better answer from the charts.
 *
 * The rules are the ones the guide gives to anyone measuring by hand: every
 * measurement has to fit, and between two sizes take the larger.
 */
export const SHAPES = { narrower: -1.5, average: 0, fuller: 2 };   // inches, against "average"
export const FITS = { close: -1, cut: 0, relaxed: 2 };             // inches of ease

/** "S | 34 - 36 | 28 - 30" -> ["S", "34 - 36", "28 - 30"] */
export const parseRows = chart => (chart?.rows || []).map(r => String(r).split('|').map(c => c.trim()));

/** a cell's top end: "34 - 36" -> 36, "26" -> 26, "Fits most" -> null */
export const topOf = cell => {
  const n = String(cell).match(/\d+(?:\.\d+)?/g);
  return n ? Number(n[n.length - 1]) : null;
};

/* by the columns' English names: on the Spanish site the API sends the shown
   names in `columns` and the English in `columnKeys` (server/src/i18n.js) */
const keysOf = chart => chart.columnKeys || chart.columns || [];
const columnOf = (chart, name) => keysOf(chart).findIndex(c => c.toLowerCase().startsWith(name));

/** the first size whose top end covers the value; rows.length when none does */
export function sizeIndex(rows, column, value) {
  const measured = rows.filter(r => topOf(r[column]) !== null);
  const i = measured.findIndex(r => value <= topOf(r[column]));
  return i < 0 ? measured.length : i;
}

/** body measurements in inches for a height (in) and weight (lb) */
export function estimateBody({ wear, heightIn, weightLb }) {
  const bmi = (703 * weightLb) / (heightIn * heightIn);
  if (wear === 'women') {
    const d = bmi - 22, h = (heightIn - 65) * 0.1;
    return { chest: 36 + 1.05 * d + h, waist: 29.5 + 1.15 * d + h, hips: 39 + 1.1 * d + h, inseam: heightIn * 0.44 };
  }
  const d = bmi - 23, h = (heightIn - 70) * 0.12;
  return { chest: 38.5 + 1.05 * d + h, waist: 33 + 1.25 * d + h, inseam: heightIn * 0.45 };
}

/** the measurements to compare with the chart, with shape and fit applied */
function adjusted(body, { chest = 'average', stomach = 'average', hips = 'average', fit = 'cut' }) {
  const ease = FITS[fit] ?? 0;
  const out = { chest: body.chest + SHAPES[chest] + ease, waist: body.waist + SHAPES[stomach] + ease };
  if (body.hips !== undefined) out.hips = body.hips + SHAPES[hips] + ease;
  return out;
}

/**
 * The recommendation for one set of answers:
 *   { index, size, offChart, sizes, needs: { chest: i, waist: i, hips: i }, inseam, labels }
 * `needs` is the size each measurement alone calls for; `index` the largest.
 */
export function recommend(chart, answers) {
  const rows = parseRows(chart);
  const body = estimateBody(answers);
  const m = adjusted(body, answers);
  const needs = {}, labels = {};
  for (const [key, name] of [['chest', answers.wear === 'women' ? 'bust' : 'chest'], ['waist', 'waist'], ['hips', 'hips']]) {
    if (m[key] === undefined) continue;
    needs[key] = sizeIndex(rows, columnOf(chart, name), m[key]);
    labels[key] = chart.columns[columnOf(chart, name)];
  }
  const index = Math.max(...Object.values(needs));
  const offChart = index >= rows.length;
  return { index, offChart, size: offChart ? null : rows[index][0], sizes: rows.map(r => r[0]), needs, labels, inseam: body.inseam, rows };
}

/** how a size sits on each measurement: [{ key, label, state, text }];
 *  t is the page's translator (lib/i18n), the English as it is without one */
export function fitReport(chart, rec, sizeIdx, fit = 'cut', t = s => s) {
  const said = { close: 'Right for the closer fit', cut: 'Right for the fit it was cut for', relaxed: 'Right for the relaxed fit' }[fit];
  const out = Object.entries(rec.needs).map(([key, need]) => {
    const gap = sizeIdx - need;
    const [state, text] = gap < 0 ? ['tight', gap === -1 ? 'Likely snug' : 'Likely too tight']
      : gap === 0 ? ['right', said] : ['roomy', gap === 1 ? 'A little extra room' : 'Plenty of extra room'];
    return { key, label: rec.labels[key], state, text: t(text) };
  });
  const inseam = topOf(rec.rows[sizeIdx]?.[columnOf(chart, 'inseam')]);
  if (inseam !== null) {
    const d = inseam - rec.inseam;
    const [state, text] = d < -2 ? ['tight', 'May run a little short'] : d > 2 ? ['roomy', 'May run a little long'] : ['right', 'About right for your height'];
    out.push({ key: 'length', label: t('Length'), state, text: t(text) });
  }
  return out;
}

/** gloves and headwear: a single measurement against the chart */
export function recommendByMeasure(chart, value) {
  const rows = parseRows(chart);
  const index = sizeIndex(rows, 1, value);
  const sized = rows.filter(r => topOf(r[1]) !== null);
  return { index, offChart: index >= sized.length, size: sized[index]?.[0] ?? null, sizes: sized.map(r => r[0]) };
}

/** the chart a product page shows: its own kind, only ever from the guide */
/**
 * A column measured with a tape, in inches -- not the Height and Weight the
 * men's chart gives as a reference. Same rule as server/src/custom-size.js.
 */
export const isTape = name => !/^(height|weight)\b/i.test(String(name).trim());

export function productChart(guide, category) {
  const chart = category === 'gloves' ? guide?.gloves : guide?.men;
  if (!chart?.rows?.length) return null;
  const keys = keysOf(chart);
  const inches = chart.columns.map((c, i) => (i && isTape(keys[i]) ? `${c} (in)` : c));
  return { heading: 'Size chart', note: guide.note, columns: inches, rows: parseRows(chart) };
}

/**
 * The measurements a custom-size order asks for: the columns of the product's
 * own chart (the same rule as productChart), each with the chart's range in
 * inches and the guide's words on how to take it. The server checks an order
 * against the same columns (server/src/custom-size.js).
 *   [{ name: 'Chest', min: 30, max: 64, how: 'With your arms relaxed...' }]
 */
export function customFields(guide, category) {
  const chart = category === 'gloves' ? guide?.gloves : guide?.men;
  if (!chart?.rows?.length) return [];
  const rows = parseRows(chart);
  const how = Object.fromEntries((guide.measures || []).map(m => [String(m.key || m.title).toLowerCase(), m.body]));
  const alias = { hand: 'gloves', head: 'headwear' };   // the guide names these by garment
  const shown = chart.columns;
  /* name: the English the order is checked by (server/src/custom-size.js);
     label: what the form shows -- Spanish on the Spanish site */
  return keysOf(chart).slice(1).map((name, i) => {
    const nums = rows.flatMap(r => (String(r[i + 1] ?? '').match(/\d+(?:\.\d+)?/g) || []).map(Number));
    const key = name.toLowerCase();
    return { name, label: shown[i + 1] || name, min: Math.min(...nums), max: Math.max(...nums), how: how[key] || how[alias[key]] || '' };
  }).filter(f => isTape(f.name) && Number.isFinite(f.min) && Number.isFinite(f.max));
}
