'use client';

/**
 * The admin's charts (Dashboard and Analytics), drawn as plain SVG and HTML --
 * no chart library.
 *
 * Each chart answers one question, and its card says the answer in a
 * sentence (<Story>) before the picture: "Most sales come from Jackets".
 * The form follows the question: a trend is an area, a split of one whole is
 * a segmented bar or a waffle of 100, a ranking is bars, places are a tile
 * map, time of week is a heatmap, money in and out is a waterfall.
 *
 * Colours, validated for colour-blind separation and contrast on the panel
 * (#ffffff, the admin's white panels in styles/admin.css):
 *   SERIES  categories, always in this order (orange, aqua, blue, magenta,
 *           gold, violet); a 7th and later fold into "Other" (grey);
 *   RAMP    amounts on a map or a grid, one hue, darker = more;
 *   CURRENT this period, PREVIOUS (grey) the one before it.
 * Words are never set in a data colour. Every chart answers the pointer, and
 * every figure is also written somewhere as text.
 */
import { useEffect, useId, useRef, useState } from 'react';

export const SERIES = ['#e76624', '#00a888', '#338ced', '#e24d8b', '#d28e05', '#9887ef'];
export const OTHER = '#b3a69c';
export const RAMP = ['#f4a46e', '#ec8442', '#d9621f', '#a8461a', '#6e2a0e'];
export const EMPTY = '#f1ebe5';
export const CURRENT = '#e76624';
export const PREVIOUS = '#9a8b80';
const PANEL = '#ffffff';
const colourOf = (row, i) => (row.label === 'Other' ? OTHER : SERIES[i % SERIES.length]);

/* ---------------------------------------------------------------- numbers */

const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('en-US');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export const fmt = {
  money: v => usd2.format(v || 0),
  money0: v => usd0.format(v || 0),
  moneyShort: v => (Math.abs(v) >= 10000 ? `$${compact.format(v)}` : usd0.format(v || 0)),
  count: v => whole.format(Math.round(v || 0)),
  countShort: v => (Math.abs(v) >= 10000 ? compact.format(v) : whole.format(Math.round(v || 0))),
  percent: v => (v == null ? '–' : `${(v * 100).toFixed(v < 0.1 ? 2 : 1)}%`),
  share: v => (v == null ? '–' : `${Math.round(v * 100)}%`),
};

/** "Oct 3" from "2026-10-03" -- the day as written, no time zone shift. */
export const shortDay = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const longDay = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function niceStep(raw) {
  const exp = 10 ** Math.floor(Math.log10(raw));
  const f = raw / exp;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp;
}
function ticksFor(max, count = 4) {
  if (!(max > 0)) return [0, 1];
  const step = niceStep(max / count);
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => +(i * step).toFixed(6));
}

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/**
 * A floating label inside a chart's box: show(event or element, content).
 * The box needs position: relative (the .an-box class).
 */
function useTip() {
  const box = useRef(null);
  const [tip, setTip] = useState(null);
  const show = (e, content) => {
    const b = box.current?.getBoundingClientRect();
    if (!b) return;
    let x, y;
    if (e.clientX != null && e.type !== 'focus') { x = e.clientX - b.left; y = e.clientY - b.top; }
    else { const r = e.currentTarget.getBoundingClientRect(); x = r.left + r.width / 2 - b.left; y = r.top - b.top; }
    setTip({ x, y, w: b.width, content });
  };
  const node = tip && (
    <div className="an-tip an-tip--float" role="status"
         style={{ left: Math.max(4, Math.min(tip.x - 90, tip.w - 184)), top: Math.max(0, tip.y - 64) }}>
      {tip.content}
    </div>
  );
  return { box, show, hide: () => setTip(null), node };
}

/* -------------------------------------------------------------- the story */

/** The answer, in words, above the picture. */
export function Story({ children }) {
  if (!children) return null;
  return <p className="an-story">{children}</p>;
}

/* ------------------------------------------------------------ change chip */

/**
 * The change against the previous period: arrow, sign and percentage, so it
 * never rests on colour. `upIsGood` false flips the colour, not the arrow.
 */
