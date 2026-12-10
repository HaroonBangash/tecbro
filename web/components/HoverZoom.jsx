'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Hover zoom for the product photo on a computer (Dec 2026, after Amazon).
 *
 * A lens follows the mouse over the photo and a large pane beside it, over
 * the details column, shows that part of the photo magnified. Only for a
 * mouse on a desktop-width window: touch has the swiper, and a click still
 * opens the photo full screen (GalleryLightbox) -- lens and pane let clicks
 * through.
 *
 * Smooth: the pointer only sets a target; one animation frame loop eases the
 * lens and the magnified photo towards it (a third of the way a frame, so it
 * glides without trailing), moved by transforms only. Precise: the lens is
 * centred on the pointer and kept inside the photo itself -- not the white of
 * its card -- and the pane shows exactly what the lens covers.
 *
 * Sharp: a 2048px copy (the same optimiser and quality as the gallery) loads
 * on first hover; until it arrives the page's own copy stands in, so the pane
 * is never empty.
 */
const ZOOM = 2.4;          // how much bigger the pane shows it
const EASE = 0.32;         // share of the remaining distance covered each frame
const GAP = 24;            // between the photo card and the pane

const zoomSrc = src => `/_next/image?url=${encodeURIComponent(src)}&w=2048&q=90`;

