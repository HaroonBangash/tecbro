/**
 * Cuts the white studio background off the journal card artwork.
 *
 * The cards sit on an orange panel. The source frames are garments on white,
 * so without this each one is a white square inside the panel. The obvious
 * trick -- mix-blend-mode: multiply -- drops the white correctly but multiplies
 * the garment too, and navy multiplied by orange is olive. The product came out
 * the wrong colour, which is worse than the crop it replaced.
 *
 * So the white comes off here instead, into real transparency, and the garment
 * keeps its own colour on whatever it is placed over.
 *
 * The cut is soft rather than a hard threshold: a pixel's alpha ramps across a
 * band near white, so anti-aliased edges and the shadow under the garment fade
 * out instead of leaving a jagged halo.
 *
 * Writes to img/journal/ with content-hashed names. img/products/ is untouched
 * -- the product pages use those.
 *
 * Usage:  node journal-images.mjs        (MSYS_NO_PATHCONV=1 in Git Bash)
 */
import { existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const ROOT = 'D:/zain-v9';
const sharp = createRequire(`${ROOT}/web/package.json`)('sharp');
const db = new DatabaseSync(`${ROOT}/server/data/tecbro.db`);

const SRC = `${ROOT}/web/public/img/products`;
const OUT = `${ROOT}/web/public/img/journal`;

/* Everything brighter than KEEP is fully transparent; everything below DROP is
   fully opaque; in between the alpha ramps. A wide band is what keeps the
   garment's soft edge from turning into a cut-out sticker. */
const KEEP = 247;
const DROP = 228;

const CANVAS = 1000;

if (existsSync(OUT)) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const rows = db.prepare('SELECT id, slug, title, image FROM articles ORDER BY position, id').all();
const manifest = {};

for (const row of rows) {
  const name = row.image.includes('/') ? row.image : `products/${row.image}`;
  const src = join(`${ROOT}/web/public/img`, name.endsWith('.webp') ? name : `${name}.webp`);
  if (!existsSync(src)) { console.log(`skip ${row.slug}: no ${src}`); continue; }

  const { data, info } = await sharp(src)
    .flatten({ background: '#ffffff' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const px = info.width * info.height;
  for (let i = 0; i < px; i++) {
    const o = i * info.channels;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    const light = Math.min(r, g, b);          // the darkest channel: a coloured
                                              // pixel is never white, however bright
    let alpha = 255;
    if (light >= KEEP) alpha = 0;
    else if (light > DROP) alpha = Math.round(255 * (KEEP - light) / (KEEP - DROP));
    data[o + 3] = alpha;
  }

  const cut = await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .png()
    .toBuffer();

  /* trim to what is left, then centre it on a square canvas at a common size,
     so three different garments read as one row rather than three scales */
  const trimmed = await sharp(cut).trim({ threshold: 1 }).toBuffer();
  const t = await sharp(trimmed).metadata();
  const target = Math.round(CANVAS * 0.84);
  const scale = target / Math.max(t.width, t.height);
  const w = Math.max(1, Math.round(t.width * scale));
  const h = Math.max(1, Math.round(t.height * scale));

  const buf = await sharp({
    create: { width: CANVAS, height: CANVAS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{
      input: await sharp(trimmed).resize(w, h).toBuffer(),
      left: Math.round((CANVAS - w) / 2),
      top: Math.round((CANVAS - h) / 2),
    }])
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer();

  const file = `${row.slug}-${createHash('sha1').update(buf).digest('hex').slice(0, 8)}.webp`;
  writeFileSync(join(OUT, file), buf);
  manifest[row.id] = `journal/${file}`;

  console.log(`${row.slug.padEnd(42)} ${t.width}x${t.height} -> ${w}x${h} on ${CANVAS}  (${(buf.length / 1024).toFixed(0)} KB)`);
}

for (const [id, path] of Object.entries(manifest)) {
  db.prepare('UPDATE articles SET image = ? WHERE id = ?').run(path, Number(id));
}
console.log(`\n${Object.keys(manifest).length} articles repointed at img/journal/`);
console.log('img/products/ untouched -- the product pages still use it');