export function Delta({ now, before, upIsGood = true, points = false }) {
  if (now == null || before == null) return null;
  let text, dir;
  if (points) {                       // rates: the difference in percentage points
    const d = (now - before) * 100;
    dir = Math.abs(d) < 0.05 ? 0 : Math.sign(d);
    text = `${Math.abs(d).toFixed(1)} pts`;
  } else if (!before) {
    if (!now) return <span className="an-delta an-delta--flat">no change</span>;
    return <span className="an-delta an-delta--new">new</span>;
  } else {
    const d = (now - before) / Math.abs(before);
    dir = Math.abs(d) < 0.0005 ? 0 : Math.sign(d);
    text = `${Math.abs(d * 100).toFixed(Math.abs(d) < 0.1 ? 1 : 0)}%`;
  }
  const good = dir === 0 ? 'flat' : (dir > 0) === upIsGood ? 'good' : 'bad';
  return (
    <span className={`an-delta an-delta--${good}`}>
      <span aria-hidden="true">{dir > 0 ? '↑' : dir < 0 ? '↓' : '–'}</span>
      <span className="sr-only">{dir > 0 ? 'up' : dir < 0 ? 'down' : 'unchanged'}</span> {text}
    </span>
  );
}

/** "up 12%" / "down 3%" / "the same as", for sentences */
export function changeWords(now, before) {
  if (!before) return now ? 'new this period' : 'no change';
  const d = (now - before) / Math.abs(before);
  if (Math.abs(d) < 0.005) return 'about the same as before';
  return `${d > 0 ? 'up' : 'down'} ${Math.abs(d * 100).toFixed(Math.abs(d) < 0.1 ? 1 : 0)}% on the period before`;
}

/* --------------------------------------------------------------- sparkline */

