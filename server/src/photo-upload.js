/**
 * A photo uploaded in the admin, made fit for the site without losing what
 * the camera caught.
 *
 * Camera files arrive at 12-17MB: 6000px and more on the long side, far more
 * than any screen shows. On upload, a photo that is oversized is:
 *
 *   - turned the right way up (the camera's orientation flag, applied),
 *   - scaled so its long side is at most 3000px -- enough for the product
 *     zoom at full detail on a high-density laptop screen (ZoomImage.jsx
 *     magnifies up to 2.6x),
 *   - saved as WebP at quality 90 with sharp-edged colour (smartSubsample),
 *     which is visually the same as the original: no blocks, no banding, no
 *     colour bleeding at the garment's edges. Transparency is kept in full.
 *   - converted to sRGB, the colour space browsers show, from the photo's own
 *     profile, and stripped of camera data (including any GPS location).
 *
 * A photo that is already web-sized (3000px or less, 2MB or less, upright) is
 * kept exactly as uploaded: compressing an already compressed file again
 * only loses quality.
 *
 * Typical result: 15MB -> 1-2MB stored. Visitors never get even that: the
 * site resizes each photo for the screen it is shown on.
 */
import sharp from 'sharp';
import { renameSync, statSync, unlinkSync } from 'node:fs';
import { basename, join, parse } from 'node:path';

export const MAX_SIDE = 3000;
const KEEP_UNDER = 2 * 1024 * 1024;

/** optimise the file at `path` in place; returns the stored file's name */
export async function optimiseUpload(path) {
  const meta = await sharp(path).metadata();
  const longest = Math.max(meta.width || 0, meta.height || 0);
  const turned = (meta.orientation || 1) > 1;
  if (longest <= MAX_SIDE && statSync(path).size <= KEEP_UNDER && !turned) return basename(path);

  const { dir, name } = parse(path);
  const out = join(dir, `${name}.webp`);
  const tmp = join(dir, `${name}.tmp-${process.pid}.webp`);
  await sharp(path, { failOn: 'error' })
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 90, alphaQuality: 100, smartSubsample: true, effort: 5 })
    .toFile(tmp);
  unlinkSync(path);
  renameSync(tmp, out);
  return basename(out);
}
