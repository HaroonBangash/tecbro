'use client';

import { useId } from 'react';

/**
 * The template's scrolling strip. The list is rendered twice so the loop is
 * seamless; the duplicate is hidden from assistive technology.
 */
export default function Marquee({ items = [], speed = 32, dark = false, variant = '', separator = '✦' }) {
  const id = useId();
  if (!items.length) return null;

  const run = (hidden) => (
    <ul className="marquee__run" aria-hidden={hidden || undefined}>
      {items.map((text, i) => (
        <li key={`${id}-${hidden ? 'b' : 'a'}-${i}`}>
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
      style={{ '--marquee-duration': `${speed}s` }}
    >
      <div className="marquee__track">
        {run(false)}
        {run(true)}
      </div>
    </div>
  );
}