function Spark({ values }) {
  const [ref, w] = useWidth();
  const id = useId().replace(/:/g, '');
  const h = 38;
  const max = Math.max(...values, 0) || 1;
  const pts = values.map((v, i) => [values.length > 1 ? (i / (values.length - 1)) * (w - 4) + 2 : w / 2, h - 3 - (v / max) * (h - 8)]);
  const line = `M${pts.map(p => p.map(n => n.toFixed(1)).join(',')).join('L')}`;
  return (
    <div ref={ref} className="an-spark" aria-hidden="true">
      {w > 0 && values.length > 1 && (
        <svg width={w} height={h}>
          <defs><linearGradient id={`sp${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={CURRENT} stopOpacity=".35" /><stop offset="1" stopColor={CURRENT} stopOpacity="0" /></linearGradient></defs>
          <path d={`${line}L${pts.at(-1)[0].toFixed(1)},${h}L${pts[0][0].toFixed(1)},${h}Z`} fill={`url(#sp${id})`} />
          <path d={line} fill="none" stroke={CURRENT} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- stat tile */

export function Stat({ label, value, now, before, upIsGood, points, trend, note }) {
  return (
    <div className="an-stat">
      <p className="an-stat__label">{label}</p>
      <p className="an-stat__value">{value}</p>
      <p className="an-stat__foot">
        <Delta now={now} before={before} upIsGood={upIsGood} points={points} />
        {note && <span className="an-stat__note">{note}</span>}
      </p>
      {trend && <Spark values={trend} />}
    </div>
  );
}

/* ------------------------------------------------------------- trend chart */

/**
 * One measure over time as a glowing area, with the same days of the
 * previous period behind it as a grey line (when there is one). Point at it,
 * or focus it and use the arrow keys, for the figures of a day.
 */
export function TrendChart({ rows, valueKey, prevKey, format, axisFormat, legend, title, height = 260, labelOf = r => shortDay(r.date), tipOf = r => longDay(r.date), prevTipOf = r => longDay(r.prevDate) }) {
  const [ref, w] = useWidth();
  const id = useId().replace(/:/g, '');
  const [at, setAt] = useState(null);
  const H = height, top = 16, bottom = 30, left = 54, right = 12;
  const iw = Math.max(0, w - left - right), ih = H - top - bottom;

  const max = Math.max(0, ...rows.map(r => Math.max(r[valueKey] || 0, prevKey ? r[prevKey] || 0 : 0)));
  const ticks = ticksFor(max);
  const yMax = ticks[ticks.length - 1] || 1;
  const x = i => left + (rows.length > 1 ? (i / (rows.length - 1)) * iw : iw / 2);
  const y = v => top + ih - ((v || 0) / yMax) * ih;
  const path = key => rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r[key]).toFixed(1)}`).join('');
  const area = rows.length ? `${path(valueKey)}L${x(rows.length - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z` : '';

  const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor(iw / 90))));
  const labelled = rows.map((r, i) => i).filter(i => i % every === 0 || i === rows.length - 1)
    .filter((i, k, all) => k === all.length - 1 || all[k + 1] - i >= every * 0.6 || i === 0);

  const pick = clientX => {
    const box = ref.current.getBoundingClientRect();
    const rel = clientX - box.left - left;
    setAt(Math.max(0, Math.min(rows.length - 1, Math.round(rows.length > 1 ? (rel / iw) * (rows.length - 1) : 0))));
  };
  const onKey = e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setAt(a => Math.max(0, Math.min(rows.length - 1, (a ?? (e.key === 'ArrowRight' ? -1 : rows.length)) + (e.key === 'ArrowRight' ? 1 : -1))));
    } else if (e.key === 'Escape') setAt(null);
  };
  const r = at != null ? rows[at] : null;
  const tipW = 190;
  const tipX = r ? Math.max(0, Math.min(x(at) - tipW / 2, w - tipW)) : 0;
  const tipY = r ? Math.max(0, y(r[valueKey]) - 78) : 0;

  return (
    <div className="an-trend">
      {legend && prevKey && (
        <ul className="an-legend">
          <li><i style={{ background: CURRENT }} />{legend[0]}</li>
          <li><i style={{ background: PREVIOUS }} />{legend[1]}</li>
        </ul>
      )}
      <div ref={ref} className="an-trend__plot" onPointerMove={e => w && pick(e.clientX)} onPointerLeave={() => setAt(null)}>
        {w > 0 && (
          <svg width={w} height={H} role="img" aria-label={`${title}. Use the arrow keys for each point.`} tabIndex={0} onKeyDown={onKey} onBlur={() => setAt(null)}>
            <defs>
              <linearGradient id={`ar${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={CURRENT} stopOpacity=".55" />
                <stop offset=".7" stopColor={CURRENT} stopOpacity=".12" />
                <stop offset="1" stopColor={CURRENT} stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map(t => (
              <g key={t}>
                <line x1={left} x2={w - right} y1={y(t)} y2={y(t)} className="an-grid" />
                <text x={left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="an-tick">{(axisFormat || format)(t)}</text>
              </g>
            ))}
            {labelled.map(i => (
              <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle'} className="an-tick">{labelOf(rows[i])}</text>
            ))}
            {prevKey && <path d={path(prevKey)} fill="none" stroke={PREVIOUS} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" opacity=".8" />}
            <path d={area} fill={`url(#ar${id})`} />
            <path d={path(valueKey)} fill="none" stroke={CURRENT} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {r && (
              <g>
                <line x1={x(at)} x2={x(at)} y1={top} y2={top + ih} className="an-cross" />
                {prevKey && <circle cx={x(at)} cy={y(r[prevKey])} r="4.5" fill={PREVIOUS} stroke={PANEL} strokeWidth="2" />}
                <circle cx={x(at)} cy={y(r[valueKey])} r="9" fill={CURRENT} opacity=".25" />
                <circle cx={x(at)} cy={y(r[valueKey])} r="5" fill="#fff" stroke={CURRENT} strokeWidth="2.5" />
              </g>
            )}
          </svg>
        )}
        {r && (
          <div className="an-pill" style={{ left: tipX, top: tipY, width: tipW }} role="status">
            <p className="an-pill__day">{tipOf(r)}</p>
            <p className="an-pill__value">{format(r[valueKey])}</p>
            {prevKey && <p className="an-pill__prev">{prevTipOf(r)}: {format(r[prevKey])}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

/** The same figures as a table, for anyone who would rather read than look. */
export function TrendTable({ rows, columns }) {
  return (
    <div className="adm-scroll an-table">
      <table className="adm-table">
        <thead><tr><th>Day</th>{columns.map(c => <th key={c.label} className="num">{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.date}><td>{longDay(r.date)}</td>{columns.map(c => <td key={c.label} className="num">{c.value(r)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------------------------------------------------------- bar list */

/**
 * Ranked rows with a bar each, longest first: products, sources, countries.
 * Every value is written beside its bar, so the bars only show proportion.
 */
export function BarList({ rows, format, empty = 'Nothing yet for these dates.', total }) {
  const max = Math.max(0, ...rows.map(r => r.value));
  const sum = total ?? rows.reduce((n, r) => n + r.value, 0);
  if (!rows.length || !max) return <p className="an-empty">{empty}</p>;
  return (
    <ol className="an-bars">
      {rows.map(r => (
        <li key={r.label} title={`${r.label}: ${format(r.value)}${sum ? ` (${fmt.percent(r.value / sum)})` : ''}`}>
          <span className="an-bars__label">{r.label}</span>
          <span className="an-bars__value">{format(r.value)}{sum ? <small>{fmt.share(r.value / sum)}</small> : null}</span>
          <span className="an-bars__track" aria-hidden="true"><span style={{ width: r.value > 0 ? `${Math.max(1.5, (r.value / max) * 100)}%` : 0 }} /></span>
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------------ funnel */

/**
 * Visit to purchase, drawn as a funnel: each step's band is as wide as the
 * share of visits that got that far, centred, so the narrowing is the story.
 * Between the steps, the share that went on.
 */
export function Funnel({ steps, previous }) {
  const first = steps[0]?.value || 0;
  if (!first) return <p className="an-empty">No visits recorded for these dates yet.</p>;
  return (
    <ol className="an-funnel">
      {steps.map((s, i) => {
        const share = s.value / first;
        const fromLast = i ? (steps[i - 1].value ? s.value / steps[i - 1].value : 0) : null;
        const prevShare = previous && previous[0] ? previous[i] / previous[0] : null;
        return (
          <li key={s.label}>
            {i > 0 && <p className="an-funnel__step"><span aria-hidden="true">↓</span> {fmt.share(fromLast)} went on</p>}
            <div className="an-funnel__row">
              <span className="an-funnel__label">{s.label}</span>
              <span className="an-funnel__band" aria-hidden="true">
                <span style={{ width: s.value > 0 ? `${Math.max(3, share * 100)}%`: 0, opacity: 1 - i * 0.12 }} />
              </span>
              <span className="an-funnel__value">
                {fmt.count(s.value)} <small>{fmt.share(share)}</small>
                {i > 0 && prevShare != null && <Delta now={share} before={prevShare} points />}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* -------------------------------------------------------------- waterfall */

/**
 * How one figure becomes another, step by step: gross sales, less discounts,
 * plus shipping, equals total sales. Totals stand on the floor; each step in
 * between floats from where the last one ended.
 */
export function Waterfall({ steps, format, height = 230 }) {
  const [ref, w] = useWidth();
  const tip = useTip();
  let run = 0;
  const bars = steps.map(s => {
    if (s.kind === 'total' || s.kind === 'start') { run = s.value; return { ...s, from: 0, to: s.value }; }
    const from = run; run += s.kind === 'minus' ? -s.value : s.value;
    return { ...s, from, to: run };
  });
  const max = Math.max(1, ...bars.map(b => Math.max(b.from, b.to)));
  const top = 26, bottom = 40, H = height, ih = H - top - bottom;
  const n = bars.length, gap = Math.min(40, w / n * 0.35), bw = n ? (w - gap * (n - 1)) / n : 0;
  const y = v => top + ih - (v / max) * ih;
  const fill = b => (b.kind === 'minus' ? '#e24d8b' : b.kind === 'plus' ? '#00a888' : CURRENT);
  return (
    <div ref={ref} className="an-box">
      <div ref={tip.box} className="an-box" onPointerLeave={tip.hide}>
        {w > 0 && (
          <svg width={w} height={H} role="img" aria-label={bars.map(b => `${b.label} ${format(b.value)}`).join(', ')}>
            <line x1="0" x2={w} y1={y(0)} y2={y(0)} className="an-axis" />
            {bars.map((b, i) => {
              const x = i * (bw + gap), y1 = y(Math.max(b.from, b.to)), y2 = y(Math.min(b.from, b.to));
              const hgt = Math.max(2, y2 - y1);
              const sign = b.kind === 'minus' ? '−' : b.kind === 'plus' ? '+' : '';
              return (
                <g key={b.label} tabIndex={0} onPointerMove={e => tip.show(e, <><b>{b.label}</b><span>{sign}{format(b.value)}</span></>)} onFocus={e => tip.show(e, <><b>{b.label}</b><span>{sign}{format(b.value)}</span></>)} onBlur={tip.hide}>
                  <rect x={x} y={y1} width={bw} height={hgt} rx="6" fill={fill(b)} />
                  {i < n - 1 && <line x1={x + bw} x2={x + bw + gap} y1={y(b.to)} y2={y(b.to)} className="an-connector" />}
                  <text x={x + bw / 2} y={y1 - 8} textAnchor="middle" className="an-val">{sign}{format(b.value)}</text>
                  <text x={x + bw / 2} y={H - 22} textAnchor="middle" className="an-tick an-tick--strong">{b.label}</text>
                  {b.note && <text x={x + bw / 2} y={H - 7} textAnchor="middle" className="an-tick">{b.note}</text>}
                </g>
              );
            })}
          </svg>
        )}
        {tip.node}
      </div>
    </div>
  );
}

/* --------------------------------------------------- one whole, in parts */

/**
 * One whole split into its parts, at a glance: one tall bar, a block per part
 * (up to six, the rest as Other), its share written on it where it fits, and
 * the names with their figures underneath.
 */
export function SegmentedBar({ rows, format, empty = 'Nothing yet for these dates.' }) {
  const tip = useTip();
  const parts = topWithOther(rows.filter(r => r.value > 0), 5);
  const sum = parts.reduce((n, r) => n + r.value, 0);
  if (!sum) return <p className="an-empty">{empty}</p>;
  return (
    <div className="an-seg">
      <div ref={tip.box} className="an-box an-seg__bar" onPointerLeave={tip.hide}>
        {parts.map((r, i) => {
          const share = r.value / sum;
          const body = <><b>{r.label}</b><span>{format(r.value)} · {fmt.share(share)}</span></>;
          return (
            <span key={r.label} className="an-seg__part" tabIndex={0} style={{ flexGrow: r.value, background: colourOf(r, i) }}
                  onPointerMove={e => tip.show(e, body)} onFocus={e => tip.show(e, body)} onBlur={tip.hide}
                  aria-label={`${r.label}: ${format(r.value)}, ${fmt.share(share)}`}>
              {share >= 0.1 && <em>{fmt.share(share)}</em>}
            </span>
          );
        })}
        {tip.node}
      </div>
      <ul className="an-keys">
        {parts.map((r, i) => (
          <li key={r.label}><i style={{ background: colourOf(r, i) }} /><span>{r.label}</span><b>{format(r.value)}</b><small>{fmt.share(r.value / sum)}</small></li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A waffle: 100 squares, each one in a hundred visits (or orders...), so a
 * share reads as a count: "62 of every 100 visits are on a phone".
 */
export function Waffle({ rows, unit = 'visits' }) {
  const [hover, setHover] = useState(null);
  const parts = topWithOther(rows.filter(r => r.value > 0), 5);
  const sum = parts.reduce((n, r) => n + r.value, 0);
  if (!sum) return <p className="an-empty">Nothing yet for these dates.</p>;
  // largest remainder, so the squares add up to exactly 100
  const raw = parts.map(r => (r.value / sum) * 100);
  const n = raw.map(Math.floor);
  let left = 100 - n.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { n[i]++; left--; } });
  const cells = n.flatMap((k, i) => Array(k).fill(i));
  return (
    <div className="an-waffle">
      <div className="an-waffle__grid" role="img" aria-label={parts.map((r, i) => `${r.label}: ${n[i]} in 100 ${unit}`).join(', ')}>
        {cells.map((p, k) => (
          <span key={k} style={{ background: colourOf(parts[p], p), opacity: hover == null || hover === p ? 1 : 0.25 }} />
        ))}
      </div>
      <ul className="an-keys an-keys--tall">
        {parts.map((r, i) => (
          <li key={r.label} tabIndex={0} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}>
            <i style={{ background: colourOf(r, i) }} /><span><b className="an-big">{n[i]}</b> in 100 · {r.label}</span><small>{fmt.count(r.value)}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- places */

/* Each state as a square, roughly where it is on the map (11 x 8). */
const TILES = {
  AK: [0, 0], ME: [10, 0], WI: [5, 1], VT: [9, 1], NH: [10, 1],
  WA: [0, 2], ID: [1, 2], MT: [2, 2], ND: [3, 2], MN: [4, 2], IL: [5, 2], MI: [6, 2], NY: [8, 2], MA: [9, 2],
  OR: [0, 3], NV: [1, 3], WY: [2, 3], SD: [3, 3], IA: [4, 3], IN: [5, 3], OH: [6, 3], PA: [7, 3], NJ: [8, 3], CT: [9, 3], RI: [10, 3],
  CA: [0, 4], UT: [1, 4], CO: [2, 4], NE: [3, 4], MO: [4, 4], KY: [5, 4], WV: [6, 4], VA: [7, 4], MD: [8, 4], DE: [9, 4],
  AZ: [1, 5], NM: [2, 5], KS: [3, 5], AR: [4, 5], TN: [5, 5], NC: [6, 5], SC: [7, 5], DC: [8, 5],
  OK: [3, 6], LA: [4, 6], MS: [5, 6], AL: [6, 6], GA: [7, 6],
  HI: [0, 7], TX: [3, 7], FL: [8, 7],
};
const rampFor = (v, max) => (v > 0 ? RAMP[Math.min(RAMP.length - 1, Math.floor((v / max) * RAMP.length - 1e-9))] : EMPTY);

/**
 * The US as a grid of equal squares, each state as bright as its sales, with
 * the leading states listed beside it in words.
 */
export function TileMap({ rows, format, total }) {
  const tip = useTip();
  const by = Object.fromEntries(rows.map(r => [r.code, r]));
  const max = Math.max(0, ...rows.map(r => r.value));
  const sum = total ?? rows.reduce((n, r) => n + r.value, 0);
  if (!max) return <p className="an-empty">No orders with a US state for these dates.</p>;
  return (
    <div className="an-map">
      <div ref={tip.box} className="an-box an-map__grid" onPointerLeave={tip.hide}>
        {Object.entries(TILES).map(([code, [c, r]]) => {
          const row = by[code];
          const v = row?.value || 0;
          const bg = rampFor(v, max);
          const body = <><b>{row?.name || code}</b><span>{v ? `${format(v)} · ${fmt.share(v / sum)} of sales` : 'No orders'}</span></>;
          return (
            <span key={code} className={`an-tile${v ? ' has' : ''}`} tabIndex={v ? 0 : -1}
                  style={{ gridColumn: c + 1, gridRow: r + 1, background: bg, color: RAMP.indexOf(bg) >= 2 ? '#fff' : v ? '#3a1a08' : '#a3958b' }}
                  onPointerMove={e => tip.show(e, body)} onFocus={e => tip.show(e, body)} onBlur={tip.hide}>{code}</span>
          );
        })}
        {tip.node}
      </div>
      <div className="an-map__side">
        <div className="an-scale" aria-hidden="true">
          <span>Less</span>{RAMP.map(c => <i key={c} style={{ background: c }} />)}<span>More</span>
        </div>
        <ol className="an-rank">
          {rows.slice(0, 5).map(r => (
            <li key={r.code}><span>{r.name}</span><b>{format(r.value)}</b><small>{fmt.share(r.value / sum)}</small></li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/* ----------------------------------------------------- the time of week */

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const hourName = h => (h === 0 ? '12 am' : h < 12 ? `${h} am` : h === 12 ? '12 pm' : `${h - 12} pm`);

/** the busiest hour of the week, in words: "Tuesdays, 8 to 9 pm" */
export function busiest(grid) {
  let best = null;
  grid.forEach((row, d) => row.forEach((n, h) => { if (n && (!best || n > best.n)) best = { d, h, n }; }));
  const plural = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
  return best && { ...best, text: `${plural[best.d]}, ${hourName(best.h)} to ${hourName((best.h + 1) % 24)}` };
}

/**
 * When orders come in: the week as a grid, a row per day and a column per
 * hour, each square as bright as the orders placed in it.
 */
export function Heatmap({ grid, unit = 'orders' }) {
  const tip = useTip();
  const max = Math.max(0, ...grid.flat());
  if (!max) return <p className="an-empty">No {unit} for these dates.</p>;
  const dayTotals = grid.map(r => r.reduce((a, b) => a + b, 0));
  return (
    <div className="an-heat">
      <div ref={tip.box} className="an-box an-heat__scroll" onPointerLeave={tip.hide}>
        <div className="an-heat__grid" role="img" aria-label={`${unit} by day and hour; the busiest is ${busiest(grid)?.text}`}>
          <span />
          {Array.from({ length: 24 }, (_, h) => <span key={h} className="an-heat__h">{h % 3 === 0 ? hourName(h).replace(' ', '') : ''}</span>)}
          <span />
          {DAY_ORDER.map(d => [
            <span key={`l${d}`} className="an-heat__d">{DAYS[d]}</span>,
            ...grid[d].map((n, h) => (
              <span key={`${d}-${h}`} className="an-heat__c" style={{ background: rampFor(n, max) }}
                    onPointerMove={e => tip.show(e, <><b>{DAYS[d]}, {hourName(h)}–{hourName((h + 1) % 24)}</b><span>{fmt.count(n)} {n === 1 ? unit.replace(/s$/, '') : unit}</span></>)} />
            )),
            <span key={`t${d}`} className="an-heat__t">{fmt.count(dayTotals[d])}</span>,
          ])}
        </div>
        {tip.node}
      </div>
      <div className="an-scale" aria-hidden="true"><span>Fewer</span><i style={{ background: EMPTY }} />{RAMP.map(c => <i key={c} style={{ background: c }} />)}<span>More {unit}</span></div>
    </div>
  );
}

/* ------------------------------------------------- columns, one stands out */

/**
 * A few periods side by side (months), the one that matters lit and the rest
 * in brown, its figure in a pill above it. Point at any column for its figure.
 */
export function Columns({ rows, format, highlight = rows.length - 1, height = 220 }) {
  const [ref, w] = useWidth();
  const tip = useTip();
  const id = useId().replace(/:/g, '');
  const max = Math.max(1, ...rows.map(r => r.value));
  const top = 34, bottom = 26, ih = height - top - bottom;
  const n = rows.length, gap = Math.max(6, Math.min(16, (w / n) * 0.18)), bw = n ? (w - gap * (n - 1)) / n : 0;
  const best = rows.reduce((b, r, i) => (r.value > rows[b].value ? i : b), 0);
  return (
    <div ref={ref} className="an-box">
      <div ref={tip.box} className="an-box" onPointerLeave={tip.hide}>
        {w > 0 && (
          <svg width={w} height={height} role="img" aria-label={rows.map(r => `${r.label} ${format(r.value)}`).join(', ')}>
            <defs>
              <linearGradient id={`hi${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f59a5e" /><stop offset="1" stopColor={CURRENT} stopOpacity=".25" /></linearGradient>
              <linearGradient id={`lo${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e7bfa1" /><stop offset="1" stopColor="#f1d9c6" stopOpacity=".7" /></linearGradient>
            </defs>
            {rows.map((r, i) => {
              const x = i * (bw + gap), h = Math.max(3, (r.value / max) * ih), y = top + ih - h;
              const lit = i === highlight;
              const body = <><b>{r.long || r.label}</b><span>{format(r.value)}</span></>;
              return (
                <g key={r.label} tabIndex={0} onPointerMove={e => tip.show(e, body)} onFocus={e => tip.show(e, body)} onBlur={tip.hide}>
                  <rect x={x} y={top} width={bw} height={ih} fill="transparent" />
                  <rect x={x} y={y} width={bw} height={h} rx="8" fill={`url(#${lit ? 'hi' : 'lo'}${id})`} />
                  <rect x={x} y={y} width={bw} height="3" rx="1.5" fill={lit ? '#b84e12' : '#cf9f7d'} />
                  {(lit || (i === best && best !== highlight)) && (
                    <g>
                      <rect x={Math.max(0, Math.min(w - 68, x + bw / 2 - 34))} y={y - 28} width="68" height="22" rx="11" className={lit ? 'an-tag an-tag--lit' : 'an-tag'} />
                      <text x={Math.max(34, Math.min(w - 34, x + bw / 2))} y={y - 13} textAnchor="middle" className={lit ? 'an-tag__t an-tag__t--lit' : 'an-tag__t'}>{format(r.value)}</text>
                    </g>
                  )}
                  <text x={x + bw / 2} y={height - 6} textAnchor="middle" className={`an-tick${lit ? ' an-tick--strong' : ''}`}>{r.label}</text>
                </g>
              );
            })}
          </svg>
        )}
        {tip.node}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- meters */

/** One share of a whole, as a ring with the figure in the middle. */
export function Ring({ value, label, size = 132 }) {
  const v = Math.max(0, Math.min(1, value || 0));
  const r = size / 2 - 9, c = 2 * Math.PI * r;
  return (
    <div className="an-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e3d6cc" strokeWidth="12" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={CURRENT} strokeWidth="12" strokeLinecap="round"
                strokeDasharray={`${c * v} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <p><b>{fmt.share(v)}</b><span>{label}</span></p>
    </div>
  );
}

/** Rows, each a share of its own whole: "38 of 40 products published". */
export function Meters({ rows }) {
  return (
    <ul className="an-meters">
      {rows.map(r => {
        const share = r.of ? r.value / r.of : 0;
        return (
          <li key={r.label}>
            <span className="an-meters__label">{r.label}</span>
            <span className="an-meters__value">{r.text || `${fmt.count(r.value)} of ${fmt.count(r.of)}`}</span>
            <span className="an-meters__track" aria-hidden="true"><span style={{ width: `${Math.max(r.value ? 2 : 0, share * 100)}%`, background: r.tone === 'bad' ? '#e24d8b' : CURRENT }} /></span>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------------------------------------------------- the pipeline */

/** Orders by where they stand, left to right, as the work flows: not a chart, a row of steps. */
export function Pipeline({ steps }) {
  return (
    <ol className="an-pipe">
      {steps.map((s, i) => (
        <li key={s.label} className={s.value ? 'has' : ''}>
          {s.href ? <a href={s.href}><b>{fmt.count(s.value)}</b><span>{s.label}</span></a> : <div><b>{fmt.count(s.value)}</b><span>{s.label}</span></div>}
          {i < steps.length - 1 && <i aria-hidden="true">→</i>}
        </li>
      ))}
    </ol>
  );
}

/** Splits a list into its first n and an "Other" row, so no chart grows a seventh colour or a tail. */
export const topWithOther = (rows, n = 6) => {
  if (rows.length <= n + 1) return rows;
  const rest = rows.slice(n).reduce((s, r) => s + r.value, 0);
  return [...rows.slice(0, n), { label: 'Other', value: rest }];
};
