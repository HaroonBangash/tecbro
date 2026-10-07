'use client';

import { useId } from 'react';

/* A run has to be wider than the widest screen, or the strip shows its end
   and then nothing until the second copy scrolls in: two short items are
   ~600px against a 1900px screen. So the items are repeated inside each run
   until the run clears a 4K-wide screen. The width is an estimate from the
   text -- the display face at 40px is ~14px a character, plus ~82px of gap
   and separator per item -- kept on the low side so it over-repeats rather
   than falls short. */
const TARGET = 3840;
const PX_PER_CHAR = 13;
const PX_PER_ITEM = 82;

function repeatsFor(items) {
  const width = items.reduce((w, t) => w + String(t).length * PX_PER_CHAR + PX_PER_ITEM, 0);
  return Math.max(1, Math.ceil(TARGET / Math.max(width, 1)));
}

/**
 * The template's scrolling strip. The run is rendered twice so the loop is
 * seamless, and each run repeats the items enough times to fill any screen
 * (see above); everything after the first set is hidden from assistive
 * technology, so the strip is read out once.
 *
 * `speed` is the seconds one set of items takes to pass, so a longer run
 * scrolls for proportionally longer and the text moves at the same pace
 * however many times it is repeated.
 */
export default function Marquee({ items = [], speed = 32, dark = false, variant = '', separator = '✦' }) {
  const id = useId();
  if (!items.length) return null;

  const reps = repeatsFor(items);
  const set = Array.from({ length: reps }, () => items).flat();

  const run = (copy) => (
    <ul className="marquee__run" aria-hidden={copy ? true : undefined}>
      {set.map((text, i) => (
        <li key={`${id}-${copy}-${i}`} aria-hidden={!copy && i >= items.length ? true : undefined}>
          <span>{text}</span>
          <i aria-hidden="true">{separator}</i>
        </li>
      ))}
    </ul>
  );

  return (
    <div
      className={`marquee${dark ? ' marquee--dark' : ''}${variant ? ` marquee--${variant}` : ''}`}
      data-header-theme="dark"
      style={{ '--marquee-duration': `${speed * reps}s` }}
    >
      <div className="marquee__track">
        {run(0)}
        {run(1)}
      </div>
    </div>
  );
}
