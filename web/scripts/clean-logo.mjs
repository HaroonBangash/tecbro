/**
 * Clean versions of the logo for dark and coloured backgrounds (Nov 2026).
 *
 *   node scripts/clean-logo.mjs
 *
 * public/img/brand/tecbro-logo-phone.png was cut from a white background:
 * its edge pixels are the letter's colour mixed with white, so on white they
 * vanish but on the orange bar or the dark footer they show as a pale, ragged
 * rim (worst on the small tagline). Here each pixel is read the other way
 * round -- as how much of the letter covers it -- and redrawn in the letter's
 * pure colour at that coverage, which is a clean edge on any background:
 *
 *   tecbro-logo-ink.png    blue and black (the dark theme's orange bar)
 *   tecbro-logo-night.png  light blue and white (dark backgrounds: the footer, the menu)
 */
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../public/img/brand/tecbro-logo-phone.png', import.meta.url));
const out = name => fileURLToPath(new URL(`../public/img/brand/${name}`, import.meta.url));

const BLUE = [8, 64, 170];        // the logo's blue, as drawn
const BLACK = [24, 24, 24];
const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const L_BLUE = luma(...BLUE), L_BLACK = luma(...BLACK);

const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

function render(blueTo, blackTo) {
  const px = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    if (!a) continue;
    const L = luma(r, g, b);
    const isBlue = b - r > 40;
    /* coverage: how far from white towards the letter's own colour */
    const cover = isBlue ? (255 - L) / (255 - L_BLUE) : (255 - L) / (255 - L_BLACK);
    const alpha = Math.round(Math.max(0, Math.min(1, cover)) * a);
    const c = isBlue ? blueTo : blackTo;
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = alpha;
  }
  return sharp(px, { raw: info }).png({ compressionLevel: 9 });
}

await render(BLUE, BLACK).toFile(out('tecbro-logo-ink.png'));
await render([96, 146, 255], [244, 244, 246]).toFile(out('tecbro-logo-night.png'));
console.log('written: tecbro-logo-ink.png, tecbro-logo-night.png', info.width + 'x' + info.height);
