'use client';

import { Children, useState } from 'react';
import Icon from './Icon';

/**
 * A strip that scrolls itself, continuously, in one direction.
 *
 * The mechanics live here rather than in each section that wants them, because
 * a self-scrolling strip is mostly edge cases and two copies of them would
 * drift apart:
 *
 * - The loop must be seamless. The children are laid out as an even number of
 *   identical groups and the track slides by exactly half of them, so the
 *   moment it resets it lands on a copy of where it started.
 * - The track must be wider than the viewport, or a gap crosses the screen
 *   once per lap. A short list is repeated until it is not short.
 * - Only the first group may be interactive. Every later group is a visual
 *   duplicate, so it is marked `inert` as well as aria-hidden -- hiding it
 *   from assistive technology alone would leave duplicate links and buttons
 *   sitting in the keyboard tab order.
 * - It must be stoppable. Motion that starts on its own and runs past five
 *   seconds needs a way to pause it (WCAG 2.2.2), and hover does nothing for
 *   a keyboard, so there is a real button as well as pause-on-hover and
 *   pause-on-focus.
 * - Under prefers-reduced-motion it stops being a marquee altogether: the
 *   duplicate groups are dropped and the strip becomes an ordinary scrollable
 *   row, because a frozen marquee just hides most of its contents.
 *
 * Pausing on hover matters more here than it looks. These strips can carry
 * product cards, and a card that slides out from under the cursor as you reach
 * for Quick View is worse than no animation at all. The strip stops the moment
 * a pointer enters it.
 *
 * Speed is stated per card, so a longer list takes longer to pass rather than
 * moving faster.
 */
export default function AutoScroll({
  children,
  label = 'items',
  direction = 'right',
  secondsPerCard = 5,
  minCards = 8,
  className = '',
}) {
  const items = Children.toArray(children);
  const [paused, setPaused] = useState(false);

  // one card cannot loop convincingly; render it plainly rather than not at all
  if (items.length < 2) {
    return items.length ? <div className={`ascroll ascroll--single ${className}`}>{items}</div> : null;
  }

  const copies = Math.max(1, Math.ceil(minCards / items.length));
  const seconds = copies * items.length * secondsPerCard;
  const dir = direction === 'left' ? 'left' : 'right';

  return (
    <div className={`ascroll ${className}`}>
      <div className={`ascroll__viewport${paused ? ' is-paused' : ''}`}>
        <div
          className="ascroll__track"
          data-dir={dir}
          style={{ '--ascroll-duration': `${seconds}s` }}
        >
          {Array.from({ length: copies * 2 }, (_, g) => (
            <div
              key={g}
              className="ascroll__group"
              /* everything after the first group is a visual repeat: out of the
                 accessibility tree and out of the tab order */
              inert={g === 0 ? undefined : true}
              aria-hidden={g === 0 ? undefined : 'true'}
            >
              {items.map((node, i) => (
                <div className="ascroll__item" key={i}>{node}</div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="ascroll__controls">
        <button
          type="button"
          className="ascroll__toggle"
          onClick={() => setPaused(p => !p)}
          aria-pressed={paused}
        >
          <Icon name={paused ? 'play' : 'pause'} size={13} filled />
          {paused ? `Play ${label}` : `Pause ${label}`}
        </button>
      </div>
    </div>
  );
}
