/**
 * Removing a plain background from a garment photo.
 *
 * Rail photos are shot on a plain (usually white) backdrop and have to sit on
 * the page with nothing around them, so on upload:
 *
 *   1. The photo is scaled to at most 1200px high.
 *   2. The background colour is read off the border. If the border is not
 *      one plain colour, the photo is left as it is -- removal is only safe
 *      on a plain backdrop.
 *   3. A flood fill from every border pixel, through pixels close to that
 *      colour, finds the background. Only what is connected to the border is
 *      removed, so a white logo on the garment stays. Large enclosed patches
 *      of exactly the backdrop colour (between a bib's straps and the
 *      hanger) are cleared too.
 *   4. Within that region each pixel's transparency follows how far it is
 *      from the background colour, so the edge fades instead of stepping; a
 *      one-pixel blur of the alpha softens it further.
 *   5. Part-transparent edge pixels are "un-mixed": the background's share
 *      is taken back out of their colour, so dark garments don't keep a pale
 *      fringe from the white they were photographed on.
 *   6. Saved as a transparent WebP.
 */
import sharp from 'sharp';

const MAX_H = 1200;
const FILL = 30;       // colour distance (per-channel average) the flood fill crosses
const CLEAR = 6;       // at or below this distance a pixel is fully transparent
const PLAIN = 0.9;     // share of border pixels that must match for a "plain" backdrop

export async function cutout(input) {
  const img = sharp(input, { failOn: 'error' }).rotate();   // honour camera orientation
  const meta = await img.metadata();
  const scaled = meta.height > MAX_H ? img.resize({ height: MAX_H }) : img;
  const { data, info } = await scaled.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const px = new Uint8ClampedArray(data.buffer, data.byteOffset, data.length);

  // ---- the backdrop colour: the median of the border, and how plain it is
  const border = [];
  const at = (x, y) => (y * w + x) * 4;
  for (let x = 0; x < w; x++) { border.push(at(x, 0), at(x, h - 1)); }
  for (let y = 1; y < h - 1; y++) { border.push(at(0, y), at(w - 1, y)); }
  const med = c => { const v = border.map(i => px[i + c]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const bg = [med(0), med(1), med(2)];
  const dist = i => (Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2])) / 3;
  const plainShare = border.filter(i => px[i + 3] > 200 && dist(i) <= FILL / 2).length / border.length;

  const save = buf => sharp(buf, { raw: { width: w, height: h, channels: 4 } })
    .webp({ quality: 88, alphaQuality: 92, effort: 5 }).toBuffer();

  if (plainShare < PLAIN) {
    // not a plain backdrop: keep the picture, just scaled and in WebP
    return { buffer: await save(Buffer.from(px.buffer, px.byteOffset, px.length)), removed: false, background: null, width: w, height: h };
  }

  // ---- flood fill from the border through background-like pixels
  const bgMask = new Uint8Array(w * h);
  const stack = [];
  for (const i of border) { const p = i >> 2; if (!bgMask[p] && dist(i) <= FILL) { bgMask[p] = 1; stack.push(p); } }
  while (stack.length) {
    const p = stack.pop();
    const x = p % w, y = (p - x) / w;
    const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
    for (const q of nb) {
      if (q < 0 || bgMask[q]) continue;
      if (dist(q * 4) <= FILL) { bgMask[q] = 1; stack.push(q); }
    }
  }

  // ---- enclosed backdrop: a gap the fill cannot reach (between a bib's
  // straps and the hanger, say). Only large patches almost exactly the
  // backdrop colour count; a white logo is small, or not that exact white.
  const NEAR = 8, HOLE = Math.round(w * h * 0.0012);
  const seen = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (bgMask[s] || seen[s] || dist(s * 4) > NEAR) continue;
    const comp = [s]; seen[s] = 1;
    for (let k = 0; k < comp.length; k++) {
      const p = comp[k], x = p % w, y = (p - x) / w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q < 0 || seen[q] || bgMask[q] || dist(q * 4) > NEAR) continue;
        seen[q] = 1; comp.push(q);
      }
    }
    if (comp.length < HOLE) continue;
    // a hole: fill it like the outside, out to its soft edge
    for (const p of comp) { bgMask[p] = 1; stack.push(p); }
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p - x) / w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q < 0 || bgMask[q] || dist(q * 4) > FILL) continue;
        bgMask[q] = 1; stack.push(q);
      }
    }
  }

  // ---- alpha: 0 for the backdrop, rising with distance from it, 1 for the garment
  const alpha = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    if (!bgMask[p]) { alpha[p] = 1; continue; }
    const d = dist(p * 4);
    const t = Math.min(1, Math.max(0, (d - CLEAR) / (FILL - CLEAR)));
    alpha[p] = t * t * (3 - 2 * t);   // smoothstep
  }
  // a one-pixel feather along the boundary only
  const soft = Float32Array.from(alpha);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    const a = alpha[p];
    if (a === 0 || (a === 1 && !bgMask[p - 1] && !bgMask[p + 1] && !bgMask[p - w] && !bgMask[p + w])) continue;
    let s = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += alpha[p + dy * w + dx];
    soft[p] = Math.min(a, s / 9 * 1.15);
  }

  // ---- un-mix edge colours from the backdrop, write alpha
  for (let p = 0; p < w * h; p++) {
    const i = p * 4, a = soft[p];
    if (a >= 0.999) { px[i + 3] = 255; continue; }
    if (a <= 0.002) { px[i] = px[i + 1] = px[i + 2] = px[i + 3] = 0; continue; }
    for (let c = 0; c < 3; c++) px[i + c] = (px[i + c] - (1 - a) * bg[c]) / a;   // clamped by the array type
    px[i + 3] = Math.round(a * 255);
  }

  return { buffer: await save(Buffer.from(px.buffer, px.byteOffset, px.length)), removed: true, background: bg, width: w, height: h };
}
