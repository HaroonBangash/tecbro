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
 * The nine body measurements of the shop's "Measurements & consent form"
 * (Nov 2026), in its order, for every custom size but gloves. `low`/`high`
 * (inches) are the least and most the server takes (server/src/custom-size.js
 * BODY: the same list, change both); `how` is used where the size guide has
 * no words of its own for that measurement.
 */
export const BODY = [
  { name: 'Chest', label: 'Chest (circumference)', required: true, low: 20, high: 80 },
  { name: 'Waist', label: 'Waist (circumference)', required: true, low: 18, high: 80 },
  { name: 'Hip', label: 'Hip (circumference)', required: true, low: 20, high: 85,
    how: 'Feet together, measure around the fullest part of your hips and seat.' },
  { name: 'Thigh', label: 'Thigh (circumference)', required: false, low: 10, high: 45,
    how: 'Measure around the fullest part of one thigh, just below the crotch.' },
  { name: 'Side length', label: 'Waist to bottom (side length)', required: false, low: 20, high: 60,
    how: 'Down the outside of your leg, from your natural waist to the top of your shoe.' },
  { name: 'Inseam', label: 'Crotch to bottom (inseam)', required: false, low: 15, high: 45 },
  { name: 'Shoulders', label: 'Shoulder to shoulder', required: true, low: 10, high: 30,
    how: 'Across your back, from the tip of one shoulder to the tip of the other.' },
  { name: 'Torso', label: 'Torso, neck to crotch', required: true, low: 15, high: 50,
    how: 'From the base of your neck, down the front of your body to your crotch.' },
  { name: 'Sleeve', label: 'Sleeve length', required: false, low: 15, high: 45 },
];

/**
 * The measurements a custom-size order asks for: for gloves, the columns of
 * the gloves chart; for everything else, the nine of BODY. Each comes with
 * whether it is required, the bounds a figure must fall in (`low`, `high`,
 * inches), the range our own sizes cover where the chart has it (`min`,
 * `max`) and the guide's words on how to take it. The server checks an order
 * against the same fields (server/src/custom-size.js).
 *   [{ name: 'Chest', label: 'Chest (circumference)', required: true, low: 20, high: 80,
 *      min: 30, max: 64, how: 'With your arms relaxed...' }]
 * name: the English the order is checked by; label: what the form shows.
 */
export function customFields(guide, category) {
  const gloves = category === 'gloves';
  const chart = gloves ? guide?.gloves : guide?.men;
  const how = Object.fromEntries((guide?.measures || []).map(m => [String(m.key || m.title).toLowerCase(), m.body]));
  const alias = { hand: 'gloves', head: 'headwear' };   // the guide names these by garment
  const rows = parseRows(chart);
  const columns = chart?.rows?.length ? keysOf(chart).slice(1).map((name, i) => {
    const nums = rows.flatMap(r => (String(r[i + 1] ?? '').match(/\d+(?:\.\d+)?/g) || []).map(Number));
    return { name, label: chart.columns[i + 1] || name, min: Math.min(...nums), max: Math.max(...nums) };
  }).filter(f => isTape(f.name) && Number.isFinite(f.min) && Number.isFinite(f.max)) : [];

  if (gloves) {
    return columns.map(f => ({ ...f, required: true, low: f.min / 2, high: f.max * 1.5,
                               how: how[f.name.toLowerCase()] || how[alias[f.name.toLowerCase()]] || '' }));
  }
  const range = Object.fromEntries(columns.map(f => [f.name, { min: f.min, max: f.max }]));
  return BODY.map(b => ({ ...b, ...range[b.name], how: how[b.name.toLowerCase()] || b.how || '' }));
}
