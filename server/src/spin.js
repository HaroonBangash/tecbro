/**
 * A product's 360° view: a turn of the garment as a run of still frames.
 *
 * Found, not stored. A product has a 360° view when there is a folder named
 * after its slug under web/public/img/360/ holding two or more frames:
 *
 *   web/public/img/360/<slug>/frame-00.webp ... frame-23.webp
 *
 * The frames play in file-name order (frame-2 before frame-10). An optional
 * spin.json in the same folder can say more:
 *
 *   {
 *     "color": "Lime",                 // the colour the frames show
 *     "order": [0, 1, 2, "frame-05.webp", ...]   // a different order, or a subset:
 *   }                                  // indexes into the sorted files, or file names
 *
 * Anything else in the folder is ignored. Read once and remembered, and read
 * again when the folder or spin.json changes, so adding or replacing frames
 * needs no restart. server/scripts/add-360.mjs makes such a folder from a set of
 * numbered PNGs.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SPIN_DIR = resolve(here, '..', '..', 'web', 'public', 'img', '360');
const FRAME = /\.(webp|avif|png|jpe?g)$/i;
const byNumber = new Intl.Collator('en', { numeric: true }).compare;

const known = new Map();             // slug -> { stamp, spin }

const mtime = path => { try { return statSync(path).mtimeMs; } catch { return 0; } };

export function spinFor(slug) {
  if (!slug || !/^[a-z0-9-]+$/i.test(slug)) return null;
  const dir = resolve(SPIN_DIR, slug);
  const stamp = `${mtime(dir)}:${mtime(resolve(dir, 'spin.json'))}`;
  const hit = known.get(slug);
  if (hit && hit.stamp === stamp) return hit.spin;

  let spin = null;
  if (!stamp.startsWith('0:')) {
    try {
      const files = readdirSync(dir).filter(f => FRAME.test(f)).sort(byNumber);
      let cfg = {};
      try { cfg = JSON.parse(readFileSync(resolve(dir, 'spin.json'), 'utf8')) || {}; } catch { /* none, or unreadable: defaults */ }
      const frames = Array.isArray(cfg.order)
        ? cfg.order.map(n => (typeof n === 'number' ? files[n] : n)).filter(f => files.includes(f))
        : files;
      if (frames.length >= 2) {
        spin = {
          /* each frame's address carries a fingerprint of its contents: browsers
             keep frames for a week, and a replaced set reuses the file names, so
             without it a returning visitor could see old frames mixed with new */
          frames: frames.map(f => `/img/360/${slug}/${encodeURIComponent(f)}?v=${
            createHash('sha1').update(readFileSync(resolve(dir, f))).digest('hex').slice(0, 10)}`),
          color: typeof cfg.color === 'string' ? cfg.color : null,
        };
      }
    } catch { spin = null; }
  }
  known.set(slug, { stamp, spin });
  return spin;
}
