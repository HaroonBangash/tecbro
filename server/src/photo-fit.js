/**
 * How a product's main photo should sit in the card's portrait frame.
 *
 * The cards are taller than they are wide (4:5, and 3:4 on a phone) and the
 * product photos are square, so a photo is filled into the frame and a strip
 * trimmed off each side. For a garment on a model that strip is plain
 * background. For a wide product -- a pair of gloves side by side, the key
 * holder -- it is the product. So each main photo is looked at once: if what
 * is on it is wider than the frame keeps, the card shows the whole photo
 * instead, on the photo's own background colour, so the frame still reads as
 * one picture.
 *
 * Analysed in the background and remembered: a product shaped before its
 * photo has been looked at simply gets the default (fill) that one time.
 *
 * `room` (Nov 2026): the narrowest strip of background round the product, as
 * a share of the photo's side (a framed card front has ~0.08; a full-height
 * studio shot ~0.02). Where a photo is shown whole, it can be enlarged by
 * 1 / (1 - 2 x room) and lose only background, never product -- so each
 * photo is made as big as it safely can be (New Arrivals on a phone).
 */
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(here, '..', 'data');
const PUBLIC_DIR = resolve(here, '..', '..', 'web', 'public');

/** The share of the photo's width the narrowest frame (3:4 of a square) keeps. */
const KEPT = 0.75;
/** How far from the background a pixel must be (summed over R, G, B) to count as product. */
const EDGE = 70;
const SIDE = 200;                     // analysed at this size; plenty for a bounding box

const known = new Map();              // image name -> { whole, bg } | null while pending

/** The file behind an image name, resolved the way the storefront's imageUrl() builds its URL. */
function fileFor(name) {
  if (!name || /^https?:/.test(name)) return null;
  const path = name.startsWith('/uploads/') ? resolve(DATA_DIR, name.slice(1))
    : name.startsWith('uploads/') ? resolve(DATA_DIR, name)
    : name.startsWith('/') ? resolve(PUBLIC_DIR, name.slice(1))
    : name.includes('/') ? resolve(PUBLIC_DIR, 'img', name)
    : resolve(PUBLIC_DIR, 'img', 'products', /\.\w{3,4}$/.test(name) ? name : `${name}.webp`);
  return existsSync(path) ? path : null;
}

async function analyse(file) {
  const { data } = await sharp(file).flatten({ background: '#ffffff' })
    .resize(SIDE, SIDE, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const at = (x, y) => { const i = (y * SIDE + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };

  // the background: the median of the border pixels, channel by channel
  const border = [];
  for (let k = 0; k < SIDE; k++) border.push(at(k, 0), at(k, SIDE - 1), at(0, k), at(SIDE - 1, k));
  const bg = [0, 1, 2].map(c => border.map(p => p[c]).sort((a, b) => a - b)[border.length >> 1]);

  /* Product is what stands out from the background of its own row, read as
     a blend from the row's left edge to its right: a studio backdrop fades
     from side to side, and against one flat colour the fade itself counted
     as product, so every photo on a model came out "wide". */
  let minX = SIDE, maxX = -1, minY = SIDE, maxY = -1;
  for (let y = 0; y < SIDE; y++) {
    const L = at(1, y), R = at(SIDE - 2, y);
    for (let x = 0; x < SIDE; x++) {
      const p = at(x, y), t = x / (SIDE - 1);
      const d = [0, 1, 2].reduce((sum, c) => sum + Math.abs(p[c] - (L[c] * (1 - t) + R[c] * t)), 0);
      if (d > EDGE) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  // the frame is centred, so what matters is the product's furthest reach from the middle
  const reach = maxX < 0 ? 0 : 2 * Math.max(SIDE / 2 - minX, maxX + 1 - SIDE / 2) / SIDE;
  const room = maxX < 0 ? 0 : Math.max(0, Math.min(minX, SIDE - 1 - maxX, minY, SIDE - 1 - maxY) / SIDE);
  return { whole: reach > KEPT - 0.01, bg: '#' + bg.map(v => v.toString(16).padStart(2, '0')).join(''),
           room: Math.round(room * 1000) / 1000 };
}

/** The fit for this photo if it is known yet; starts looking at it if not. */
export function photoFit(name) {
  if (!name) return null;
  if (known.has(name)) return known.get(name);
  known.set(name, null);
  const file = fileFor(name);
  if (file) {
    analyse(file).then(fit => known.set(name, fit)).catch(() => known.set(name, { whole: false, bg: null }));
  }
  return null;
}

/** Looks at every listed photo up front, so the first visitors get the right fit too. */
export function warmPhotoFits(names) {
  for (const n of names) photoFit(n);
}
