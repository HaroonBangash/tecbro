'use client';

/**
 * The motion system.
 *
 * One place for timing and easing so the whole site moves like one object.
 * These are not arbitrary: the durations sit in the 200-700ms band where an
 * interface still feels responsive, and the easing matches the `--ease` token
 * the existing CSS already uses, so JS-driven and CSS-driven motion agree.
 *
 * The rule the site follows:
 *
 *   FEEDBACK  (120-220ms)  something you just did - button press, icon swap
 *   INTERFACE (260-420ms)  something appearing - dropdown, drawer, modal
 *   CONTENT   (500-700ms)  something arriving - section reveals, image loads
 *
 * Anything slower than 700ms reads as sluggish rather than premium, and
 * anything faster than 120ms is not perceived as motion at all.
 */

export const DUR = {
  feedback: 0.18,
  interface: 0.34,
  content: 0.6,
  slow: 0.9,          // hero-scale reveals only
};

/** cubic-bezier(.22,.61,.36,1) -- the same curve as the CSS `--ease` token. */
export const EASE = [0.22, 0.61, 0.36, 1];

/** A firmer curve for things that should feel mechanical rather than soft. */
export const EASE_OUT = [0.16, 1, 0.3, 1];

/** Stagger steps, in seconds. Beyond ~90ms a grid starts to feel slow. */
export const STAGGER = { tight: 0.04, normal: 0.06, loose: 0.09 };

/* ------------------------------------------------------------- variants */

export const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: DUR.content, ease: EASE } },
};

export const fadeIn = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: DUR.content, ease: EASE } },
};

export const scaleIn = {
  hidden: { opacity: 0, scale: 0.96 },
  show: { opacity: 1, scale: 1, transition: { duration: DUR.interface, ease: EASE } },
};

/** Parent that releases its children one after another. */
export const stagger = (step = STAGGER.normal, delayChildren = 0) => ({
  hidden: {},
  show: { transition: { staggerChildren: step, delayChildren } },
});

/* ---------------------------------------------------------------- helpers */

/**
 * Whether this visitor has asked for less motion.
 *
 * Every animated component checks this and falls back to showing content
 * immediately. It is a media query rather than a one-off read, because the
 * setting can change while the page is open.
 */
export function prefersReducedMotion() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Viewport options for scroll-triggered reveals, shared so they stay consistent. */
export const IN_VIEW = { once: true, margin: '0px 0px -12% 0px', amount: 0.15 };
