'use client';

/**
 * The product photo on its own: clicking the main image opens this, the
 * whole screen given to the photo and nothing else -- no header, no price, no
 * buttons but the ones that work the viewer (close, previous / next, and a
 * count of where you are).
 *
 * - The photo is fitted whole to the screen, from the full-size file
 *   (sizes="100vw"), so it is sharp at that size.
 * - With a mouse, a click on the photo magnifies it where you clicked and it
 *   then follows the pointer -- the close look the hover zoom used to give
 *   on the page; click again to fit it back. On a phone, swipe sideways for
 *   the next photo and pinch to look closer, as in any photo viewer.
 * - Esc, the cross, or a click on the empty space around the photo closes it;
 *   the arrow keys step through the photos. Focus goes to the viewer and
 *   back to the image that opened it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import Icon from './Icon';
import { imageUrl } from '../lib/format';
import { lockScroll, unlockScroll } from '../lib/scroll-lock';
import { useT } from '../lib/i18n/client';

const ZOOM = 2.4;

export default function GalleryLightbox({ images, start = 0, alt, onClose, onChange }) {
  const t = useT();
  const [index, setIndex] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  const boxRef = useRef(null);
  const layerRef = useRef(null);
  const swipe = useRef(null);
  const count = images.length;

  const go = useCallback(step => {
    if (count < 2) return;
    setZoomed(false);
    setIndex(i => (i + step + count) % count);
  }, [count]);

  // the page keeps up, so closing leaves the photo you got to on show
  useEffect(() => { onChange?.(index); }, [index]);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    lockScroll();
    boxRef.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); unlockScroll(); };
  }, [go, onClose]);

  // the zoom follows the pointer; written straight to the style, as in
  // ZoomImage, so the pan does not re-render React on every move
  const aim = (x, y) => {
    const box = boxRef.current, layer = layerRef.current;
    if (!box || !layer) return;
    const r = box.getBoundingClientRect();
    const px = Math.min(100, Math.max(0, ((x - r.left) / r.width) * 100));
    const py = Math.min(100, Math.max(0, ((y - r.top) / r.height) * 100));
    layer.style.transformOrigin = `${px}% ${py}%`;
  };

  /* Whether a point is on the picture itself. The img element fills the
     whole stage and the photo is fitted inside it (object-fit: contain), so
     the photo's own box is worked out from its proportions. */
  const onPhoto = (x, y) => {
    const img = layerRef.current?.querySelector('img');
    if (!img?.naturalWidth) return true;
    const r = img.getBoundingClientRect();
    const k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    const left = r.left + (r.width - w) / 2, top = r.top + (r.height - h) / 2;
    return x >= left && x <= left + w && y >= top && y <= top + h;
  };

  const onStageClick = e => {
    if (e.target.closest('button')) return;
    // a click on the empty space around the photo closes, as on any lightbox
    if (!zoomed && !onPhoto(e.clientX, e.clientY)) { onClose(); return; }
    if (window.matchMedia('(pointer: coarse)').matches) return;   // phones pinch instead
    aim(e.clientX, e.clientY);
    setZoomed(z => !z);
  };

  const onPointerDown = e => {
    if (e.pointerType === 'mouse') return;
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = e => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || e.pointerType === 'mouse') return;
    // only a clear sideways swipe at the photo's own size; a pinch-zoomed
    // page is someone looking closer, not asking for the next photo
    if (window.visualViewport && window.visualViewport.scale > 1.05) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  };

  const src = images[index] || images[0];

  return createPortal(
    <div
      ref={boxRef}
      className={`lightbox${zoomed ? ' is-zoomed' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={t('{name} -- photo {n} of {total}', { name: alt, n: index + 1, total: count })}
      tabIndex={-1}
    >
      <div
        className="lightbox__stage"
        onClick={onStageClick}
        onMouseMove={e => { if (zoomed) aim(e.clientX, e.clientY); }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
      >
        <div ref={layerRef} className="lightbox__layer" style={{ transform: zoomed ? `scale(${ZOOM})` : 'scale(1)' }}>
          <Image
            key={src}
            src={imageUrl(src)}
            alt={index === 0 ? alt : t('{name}, photo {n}', { name: alt, n: index + 1 })}
            fill
            sizes="100vw"
            quality={90}
            priority
            className="lightbox__img"
            draggable={false}
          />
        </div>
      </div>

      <button type="button" className="lightbox__close" onClick={onClose} aria-label={t('Close the photo')}>
        <Icon name="close" size={20} />
      </button>
      {count > 1 && (<>
        <button type="button" className="lightbox__nav lightbox__nav--prev" onClick={() => go(-1)} aria-label={t('Previous photo')}>
          <Icon name="back" size={20} />
        </button>
        <button type="button" className="lightbox__nav lightbox__nav--next" onClick={() => go(1)} aria-label={t('Next photo')}>
          <Icon name="forward" size={20} />
        </button>
        <p className="lightbox__count" aria-live="polite">{index + 1} / {count}</p>
      </>)}
    </div>,
    document.body,
  );
}
