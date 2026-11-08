import Image from 'next/image';

/**
 * The orange strip on the homepage, carrying the companies Tecbro works with
 * instead of two claims -- the logos say "established" better than a line of
 * capitals could.
 *
 * Each logo sits on a tile of its own background: white for most, NewCold's
 * navy for NewCold, whose mark is white on navy. They are sized by area, not
 * by one height -- the same height made the long, thin Coldtainer wordmark
 * look a third the size of the squarer McLane -- so every logo carries about
 * the same weight: its height is base / sqrt(width / height).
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
  { name: 'NewCold', file: 'newcold', w: 232, h: 40, tile: '#001848' },
  { name: 'McLane', file: 'mclane', w: 796, h: 299 },
  { name: 'Coldpoint Logistics', file: 'coldpoint', w: 388, h: 108 },
];

/* a set is about 1300px wide on a computer; repeat it past a 4K screen */
const REPEATS = 3;
const SECONDS_PER_SET = 30;

export default function PartnerStrip() {
  const set = Array.from({ length: REPEATS }, () => PARTNERS).flat();

  const run = copy => (
    <ul className="marquee__run partners__run" aria-hidden={copy ? true : undefined}>
      {set.map((p, i) => (
        <li key={`${copy}-${i}`} aria-hidden={!copy && i >= PARTNERS.length ? true : undefined}>
          <span className="partners__tile" style={p.tile ? { background: p.tile } : undefined}>
            <Image src={`/img/partners/${p.file}.png`} alt={p.name} width={p.w} height={p.h}
                   style={{ '--lh': Math.sqrt(p.h / p.w).toFixed(3) }} />
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <section className="marquee partners" aria-label="Companies we work with" data-header-theme="dark"
             style={{ '--marquee-duration': `${SECONDS_PER_SET * REPEATS}s` }}>
      <div className="marquee__track">
        {run(0)}
        {run(1)}
      </div>
    </section>
  );
}
