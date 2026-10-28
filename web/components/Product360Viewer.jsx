'use client';

import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

/**
 * A 360° view of a product: a run of still frames shot round it, turned by
 * dragging (mouse) or swiping (touch) sideways. Not a 3D model -- the frames
 * are shown exactly as supplied, one at a time, in their order, wrapping from
 * the last back to the first.
 *
 * - Drawn on one canvas, so turning never re-renders anything or flickers
 *   between two images; each frame is fitted whole into the box (never
 *   cropped or stretched) and centred.
 * - Frame 1 loads first and shows as soon as it arrives; then the frames
 *   either side of it, working outwards, a few at a time, so the first drag
 *   has its neighbours ready. A frame not loaded yet (or that failed) is
 *   stood in for by the nearest one that has.
 * - One viewer width of drag is one full turn, so a slow drag steps frame by
 *   frame and a fast flick spins; a flick carries on a little and slows.
 * - touch-action: pan-y -- an upward or downward swipe still scrolls the page;
 *   only a sideways one turns the product.
 * - Arrow keys turn it a frame at a time when it has focus.
 *
 * The box takes the frames' own background colour (read from the edges of the
 * first frame), so the picture sits in it without a visible frame.
 */
/** Release speed, in frames per millisecond, above which a drag counts as a flick. */
const FLICK = 0.03;
/** Source pixels left off each side of a frame when it is drawn. The supplied
    frames carry a 1px grey line round their very edge (a rendering artifact,
    not part of the garment), which drew a visible rectangle on the box. */
const EDGE = 1;

