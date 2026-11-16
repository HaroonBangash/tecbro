/**
 * Putting a rail garment on a hanger (Nov 2026).
 *
 * The rail's photos are 960x1200 cut-outs of a garment on a wooden hanger,
 * the hook's top at the top centre (13px down), the garment's hem 1163px
 * down: the bar runs through the hooks, so a photo without a hanger hangs
 * from nothing. A front photo uploaded without one (seen from its top: a
 * hook is a narrow wire at the centre; a garment's top is wide, or two
 * straps) is laid out like the others and given the hanger drawn here:
 *
 *   bib overalls (two straps at the top): the straps start 88px down and
 *     run over the hanger's arms, as in the photos made for the rail;
 *   anything else (a collar): it starts 58px down, under the hanger's neck,
 *     the arms inside the shoulders (narrowed to fit them).
 *
 * Only a photo whose background was removed: on one kept as it was, the
 * hanger would be hidden behind the backdrop.
 */
import sharp from 'sharp';

const W = 960, H = 1200;
const CX = 478;             // the hook's centre, as in the rail's photos
const HEM = 1163;           // the garment's lowest point
const TOP = { bib: 88, collar: 58 };
const MAX_W = 700;          // widest garment
const ARMS = 302;           // tip to tip

const SOLID = 60;           // alpha counted as part of the garment

/* the wooden hanger and its wire hook; arms scaled across by `k` */
const hangerSvg = k => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f2d2aa"/><stop offset=".55" stop-color="#e6bb8b"/><stop offset="1" stop-color="#d4a271"/>
    </linearGradient>
    <linearGradient id="steel" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#8d9298"/><stop offset=".5" stop-color="#d7dadd"/><stop offset="1" stop-color="#8d9298"/>
    </linearGradient>
  </defs>
  <path d="M459 28 C457 18 467 11.5 477 11.5 C489 11.5 496 19 495 28 C494 37 486 42 481.5 47 C478.6 50 478.2 53 478.2 58"
        fill="none" stroke="#9a9fa5" stroke-width="3.6" stroke-linecap="round"/>
  <path d="M459 28 C457 18 467 11.5 477 11.5 C489 11.5 496 19 495 28 C494 37 486 42 481.5 47 C478.6 50 478.2 53 478.2 58"
        fill="none" stroke="#e2e5e8" stroke-width="1.1" stroke-linecap="round" transform="translate(-.7 -.5)" opacity=".85"/>
  <g transform="translate(${CX} 0) scale(${k.toFixed(3)} 1) translate(${-CX} 0)">
    <path d="M478 55 C462 56 446 63 430 74 C405 92 370 117 340 134 C330 138 324 143 326 149 C328 155 334 157 341 155
             C368 147 398 128 424 110 C444 96 462 88 478 85
             C494 88 512 96 532 110 C558 128 588 147 615 155 C622 157 628 155 630 149 C632 143 626 138 616 134
             C586 117 551 92 526 74 C510 63 494 56 478 55 Z"
          fill="url(#wood)" stroke="#b9875a" stroke-opacity=".45" stroke-width="1.2"/>
    <path d="M472 58 C456 61 440 69 427 78 C403 95 372 117 344 132" fill="none" stroke="#fbe6c8" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>
    <path d="M484 58 C500 61 516 69 529 78 C553 95 584 117 612 132" fill="none" stroke="#fbe6c8" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>
    <path d="M352 129 l5 6 l5 -9 M604 129 l-5 6 l-5 -9" fill="none" stroke="#b9875a" stroke-width="1.3" stroke-linejoin="round" opacity=".7"/>
  </g>
  <rect x="474.4" y="50" width="7.6" height="10" rx="2" fill="url(#steel)"/>
</svg>`;

/* the opaque spans along row y: [[from, to], ...], ignoring specks */
function spans(px, w, y, min = 6) {
  const out = [];
  let start = -1;
  for (let x = 0; x <= w; x++) {
    const on = x < w && px[(y * w + x) * 4 + 3] > SOLID;
    if (on && start < 0) start = x;
    if (!on && start >= 0) { if (x - start >= min) out.push([start, x - 1]); start = -1; }
  }
  return out;
}

/* the garment's bounds, from its solid pixels */
function bounds(px, w, h) {
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (px[(y * w + x) * 4 + 3] <= SOLID) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { x0, x1, y0, y1 };
}

/** Is the photo's top a hanger's hook: a narrow wire near the middle? */
function hooked(px, w, h, b) {
  let lo = w, hi = -1;
  for (let y = b.y0; y <= Math.min(b.y1, b.y0 + Math.round(h * 0.02)); y++) {
    for (const [a, z] of spans(px, w, y, 1)) { lo = Math.min(lo, a); hi = Math.max(hi, z); }
  }
  return hi >= 0 && hi - lo < w * 0.07 && Math.abs((lo + hi) / 2 - w / 2) < w * 0.12;
}

/**
 * The photo on a hanger, when it has none. `input` is a transparent cut-out
 * (cutout.js). Returns { buffer, added }: the same photo when it has a hook
 * already (or is empty), a new 960x1200 WebP when a hanger was added.
 */
export async function onHanger(input) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const px = data;
  const b = bounds(px, w, h);
  if (!b || hooked(px, w, h, b)) return { buffer: input, added: false };

  const gw = b.x1 - b.x0 + 1, gh = b.y1 - b.y0 + 1;
  /* two straps a little below its top: bib overalls */
  const probe = spans(px, w, Math.min(b.y1, b.y0 + Math.round(gh * 0.03)));
  const bib = probe.length >= 2 && probe[probe.length - 1][0] - probe[0][1] > gw * 0.12;
  const top = bib ? TOP.bib : TOP.collar;
  const scale = Math.min((HEM - top) / gh, MAX_W / gw);
  const nw = Math.max(1, Math.round(gw * scale)), nh = Math.max(1, Math.round(gh * scale));

  const garment = await sharp(input).extract({ left: b.x0, top: b.y0, width: gw, height: gh })
    .resize({ width: nw, height: nh, kernel: 'lanczos3' }).png().toBuffer();

  /* a collar: the arms stay inside the shoulders (the garment's width
     95px down, where the arms' tips are), less a margin */
  let k = 1;
  if (!bib) {
    const g = await sharp(garment).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const row = spans(g.data, g.info.width, Math.min(g.info.height - 1, 95 - top));
    if (row.length) k = Math.max(0.35, Math.min(1, (row[row.length - 1][1] - row[0][0] - 36) / ARMS));
  }

  const left = Math.round(CX - nw / 2);
  const buffer = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: Buffer.from(hangerSvg(k)), left: 0, top: 0 },
      { input: garment, left: Math.max(0, Math.min(W - nw, left)), top },
    ])
    .webp({ quality: 88, alphaQuality: 92, effort: 5 })
    .toBuffer();
  return { buffer, added: true };
}
