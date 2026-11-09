'use client';

/**
 * Hover-to-zoom on the product gallery, matching what the template does with
 * WooCommerce's jquery.zoom: the image scales up inside its own frame and pans
 * under the cursor, so you can read a seam or a logo without leaving the page.
 *
 * Two things are deliberate:
 *
 * - The pan is written straight onto the node's style in the move handler
 *   rather than through state. A pointermove fires per frame, and re-rendering
 *   React on each one makes the pan visibly stutter on a mid-range laptop.
 * - The magnification is derived from the source's own pixels, not fixed. Zooming
 *   a 1200px photo 3x just shows big soft pixels, so the factor is whatever the
 *   source can actually support, clamped to a sensible range.
 *
 *   It reads that from the declared `width`, NOT from the loaded image's
 *   naturalWidth. Chrome downscales a decoded bitmap towards its display size to
 *   save memory, so naturalWidth reports the decoded size rather than the file's
 *   -- a 1200px source rendered at 661px reports 810, and the zoom would be
 *   derated for no reason. The declared width is the honest number.
 *
 * Touch is excluded on purpose, as WooCommerce does: on a phone there is no
 * hover, and a pan that starts on tap fights with scrolling the page.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Icon from './Icon';

const MIN_SCALE = 1.6;
const MAX_SCALE = 2.6;

export default function ZoomImage({ src, alt, width = 900, height = 900, priority = false, sizes }) {
  const frameRef = useRef(null);
  const layerRef = useRef(null);
  const scaleRef = useRef(2);
  const [active, setActive] = useState(false);

  /* How far this photo can be magnified before it softens. Recomputed whenever
     the frame is resized, since the ratio depends on the displayed width. */
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const measure = () => {
      const shown = frame.clientWidth;
      if (!shown) return;
      scaleRef.current = Math.min(MAX_SCALE, Math.max(MIN_SCALE, width / shown));
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(frame);
    return () => ro.disconnect();
  }, [width]);

  const pan = useCallback(e => {
    const frame = frameRef.current;
    const layer = layerRef.current;
    if (!frame || !layer) return;
    const r = frame.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100));
    layer.style.transformOrigin = `${x}% ${y}%`;
  }, []);

  const onEnter = useCallback(e => {
    if (e.pointerType && e.pointerType !== 'mouse') return;   // no hover on touch
    pan(e);
    if (layerRef.current) layerRef.current.style.transform = `scale(${scaleRef.current})`;
    setActive(true);
  }, [pan]);

  const onMove = useCallback(e => {
    if (!active) return;
    pan(e);
  }, [active, pan]);

  const onLeave = useCallback(() => {
    // Reset the scale but keep the origin, so it shrinks back towards wherever
    // the cursor left rather than snapping to the middle first.
    if (layerRef.current) layerRef.current.style.transform = 'scale(1)';
    setActive(false);
  }, []);

  return (
    <div
      ref={frameRef}
      className={`zoomer${active ? ' is-zooming' : ''}`}
      onPointerEnter={onEnter}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      <div ref={layerRef} className="zoomer__layer">
        <Image
          src={src}
          alt={alt}
          width={width}
          height={height}
          priority={priority}
          sizes={sizes}
          className="zoomer__img"
          quality={90}
        />
      </div>
      <span className="zoomer__hint" aria-hidden="true">
        <Icon name="zoom" size={17} />
      </span>
    </div>
  );
}
