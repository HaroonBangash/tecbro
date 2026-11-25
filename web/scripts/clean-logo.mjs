/**
 * The site's logo files, made from the shop's artwork (Nov 2026).
 *
 *   node scripts/clean-logo.mjs
 *
 * The artwork (D:\Tecbro\Logo\tecbro-logo-2026-11-23.png, the logo the
 * shop sent on 23 Nov 2026) is the logo on a white background. Cutting it
 * out naively leaves each edge pixel as the letter's colour mixed with white:
 * invisible on white, but a pale ragged rim on the orange bar or the dark
 * footer (worst on the small tagline). So each pixel is read the other way
 * round -- as how much of the letter covers it -- and redrawn in the letter's
 * pure colour at that coverage, which is a clean edge on any background.
 *
 * The artwork is cropped to the logo, padded a little and drawn at twice its
 * size first, so the footer's wide logo stays sharp on a high-density screen.
 *
 *   tecbro-logo-v2.png        with the tagline, blue and black (the footer)
 *   tecbro-logo-v2-night.png  the same in light blue and white (the dark footer)
 *
 * The bar (25 Nov 2026) has its own artwork, the logo without the tagline
 * (D:\Tecbro\Logo\tecbro-logo-bar-2026-11-25.png), so the name reads larger
 * in the bar's small space:
 *
 *   tecbro-logo-bar-v2.png        blue and black (the bar, light and orange)
 *   tecbro-logo-bar-v2-night.png  light blue and white (the dark phone menu)
 */
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const out = name => fileURLToPath(new URL(`../public/img/brand/${name}`, import.meta.url));

const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const SCALE = 2, PAD = 6;          // padding in artwork pixels, so no edge is clipped
const NIGHT_BLUE = [96, 146, 255], NIGHT_WHITE = [244, 244, 246];

/* SRC: the artwork; BLUE and BLACK: its two colours as drawn there */
async function make(SRC, BLUE, BLACK, name) {
const L_BLUE = luma(...BLUE), L_BLACK = luma(...BLACK);

/* the logo's box: everything clearly darker than the white around it */
const flat = await sharp(SRC).flatten({ background: '#ffffff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
for (let y = 0; y < flat.info.height; y++) {
  for (let x = 0; x < flat.info.width; x++) {
    const i = (y * flat.info.width + x) * 3;
    if (Math.min(flat.data[i], flat.data[i + 1], flat.data[i + 2]) < 235) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
}
const left = Math.max(0, x0 - PAD), top = Math.max(0, y0 - PAD);
const width = Math.min(flat.info.width, x1 + PAD + 1) - left;
const height = Math.min(flat.info.height, y1 + PAD + 1) - top;

const { data, info } = await sharp(SRC).flatten({ background: '#ffffff' })
  .extract({ left, top, width, height })
  .resize(width * SCALE, height * SCALE, { kernel: 'lanczos3' })
  .ensureAlpha().raw().toBuffer({ resolveWithObject: true });

function render(blueTo, blackTo) {
  const px = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const L = luma(r, g, b);
    const isBlue = b - r > 40;
    /* coverage: how far from white towards the letter's own colour */
    const cover = isBlue ? (255 - L) / (255 - L_BLUE) : (255 - L) / (255 - L_BLACK);
    let alpha = Math.max(0, Math.min(1, cover));
    if (alpha < 0.04) alpha = 0;     // paper grain and compression specks
    const c = isBlue ? blueTo : blackTo;
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = Math.round(alpha * 255);
  }
  return sharp(px, { raw: info }).png({ compressionLevel: 9 });
}

await render(BLUE, BLACK).toFile(out(`${name}.png`));
await render(NIGHT_BLUE, NIGHT_WHITE).toFile(out(`${name}-night.png`));
console.log(`written: ${name}.png, ${name}-night.png`, info.width + 'x' + info.height);
}

await make('D:/Tecbro/Logo/tecbro-logo-2026-11-23.png', [0, 57, 160], [24, 24, 24], 'tecbro-logo-v2');
await make('D:/Tecbro/Logo/tecbro-logo-bar-2026-11-25.png', [4, 67, 173], [35, 35, 35], 'tecbro-logo-bar-v2');
