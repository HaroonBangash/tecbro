'use client';

/**
 * Sends each click on the shop to our own heatmap (server/src/clickmap.js),
 * which the admin's Analytics page draws over the live page.
 *
 * What goes: the page's path, the screen width, the element clicked -- the
 * link or button it is in, as a CSS path (cssPath, also used by the admin to
 * find it again) -- where inside it, and the button's or link's words.
 * No cookie, no visitor ID, nothing typed. Nothing is labelled inside the
 * parts Clarity masks (data-clarity-mask: checkout, account, order page, shop
 * assistant), and no email address or long number ever goes in a label.
 *
 * Clicks are kept until there are 20, or the page is left or hidden, then go
 * in one beacon. Off inside a frame -- the admin's own heatmap preview -- and
 * for automated browsers.
 */
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

export const CLICKABLE = 'a,button,[role="button"],[role="tab"],[role="link"],[role="menuitem"],[role="option"],input,select,textarea,label,summary';

/** A CSS path to the element: from the nearest plain id, else from body. */
export function cssPath(el) {
  const parts = [];
  for (let e = el; e && e.nodeType === 1 && e.tagName !== 'BODY' && e.tagName !== 'HTML' && parts.length < 32; e = e.parentElement) {
    if (e.id && /^[A-Za-z][\w-]*$/.test(e.id)) { parts.unshift(`#${e.id}`); return parts.join('>'); }
    let i = 1;
    for (let s = e.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === e.tagName) i++;
    parts.unshift(`${e.tagName.toLowerCase()}:nth-of-type(${i})`);
  }
  return ['body', ...parts].join('>');
}

function labelOf(el) {
  if (el.closest('[data-clarity-mask]')) return '';
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
    if (['button', 'submit', 'reset'].includes(el.type)) return el.value || el.getAttribute('aria-label') || 'Button';
    const name = el.getAttribute('aria-label') || el.labels?.[0]?.innerText || el.placeholder || el.name || '';
    const kind = el.type === 'checkbox' ? 'Tick box' : el.type === 'radio' ? 'Choice' : tag === 'SELECT' ? 'Drop-down' : 'Text box';
    return name ? `${kind}: ${name}` : kind;
  }
  if (el.matches(CLICKABLE)) {
    return el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || el.querySelector('img[alt]')?.alt || '';
  }
  if (tag === 'IMG') return el.alt ? `Picture: ${el.alt}` : 'Picture';
  return '';
}
const tidy = s => String(s || '').replace(/\S+@\S+/g, '').replace(/\d{5,}/g, '').replace(/\s+/g, ' ').trim().slice(0, 70);

export default function ClickMap() {
  const pathname = usePathname();

  useEffect(() => {
    if (window.self !== window.top || (navigator.webdriver && !window.__clickmapTest)) return;
    let queue = [];
    const path = window.location.pathname;
    const flush = () => {
      if (!queue.length) return;
      const body = JSON.stringify({ path, vw: window.innerWidth, clicks: queue });
      queue = [];
      if (!(navigator.sendBeacon && navigator.sendBeacon('/api/clicks', body))) {
        fetch('/api/clicks', { method: 'POST', body, keepalive: true }).catch(() => {});
      }
    };
    const onClick = e => {
      if (!e.isTrusted || !(e.target instanceof Element)) return;
      const el = e.target.closest(CLICKABLE) || e.target;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      queue.push({
        s: cssPath(el),
        ox: Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 1000) / 1000,
        oy: Math.round(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * 1000) / 1000,
        l: tidy(labelOf(el)),
      });
      if (queue.length >= 20) flush();
    };
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('click', onClick, true);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {   // leaving this page for another: send what this one had
      flush();
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
    };
  }, [pathname]);

  return null;
}
