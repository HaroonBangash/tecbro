/**
 * Small country flags for the currency switcher, drawn here rather than as
 * emoji, which Windows shows as two letters.
 *
 * Each flag is one <img> of an SVG written out below (Nov 2026). They were
 * inline SVG, and the US flag alone was 23 elements in the top bar of every
 * page -- the speed audits' "largest number of children" on the page.
 * Same drawing, same size.
 */
const r = (x, y, w, h, fill) => `<rect x='${x}' y='${y}' width='${w}' height='${h}' fill='${fill}'/>`;
const c = (cx, cy, rr, fill) => `<circle cx='${cx}' cy='${cy}' r='${rr}' fill='${fill}'/>`;

const UNION =
  r(0, 0, 30, 20, '#012169') +
  `<path d='M0 0 30 20M30 0 0 20' stroke='#fff' stroke-width='4'/>` +
  `<path d='M0 0 30 20M30 0 0 20' stroke='#c8102e' stroke-width='1.6'/>` +
  `<path d='M15 0v20M0 10h30' stroke='#fff' stroke-width='6'/>` +
  `<path d='M15 0v20M0 10h30' stroke='#c8102e' stroke-width='3.4'/>`;

const FLAGS = {
  USD:
    r(0, 0, 30, 20, '#fff') +
    [0, 2, 4, 6, 8, 10, 12].map(i => r(0, (i * 20) / 13, 30, 20 / 13, '#b22234')).join('') +
    r(0, 0, 13, (7 * 20) / 13, '#3c3b6e') +
    [[2, 2], [5, 2], [8, 2], [11, 2], [3.5, 4.2], [6.5, 4.2], [9.5, 4.2], [2, 6.4], [5, 6.4], [8, 6.4], [11, 6.4], [3.5, 8.6], [6.5, 8.6], [9.5, 8.6]]
      .map(([x, y]) => c(x, y, 0.6, '#fff')).join(''),
  GBP: UNION,
  EUR:
    r(0, 0, 30, 20, '#003399') +
    Array.from({ length: 12 }, (_, i) => {
      const a = (i * Math.PI) / 6;
      return c((15 + 6 * Math.sin(a)).toFixed(2), (10 - 6 * Math.cos(a)).toFixed(2), 1, '#ffcc00');
    }).join(''),
  CAD:
    r(0, 0, 30, 20, '#fff') + r(0, 0, 7.5, 20, '#d80621') + r(22.5, 0, 7.5, 20, '#d80621') +
    `<path fill='#d80621' d='m15 3 1.4 2.6 1.5-.8-.6 3.2 2-2 .5 1.1 2.2-.4-.8 2.4 1.1.6-3.1 2.5.4 1.4-3.1-.4.1 3.3h-1.2l.1-3.3-3.1.4.4-1.4-3.1-2.5 1.1-.6-.8-2.4 2.2.4.5-1.1 2 2-.6-3.2 1.5.8z'/>`,
  AUD:
    r(0, 0, 30, 20, '#012169') +
    `<g transform='scale(.5)'>${UNION}</g>` +
    c(7.5, 15, 2, '#fff') +
    [[22.5, 3.4], [18.6, 8.2], [26.4, 7], [22.5, 16.4]].map(([x, y]) => c(x, y, 1.1, '#fff')).join('') +
    c(24, 10.6, 0.6, '#fff'),
};

const SRC = Object.fromEntries(Object.entries(FLAGS).map(([k, body]) =>
  [k, `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 20'>${body}</svg>`)}`]));

export default function Flag({ code, width = 22 }) {
  if (!SRC[code]) return null;
  // eslint-disable-next-line @next/next/no-img-element -- an inline drawing, nothing to optimise
  return <img className="flag" src={SRC[code]} width={width} height={(width * 2) / 3} alt="" aria-hidden="true" draggable="false" />;
}
