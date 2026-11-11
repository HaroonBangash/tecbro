import Image from 'next/image';
import { getT } from '../lib/i18n/server';

/**
 * The orange strip on the homepage, carrying the companies Tecbro works with
 * instead of two claims -- the logos say "established" better than a line of
 * capitals could.
 *
 * Every logo in white, straight on the orange with no box behind it -- one colour
 * for all of them, so they read as a set rather than seven brands competing.
 * The -white.png files are the logos with their backgrounds made transparent
 * and every mark white. Every tile is the same width and height, and each
 * logo fills its tile as far as its shape allows.
 *
 * It scrolls exactly as the text strip did (.marquee): two runs for a
 * seamless loop, each run repeated to fill a 4K screen, everything after the
 * first set hidden from screen readers, paused under a mouse, still with
 * reduced motion.
 */
const PARTNERS = [
  { name: 'ArcticStore by Titan Containers', file: 'arcticstore', w: 200, h: 74 },
  { name: 'Coldtainer', file: 'coldtainer', w: 294, h: 30 },
  { name: 'WillScot', file: 'willscot', w: 295, h: 102 },
  { name: 'Portabull, a WillScot company', file: 'portabull', w: 229, h: 73 },
  { name: 'NewCold', file: 'newcold', w: 232, h: 40 },
  { name: 'McLane', file: 'mclane', w: 796, h: 299 },
  { name: 'Coldpoint Logistics', file: 'coldpoint', w: 388, h: 108 },
];

/* a set is about 1300px wide on a computer; repeat it past a 4K screen */
const REPEATS = 3;
const SECONDS_PER_SET = 30;

export default async function PartnerStrip() {
  const t = await getT();
  const set = Array.from({ length: REPEATS }, () => PARTNERS).flat();

  const run = copy => (
    <ul className="marquee__run partners__run" aria-hidden={copy ? true : undefined}>
      {set.map((p, i) => (
        <li key={`${copy}-${i}`} aria-hidden={!copy && i >= PARTNERS.length ? true : undefined}>
          <span className="partners__tile">
            <Image src={`/img/partners/${p.file}-white.png`} alt={p.name} width={p.w} height={p.h} />
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <section className="marquee partners" aria-label={t('Companies we work with')} data-header-theme="dark"
             style={{ '--marquee-duration': `${SECONDS_PER_SET * REPEATS}s` }}>
      <div className="marquee__track">
        {run(0)}
        {run(1)}
      </div>
    </section>
  );
}
