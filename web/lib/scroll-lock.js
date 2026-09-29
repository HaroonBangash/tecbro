'use client';

/**
 * Locking the page behind modals and drawers.
 *
 * `document.body.style.overflow = 'hidden'` is not enough once smooth
 * scrolling is running: Lenis drives its own scroll position and will happily
 * keep going behind an open dialog. Anything that covers the page has to stop
 * Lenis as well, so both live behind one pair of calls.
 *
 * Locks are counted rather than boolean. A quick view can open a size guide,
 * and the inner one closing must not unlock the page underneath it.
 */

let depth = 0;
let restoreOverflow = '';
let restorePadding = '';

/** Set by SmoothScroll so the lock can reach the instance without a context. */
export function registerLenis(instance) {
  globalThis.__tecbroLenis = instance || null;
}

export function lockScroll() {
  if (typeof document === 'undefined') return;
  depth++;
  if (depth > 1) return;

  // Replace the scrollbar's width with padding, or the page shifts sideways
  // the moment it is hidden -- a small jump that reads as cheap.
  const gap = window.innerWidth - document.documentElement.clientWidth;
  restoreOverflow = document.body.style.overflow;
  restorePadding = document.body.style.paddingRight;
  document.body.style.overflow = 'hidden';
  if (gap > 0) document.body.style.paddingRight = `${gap}px`;

  globalThis.__tecbroLenis?.stop();
}

export function unlockScroll() {
  if (typeof document === 'undefined') return;
  depth = Math.max(0, depth - 1);
  if (depth > 0) return;

  document.body.style.overflow = restoreOverflow;
  document.body.style.paddingRight = restorePadding;

  globalThis.__tecbroLenis?.start();
}