export default function Product360Viewer({ frames, label, note, onClose }) {
  const n = frames.length;
  const box = useRef(null);
  const canvas = useRef(null);
  const s = useRef({ imgs: [], ok: [], bad: [], pos: 0, shown: -1, drag: null, vel: 0, raf: 0 });
  const [phase, setPhase] = useState('loading');           // loading | ready | error
  const [count, setCount] = useState(0);                    // frames loaded so far
  const [touched, setTouched] = useState(false);            // hide the hint after the first turn

  const mod = i => ((i % n) + n) % n;

  /* the frame to show for position i: itself, or the nearest loaded one */
  const nearest = i => {
    const { ok } = s.current;
    for (let d = 0; d < n; d++) {
      if (ok[mod(i + d)]) return mod(i + d);
      if (ok[mod(i - d)]) return mod(i - d);
    }
    return -1;
  };

  const paint = (force = false) => {
    const c = canvas.current;
    const st = s.current;
    const f = nearest(Math.round(st.pos));
    if (!c || f < 0 || (f === st.shown && !force)) return;
    st.shown = f;
    const img = st.imgs[f];
    const ctx = c.getContext('2d');
    // the frame less its outermost pixel (see EDGE), fitted whole and centred
    const sw = img.naturalWidth - EDGE * 2, sh = img.naturalHeight - EDGE * 2;
    const k = Math.min(c.width / sw, c.height / sh);
    const w = sw * k, h = sh * k;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, EDGE, EDGE, sw, sh, (c.width - w) / 2, (c.height - h) / 2, w, h);
    box.current?.setAttribute('aria-valuenow', String(mod(Math.round(st.pos)) + 1));
  };

  /* --------------------------------------------------------------- loading */
  useEffect(() => {
    const st = s.current;
    let live = true;
    // 0, 1, n-1, 2, n-2 ... : outwards from the first frame, both ways
    const order = [0];
    for (let d = 1; order.length < n; d++) { order.push(d); if (order.length < n) order.push(n - d); }
    const queue = [...new Set(order)];

    const load = i => new Promise(done => {
      const img = new Image();
      img.decoding = 'async';
      const ok = () => {
        if (!live) return done();
        st.imgs[i] = img; st.ok[i] = true;
        setCount(c => c + 1);
        if (i === 0) {
          setPhase('ready');
          box.current.style.backgroundColor = edgeColour(img);
        }
        paint(i === 0);
        done();
      };
      img.onload = () => (img.decode ? img.decode().then(ok, ok) : ok());
      img.onerror = () => {
        if (!live) return done();
        st.bad[i] = true;
        done();
      };
      img.src = frames[i];
    });

    (async () => {
      await load(queue.shift());                      // the first frame on its own
      if (!live) return;
      if (!st.ok[0]) {                                // it failed: show any frame that does load
        await Promise.all(queue.splice(0, 4).map(load));
        if (live && st.ok.some(Boolean)) { setPhase('ready'); box.current.style.backgroundColor = edgeColour(st.imgs[nearest(0)]); paint(true); }
        else if (live) { setPhase('error'); return; }
      }
      const worker = async () => { while (live && queue.length) await load(queue.shift()); };
      await Promise.all([worker(), worker(), worker(), worker()]);
    })();

    return () => { live = false; cancelAnimationFrame(st.raf); };
    // frames is the product's list; a new list is a new viewer (keyed by the caller)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* the canvas at the box's size, in device pixels, redrawn when it changes */
  useEffect(() => {
    const el = box.current, c = canvas.current;
    const fit = () => {
      const r = el.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
      paint(true);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* --------------------------------------------------------------- turning */
  const perFrame = () => Math.max(6, (box.current?.clientWidth || 360) / n);   // px of drag per frame

  const onDown = e => {
    if (phase !== 'ready' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const st = s.current;
    cancelAnimationFrame(st.raf);
    st.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pos: st.pos, t: e.timeStamp, lastX: e.clientX, moved: false };
    st.vel = 0;
    if (e.pointerType === 'mouse') e.preventDefault();      // no text selection or image drag
  };
  const onMove = e => {
    const st = s.current, d = st.drag;
    if (!d || d.id !== e.pointerId) return;
    // a turn starts only on a movement more sideways than up or down -- an
    // up/down swipe is the page's (the browser takes it, under pan-y)
    if (!d.moved && Math.abs(e.clientX - d.x) > 3 && Math.abs(e.clientX - d.x) > Math.abs(e.clientY - d.y)) {
      d.moved = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      e.currentTarget.classList.add('is-turning');
      setTouched(true);
    }
    if (!d.moved) return;
    // dragging right turns the front of the garment to the right (the next frame)
    st.pos = d.pos + (e.clientX - d.x) / perFrame();
    const dt = Math.max(1, e.timeStamp - d.t);
    st.vel = 0.8 * st.vel + 0.2 * ((e.clientX - d.lastX) / perFrame() / dt);   // frames per ms, smoothed
    d.t = e.timeStamp; d.lastX = e.clientX;
    paint();
  };
  const onUp = e => {
    const st = s.current, d = st.drag;
    if (!d || d.id !== e.pointerId) return;
    st.drag = null;
    e.currentTarget.classList.remove('is-turning');
    if (!d.moved || e.type === 'pointercancel') return;
    /* Only a flick coasts: a hand that stopped before letting go (or a slow,
       deliberate drag) means "stop here". */
    const flick = e.timeStamp - d.t < 80 && Math.abs(st.vel) > FLICK;
    if (!flick || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { st.pos = Math.round(st.pos); paint(); return; }
    // a flick carries on a little and slows to a stop on a whole frame
    let last = performance.now();
    const coast = now => {
      const dt = now - last; last = now;
      st.pos += st.vel * dt;
      st.vel *= Math.pow(0.94, dt / 16);
      paint();
      if (Math.abs(st.vel) > 0.002) st.raf = requestAnimationFrame(coast);
      else { st.pos = Math.round(st.pos); paint(); }
    };
    st.raf = requestAnimationFrame(coast);
  };
  const onKey = e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step || phase !== 'ready') return;
    e.preventDefault();
    const st = s.current;
    cancelAnimationFrame(st.raf);
    st.pos = Math.round(st.pos) + step;
    setTouched(true);
    paint();
  };

  return (
    <div
      ref={box}
      className={`spin spin--${phase}`}
      role="slider"
      tabIndex={0}
      aria-label={`${label}: 360° view. Drag, swipe or use the arrow keys to turn it.`}
      aria-valuemin={1} aria-valuemax={n} aria-valuenow={1}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onKeyDown={onKey}
      onDragStart={e => e.preventDefault()}
      onContextMenu={e => { if (s.current.drag) e.preventDefault(); }}
    >
      <canvas ref={canvas} className="spin__canvas" aria-hidden="true" />

      {phase === 'loading' && <span className="spin__wait" aria-hidden="true" />}
      {phase === 'error' && (
        <div className="spin__error" role="alert">
          <p>The 360° view could not load.</p>
          <button type="button" className="linkish" onClick={onClose}>Back to the photos</button>
        </div>
      )}

      {phase === 'ready' && (
        <p className={`spin__hint${touched ? ' is-gone' : ''}`} aria-hidden="true">
          <b>360°</b><span className="spin__dash">—</span>
          <span className="spin__how spin__how--drag">Drag to rotate</span>
          <span className="spin__how spin__how--swipe">Swipe to rotate</span>
        </p>
      )}
      {note && phase === 'ready' && <p className="spin__note">{note}</p>}

      {/* the rest of the frames arriving */}
      {phase === 'ready' && count < n && (
        <span className="spin__progress" aria-hidden="true"><span style={{ width: `${(count / n) * 100}%` }} /></span>
      )}

      <button type="button" className="spin__close" onClick={onClose} onPointerDown={e => e.stopPropagation()} aria-label="Back to the photos">
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

/* The frame's background: the median of its edge pixels, so the box can match it. */
function edgeColour(img) {
  try {
    const c = document.createElement('canvas');
    const W = 48, H = Math.max(1, Math.round(48 * img.naturalHeight / img.naturalWidth));
    c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    // just inside the edge line, like the drawn frame
    ctx.drawImage(img, EDGE + 1, EDGE + 1, img.naturalWidth - (EDGE + 1) * 2, img.naturalHeight - (EDGE + 1) * 2, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data;
    const px = [];
    for (let x = 0; x < W; x++) px.push(x, x + (H - 1) * W);
    for (let y = 1; y < H - 1; y++) px.push(y * W, y * W + W - 1);
    const ch = k => px.map(p => d[p * 4 + k]).sort((a, b) => a - b)[px.length >> 1];
    return `rgb(${ch(0)} ${ch(1)} ${ch(2)})`;
  } catch {
    return '';
  }
}
