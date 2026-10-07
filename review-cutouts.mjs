/**
 * Cutouts of our own product shots, for the reviews section.
 *
 * The reviews float a product over the top edge of each card. That only works
 * with real transparency: a photo with its white square still behind it, pushed
 * past the card's edge, shows the square against the section's off-white. Our
 * catalogue shots sit on pure white (every border pixel is exactly 255), so the
 * background can be lifted cleanly. Nothing is generated or substituted -- this
 * is the same photograph with its background taken away.
 *
 * Two things a plain lightness threshold gets wrong, and this does not:
 *
 *   - It punches holes in white details INSIDE the garment. The jacket's neck
 *     label is white lettering on navy, and a threshold would cut it out. Here
 *     the background is only what is connected to the edge of the frame.
 *
 *   - Then again, not all background touches the edge. The bib overalls'
 *     straps enclose a pocket of white between the crossbar and the bib, which
 *     a fill from the edge never reaches. So enclosed white regions are removed
 *     too -- but only LARGE ones. The strap pocket is tens of thousands of
 *     pixels; a letter on a label is a few dozen.
 *
 * The edge is soft rather than cut: pixels next to the removed background ramp
 * their alpha by how close to white they are, and their colour is un-mixed from
 * the white they were blended with, so a dark garment does not keep a pale halo.
 *
 * Usage:  node review-cutouts.mjs            (MSYS_NO_PATHCONV=1 in Git Bash)
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const ROOT = 'D:/zain-v9';
const sharp = createRequire(`${ROOT}/web/package.json`)('sharp');
const db = new DatabaseSync(`${ROOT}/server/data/tecbro.db`);
const OUT = `${ROOT}/web/public/img/reviews`;
mkdirSync(OUT, { recursive: true });

const KEEP = 248;          // at or above, on every channel: white background
const DROP = 222;          // at or below: fully the garment
const LARGE = 0.004;       // an enclosed white region bigger than this share of
                           // the frame is background, not a detail
const BAND = 3;            // px either side of the cut that get a soft edge

const reviews = JSON.parse(db.prepare("SELECT value FROM content WHERE key='home.reviews'").get().value);
const slugs = [...new Set(reviews.items.map(r => r.productSlug).filter(Boolean))];

const made = {};
for (const slug of slugs) {
  const src = `${ROOT}/web/public/img/products/${slug}-1.webp`;
  if (!existsSync(src)) { console.log(`skip ${slug}: no ${src}`); continue; }

  const { data, info } = await sharp(src).flatten({ background: '#ffffff' }).ensureAlpha()
    .raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, C = info.channels, N = W * H;
  const light = i => Math.min(data[i * C], data[i * C + 1], data[i * C + 2]);

  /* 1. white, connected to the frame's edge */
  const bg = new Uint8Array(N);
  const white = new Uint8Array(N);
  for (let i = 0; i < N; i++) white[i] = light(i) >= KEEP ? 1 : 0;

  const fill = (seeds, mark) => {
    const stack = seeds.slice();
    let n = 0;
    const cells = [];
    while (stack.length) {
      const i = stack.pop();
      if (mark[i] || !white[i]) continue;
      mark[i] = 1; n++; cells.push(i);
      const x = i % W, y = (i - x) / W;
      if (x > 0) stack.push(i - 1);
      if (x < W - 1) stack.push(i + 1);
      if (y > 0) stack.push(i - W);
      if (y < H - 1) stack.push(i + W);
    }
    return { n, cells };
  };

  const edge = [];
  for (let x = 0; x < W; x++) { edge.push(x, (H - 1) * W + x); }
  for (let y = 0; y < H; y++) { edge.push(y * W, y * W + W - 1); }
  fill(edge, bg);

  /* 2. enclosed white: background only if large */
  const seen = new Uint8Array(N);
  let pockets = 0;
  for (let i = 0; i < N; i++) {
    if (!white[i] || bg[i] || seen[i]) continue;
    const { n, cells } = fill([i], seen);
    if (n > N * LARGE) { for (const c of cells) bg[c] = 1; pockets++; }
  }

  /* 3. distance from the cut, for the soft edge -- a few passes of dilation */
  const near = new Uint8Array(N);
  let frontier = [];
  for (let i = 0; i < N; i++) if (bg[i]) frontier.push(i);
  for (let pass = 0; pass < BAND; pass++) {
    const next = [];
    for (const i of frontier) {
      const x = i % W, y = (i - x) / W;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j < 0 || bg[j] || near[j]) continue;
        near[j] = 1; next.push(j);
      }
    }
    frontier = next;
  }

  /* 4. alpha, and un-mixing the white out of the edge pixels */
  for (let i = 0; i < N; i++) {
    const o = i * C;
    if (bg[i]) { data[o + 3] = 0; continue; }
    if (!near[i]) { data[o + 3] = 255; continue; }
    const l = light(i);
    let a = l <= DROP ? 1 : l >= KEEP ? 0 : (KEEP - l) / (KEEP - DROP);
    a = Math.max(0, Math.min(1, a));
    data[o + 3] = Math.round(a * 255);
    if (a > 0 && a < 1) {
      for (let k = 0; k < 3; k++) {
        // p = a*c + (1-a)*255  ->  c = (p - (1-a)*255) / a
        data[o + k] = Math.max(0, Math.min(255, Math.round((data[o + k] - (1 - a) * 255) / a)));
      }
    }
  }

  const png = await sharp(data, { raw: { width: W, height: H, channels: C } }).png().toBuffer();
  const trimmed = await sharp(png).trim({ threshold: 1 }).toBuffer();
  const meta = await sharp(trimmed).metadata();
  // 900 on the long side is plenty for a card image at 2x
  const long = Math.max(meta.width, meta.height);
  const scale = Math.min(1, 900 / long);
  const out = await sharp(trimmed)
    .resize(Math.round(meta.width * scale), Math.round(meta.height * scale))
    .webp({ quality: 88, alphaQuality: 100 })
    .toBuffer();

  const file = `${slug}-${createHash('sha1').update(out).digest('hex').slice(0, 8)}.webp`;
  writeFileSync(`${OUT}/${file}`, out);
  // the size goes with it: the card draws a product larger the slimmer it is
  made[slug] = { image: `reviews/${file}`, w: Math.round(meta.width * scale), h: Math.round(meta.height * scale) };
  console.log(`${slug.padEnd(30)} ${W}x${H} -> trimmed ${meta.width}x${meta.height}, ${pockets} enclosed pocket(s) cleared, ${(out.length / 1024).toFixed(0)} KB`);
}

/* the cutout goes on the review, not the product: it is how the REVIEWS show
   the product, and nothing else in the catalogue changes */
for (const item of reviews.items) {
  const m = item.productSlug && made[item.productSlug];
  if (m) Object.assign(item, { image: m.image, imageW: m.w, imageH: m.h });
}
db.prepare("UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = 'home.reviews'")
  .run(JSON.stringify(reviews));
console.log('\nhome.reviews updated with', Object.keys(made).length, 'cutouts');