export default function HoverZoom({ hostRef, src }) {
  const [on, setOn] = useState(false);
  const [hiReady, setHiReady] = useState(false);
  const lensRef = useRef(null);
  const paneRef = useRef(null);
  const layerRef = useRef(null);
  const lowRef = useRef(null);
  const s = useRef({ px: 0, py: 0, cx: null, cy: null, raf: 0, active: false, g: null });

  /* the copy for the pane: asked for when the pointer first comes over the
     photo (or the photo changes while it is there) */
  useEffect(() => { setHiReady(false); }, [src]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 961px)');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const st = s.current;

    /* where the photo really is inside its card (object-fit: contain), the
       lens and the pane, all from the layout as it is now */
    const measure = () => {
      const img = host.querySelector('img');
      if (!img || !img.naturalWidth) return null;
      const box = img.getBoundingClientRect();
      const ar = img.naturalWidth / img.naturalHeight;
      let w = box.width, h = box.width / ar;
      if (h > box.height) { h = box.height; w = h * ar; }
      const left = box.left + (box.width - w) / 2, top = box.top + (box.height - h) / 2;
      const card = host.getBoundingClientRect();
      const pdp = host.closest('.pdp')?.getBoundingClientRect();
      const paneLeft = card.right + GAP;
      const paneW = Math.max(240, (pdp ? pdp.right : window.innerWidth - 24) - paneLeft);
      const paneH = card.height;
      // the lens covers what the pane shows, never more than the photo
      const lw = Math.min(w, paneW / ZOOM), lh = Math.min(h, paneH / ZOOM);
      return { left, top, w, h, card, paneLeft, paneW, paneH, lw, lh, low: img.currentSrc || img.src };
    };

    const paint = () => {
      const g = st.g;
      if (!g) return;
      const lens = lensRef.current, pane = paneRef.current, layer = layerRef.current;
      if (!lens || !pane || !layer) return;
      // lens top-left, in the photo's own coordinates
      const x = Math.min(Math.max(st.cx - g.lw / 2, 0), g.w - g.lw);
      const y = Math.min(Math.max(st.cy - g.lh / 2, 0), g.h - g.lh);
      lens.style.transform = `translate3d(${g.left - g.card.left + x}px, ${g.top - g.card.top + y}px, 0)`;
      // the magnified photo, moved so the pane shows what the lens covers;
      // centred where the photo is narrower than the pane
      const zw = g.w * ZOOM, zh = g.h * ZOOM;
      const ox = zw < g.paneW ? (g.paneW - zw) / 2 : -x * ZOOM;
      const oy = zh < g.paneH ? (g.paneH - zh) / 2 : -y * ZOOM;
      layer.style.transform = `translate3d(${ox}px, ${oy}px, 0)`;
    };

    const tick = () => {
      st.raf = 0;
      if (!st.active || !st.g) return;
      const tx = st.px - st.g.left, ty = st.py - st.g.top;
      if (st.cx === null || still.matches) { st.cx = tx; st.cy = ty; }
      else { st.cx += (tx - st.cx) * EASE; st.cy += (ty - st.cy) * EASE; }
      paint();
      if (Math.abs(tx - st.cx) > 0.1 || Math.abs(ty - st.cy) > 0.1) st.raf = requestAnimationFrame(tick);
      else { st.cx = tx; st.cy = ty; paint(); }
    };
    const kick = () => { if (!st.raf) st.raf = requestAnimationFrame(tick); };

    /* the card, the pane and the lens sizes into place for this layout */
    const place = () => {
      const g = measure();
      st.g = g;
      if (!g) return;
      const lens = lensRef.current, pane = paneRef.current, layer = layerRef.current;
      if (lens) { lens.style.width = `${g.lw}px`; lens.style.height = `${g.lh}px`; }
      if (pane) {
        Object.assign(pane.style, { left: `${g.paneLeft}px`, top: `${g.card.top}px`, width: `${g.paneW}px`, height: `${g.paneH}px` });
      }
      if (layer) { layer.style.width = `${g.w * ZOOM}px`; layer.style.height = `${g.h * ZOOM}px`; }
      if (lowRef.current && lowRef.current.getAttribute('src') !== g.low) lowRef.current.setAttribute('src', g.low);
    };

    const enter = e => {
      if (!fine.matches || e.pointerType !== 'mouse') return;
      st.active = true;
      st.px = e.clientX; st.py = e.clientY;
      st.cx = null;                       // the first frame lands on the pointer, no glide in
      setOn(true);
      // once mounted, size everything and start following
      requestAnimationFrame(() => { place(); kick(); });
    };
    const move = e => {
      if (!st.active) return;
      st.px = e.clientX; st.py = e.clientY;
      kick();
    };
    const leave = () => {
      st.active = false;
      cancelAnimationFrame(st.raf); st.raf = 0;
      setOn(false);
    };
    // the page scrolls or resizes under a still pointer: everything follows
    const relayout = () => { if (st.active) { place(); kick(); } };
    st.relayout = relayout;

    host.addEventListener('pointerenter', enter);
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerleave', leave);
    window.addEventListener('scroll', relayout, { passive: true });
    window.addEventListener('resize', relayout);
    return () => {
      host.removeEventListener('pointerenter', enter);
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerleave', leave);
      window.removeEventListener('scroll', relayout);
      window.removeEventListener('resize', relayout);
      cancelAnimationFrame(st.raf); st.raf = 0;
    };
  }, [hostRef, src]);

  /* a new photo while the pointer is over it: measure again once it has loaded */
  useEffect(() => {
    if (!on) return undefined;
    const img = hostRef.current?.querySelector('img');
    if (!img) return undefined;
    const again = () => { s.current.cx = null; s.current.relayout?.(); };
    if (img.complete) again(); else img.addEventListener('load', again, { once: true });
    return () => img.removeEventListener('load', again);
  }, [on, src, hostRef]);

  return (
    <>
      <span ref={lensRef} className={`zoom-lens${on ? ' is-on' : ''}`} aria-hidden="true" />
      {typeof document !== 'undefined' && createPortal(
        <div ref={paneRef} className={`zoom-pane${on ? ' is-on' : ''}`} aria-hidden="true">
          <div ref={layerRef} className="zoom-pane__layer">
            {/* eslint-disable-next-line @next/next/no-img-element -- the page's own copy, already loaded */}
            <img ref={lowRef} alt="" draggable={false} />
            {on && (
              /* eslint-disable-next-line @next/next/no-img-element -- a fixed 2048px copy from the optimiser */
              <img key={src} src={zoomSrc(src)} alt="" draggable={false}
                   className={hiReady ? 'is-ready' : ''} onLoad={() => setHiReady(true)} />
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
