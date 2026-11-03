'use client';

/**
 * The Analytics page's charts, drawn as plain SVG (no chart library).
 *
 * Two colours only: blue for the period being looked at, grey for the one
 * before it -- validated together for colour-blind separation and contrast on
 * the white panel. Text is never set in the data colour. Every chart answers
 * the pointer and the keyboard, and the trend chart has a table view.
 */
import { useEffect, useRef, useState } from 'react';

export const CURRENT = '#2a78d6';
export const PREVIOUS = '#86857f';

/* ---------------------------------------------------------------- numbers */

const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('en-US');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export const fmt = {
  money: v => usd2.format(v || 0),
  moneyShort: v => (Math.abs(v) >= 10000 ? `$${compact.format(v)}` : usd0.format(v || 0)),
  count: v => whole.format(Math.round(v || 0)),
  countShort: v => (Math.abs(v) >= 10000 ? compact.format(v) : whole.format(Math.round(v || 0))),
  percent: v => (v == null ? '–' : `${(v * 100).toFixed(v < 0.1 ? 2 : 1)}%`),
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
      <span aria-hidden="true">{dir > 0 ? '▲' : dir < 0 ? '▼' : '–'}</span>
      <span className="sr-only">{dir > 0 ? 'up' : dir < 0 ? 'down' : 'unchanged'}</span> {text}
    </span>
  );
}

/* --------------------------------------------------------------- sparkline */

function Spark({ values }) {
  const [ref, w] = useWidth();
  const h = 34;
  const max = Math.max(...values, 0) || 1;
  const pts = values.map((v, i) => [values.length > 1 ? (i / (values.length - 1)) * (w - 4) + 2 : w / 2, h - 3 - (v / max) * (h - 6)]);
  return (
    <div ref={ref} className="an-spark" aria-hidden="true">
      {w > 0 && values.length > 1 && (
        <svg width={w} height={h}>
          <path d={`M${pts.map(p => p.join(',')).join('L')}`} fill="none" stroke={CURRENT} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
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
 * One measure over the days of the period, with the same days of the
 * previous period behind it in grey. Point at it (or focus it and use the
 * arrow keys) for the day's figures.
 */
export function TrendChart({ rows, valueKey, prevKey, format, axisFormat, legend, title }) {
  const [ref, w] = useWidth();
  const [at, setAt] = useState(null);
  const H = 260, top = 14, bottom = 30, left = 58, right = 14;
  const iw = Math.max(0, w - left - right), ih = H - top - bottom;

  const max = Math.max(0, ...rows.map(r => Math.max(r[valueKey] || 0, r[prevKey] || 0)));
  const ticks = ticksFor(max);
  const yMax = ticks[ticks.length - 1] || 1;
  const x = i => left + (rows.length > 1 ? (i / (rows.length - 1)) * iw : iw / 2);
  const y = v => top + ih - ((v || 0) / yMax) * ih;
  const path = key => rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r[key]).toFixed(1)}`).join('');
  const area = `${path(valueKey)}L${x(rows.length - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`;

  // about six dates along the bottom, always the first and the last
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
  const tipLeft = r ? Math.min(Math.max(x(at) + 12, 0), w - 200) : 0;
  const flip = r && x(at) + 212 > w;

  return (
    <div className="an-trend">
      <ul className="an-legend">
        <li><i style={{ background: CURRENT }} />{legend[0]}</li>
        <li><i style={{ background: PREVIOUS }} />{legend[1]}</li>
      </ul>
      <div ref={ref} className="an-trend__plot" onPointerMove={e => w && pick(e.clientX)} onPointerLeave={() => setAt(null)}>
        {w > 0 && (
          <svg width={w} height={H} role="img" aria-label={`${title}. Use the arrow keys for each day.`} tabIndex={0} onKeyDown={onKey} onBlur={() => setAt(null)}>
            {ticks.map(t => (
              <g key={t}>
                <line x1={left} x2={w - right} y1={y(t)} y2={y(t)} className="an-grid" />
                <text x={left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="an-tick">{(axisFormat || format)(t)}</text>
              </g>
            ))}
            {labelled.map(i => (
              <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle'} className="an-tick">{shortDay(rows[i].date)}</text>
            ))}
            <path d={path(prevKey)} fill="none" stroke={PREVIOUS} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            <path d={area} fill={CURRENT} opacity="0.1" />
            <path d={path(valueKey)} fill="none" stroke={CURRENT} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {r && (
              <g>
                <line x1={x(at)} x2={x(at)} y1={top} y2={top + ih} className="an-cross" />
                <circle cx={x(at)} cy={y(r[prevKey])} r="4.5" fill={PREVIOUS} stroke="#fff" strokeWidth="2" />
                <circle cx={x(at)} cy={y(r[valueKey])} r="4.5" fill={CURRENT} stroke="#fff" strokeWidth="2" />
              </g>
            )}
          </svg>
        )}
        {r && (
          <div className="an-tip" style={{ left: flip ? x(at) - 212 : tipLeft, top: 8 }} role="status">
            <p><i style={{ background: CURRENT }} />{longDay(r.date)}<b>{format(r[valueKey])}</b></p>
            <p><i style={{ background: PREVIOUS }} />{longDay(r.prevDate)}<b>{format(r[prevKey])}</b></p>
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
          <span className="an-bars__value">{format(r.value)}{sum ? <small>{fmt.percent(r.value / sum)}</small> : null}</span>
          <span className="an-bars__track" aria-hidden="true"><span style={{ width: r.value > 0 ? `${Math.max(1.5, (r.value / max) * 100)}%` : 0 }} /></span>
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------------ funnel */

/**
 * Visit to purchase, as sessions that reached each step. Each bar is measured
 * against all sessions; between the bars, the share that went on.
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
            {i > 0 && <p className="an-funnel__step">↓ {fmt.percent(fromLast)} went on</p>}
            <div className="an-funnel__row">
              <span className="an-funnel__label">{s.label}</span>
              <span className="an-funnel__value">
                {fmt.count(s.value)} <small>{fmt.percent(share)}</small>
                {i > 0 && prevShare != null && <Delta now={share} before={prevShare} points />}
              </span>
            </div>
            <span className="an-bars__track" aria-hidden="true"><span style={{ width: s.value > 0 ? `${Math.max(1.5, share * 100)}%` : 0 }} /></span>
          </li>
        );
      })}
    </ol>
  );
}

/** Splits a list into its first n and an "Other" row, so no chart grows a ninth colour or a tail. */
export const topWithOther = (rows, n = 6) => {
  if (rows.length <= n) return rows;
  const rest = rows.slice(n).reduce((s, r) => s + r.value, 0);
  return [...rows.slice(0, n), { label: 'Other', value: rest }];
};

