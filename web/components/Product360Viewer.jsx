'use client';

import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { useT } from '../lib/i18n/client';

/**
 * A 360° view of a product: a run of still frames shot round it. Not a 3D
 * model -- the frames are shown as supplied, in their order.
 *
 * - On a computer it follows the mouse, no click needed: the pointer's place
 *   across the picture picks the frame -- the left edge the first frame, the
 *   right edge the last -- so moving left to right plays the frames in order
 *   and right to left plays them back.
 * - On a touch screen a sideways swipe turns it: to the right plays them in
 *   order, to the left back again. One swipe across the picture is the whole
 *   run; a longer one carries on round. An up/down swipe is left to the page
 *   (touch-action: pan-y). The arrow keys step it when it has focus.
 * - Smooth: the picture eases towards where the pointer says rather than
 *   jumping, and each change of frame is a short dissolve from one to the
 *   next instead of a cut -- with a dozen or two frames for a whole turn, a
 *   cut every few dozen pixels reads as a stutter.
 * - Drawn on one canvas, so turning never re-renders anything; each frame is
 *   fitted whole into the box (never cropped or stretched) and centred.
 * - Frame 1 loads first and shows as soon as it arrives; then the frames
 *   either side of it, outwards. A frame not loaded yet (or that failed) is
 *   stood in for by the nearest one that has.
 *
 * The box takes the frames' own background colour (read from just inside the
 * edge of the first frame), so the picture sits in it without a visible frame.
 */
/** Source pixels left off each side of a frame when it is drawn. The supplied
    frames carry a 1px grey line round their very edge (a rendering artifact,
    not part of the garment), which drew a visible rectangle on the box. */
const EDGE = 1;
/** How quickly the picture catches up with the pointer: the share of the gap
    closed every 1/60 s. */
const EASE = 0.18;
/** The fastest it turns, in frames every 1/60 s: a whole 14-frame run takes
    about half a second, however fast the pointer crosses. */
const MAX_STEP = 0.45;
/** The stretch of the way from one frame to the next over which the two
    dissolve: the first frame holds, then hands over, then the second holds. */
const FADE_FROM = 0.3, FADE_TO = 0.7;

export default function Product360Viewer({ frames, label, note, onClose }) {
  const t = useT();
  const n = frames.length;
  const box = useRef(null);
  const canvas = useRef(null);
  // pos: the frame shown (fractional between two frames); target: where the pointer wants it
  const s = useRef({ imgs: [], ok: [], bad: [], pos: 0, target: 0, shown: '', drag: null, raf: 0, last: 0, used: false });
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

  const draw = (ctx, c, img, alpha) => {
    // the frame less its outermost pixel (see EDGE), fitted whole and centred
    const sw = img.naturalWidth - EDGE * 2, sh = img.naturalHeight - EDGE * 2;
    const k = Math.min(c.width / sw, c.height / sh);
    const w = sw * k, h = sh * k;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, EDGE, EDGE, sw, sh, (c.width - w) / 2, (c.height - h) / 2, w, h);
    ctx.globalAlpha = 1;
  };

  const paint = (force = false) => {
    const c = canvas.current;
    const st = s.current;
    const base = Math.floor(st.pos);
    const a = nearest(base), b = nearest(base + 1);
    if (!c || a < 0) return;
    const t = Math.min(1, Math.max(0, (st.pos - base - FADE_FROM) / (FADE_TO - FADE_FROM)));
    const mix = b === a ? 0 : t * t * (3 - 2 * t);
    const key = `${a}:${b}:${mix.toFixed(3)}:${c.width}`;
    if (key === st.shown && !force) return;
    st.shown = key;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, c.width, c.height);
    draw(ctx, c, st.imgs[a], 1);
    if (mix > 0.001) draw(ctx, c, st.imgs[b], mix);
    box.current?.setAttribute('aria-valuenow', String(mod(Math.round(st.pos)) + 1));
  };

  /* ease the picture towards the target, a little every animation frame */
  const follow = () => {
    const st = s.current;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      st.pos = Math.round(st.target); paint(); return;
    }
    if (st.raf) return;
    st.last = performance.now();
    const step = now => {
      const ticks = Math.min(4, Math.max(0, now - st.last) / (1000 / 60));   // 1/60 s steps since the last frame
      st.last = now;
      const gap = st.target - st.pos;
      if (Math.abs(gap) < 0.002) { st.pos = st.target; paint(); st.raf = 0; return; }
      // eased, but never more than MAX_STEP frames a tick: a sudden jump of the
      // pointer still plays every frame between, each with its dissolve
      const eased = Math.abs(gap) * (1 - Math.pow(1 - EASE, ticks));
      st.pos += Math.sign(gap) * Math.min(eased, MAX_STEP * ticks);
      paint();
      st.raf = requestAnimationFrame(step);
    };
    st.raf = requestAnimationFrame(step);
  };

  /* hide the hint once it has been turned (a ref first, so moving the mouse does not re-render) */
  const used = () => { if (!s.current.used) { s.current.used = true; setTouched(true); } };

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
        paint(true);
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

    return () => { live = false; cancelAnimationFrame(st.raf); st.raf = 0; };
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
  const onMove = e => {
    const st = s.current;
    if (phase !== 'ready') return;
    if (e.pointerType === 'mouse') {
      // the mouse's place across the picture is the frame: left edge the first, right edge the last
      const r = box.current.getBoundingClientRect();
      const m = Math.min(40, r.width * 0.08);                 // a margin at each end, so both ends are easy to reach
      const x = Math.min(1, Math.max(0, (e.clientX - r.left - m) / (r.width - m * 2)));
      // always a whole frame: the dissolves are only ever on the way between
      // two, never a resting double image under a still mouse
      st.target = Math.round(x * (n - 1));
      used();
      follow();
      return;
    }
    const d = st.drag;
    if (!d || d.id !== e.pointerId) return;
    // a turn starts only on a movement more sideways than up or down -- an
    // up/down swipe is the page's (the browser takes it, under pan-y)
    if (!d.moved && Math.abs(e.clientX - d.x) > 3 && Math.abs(e.clientX - d.x) > Math.abs(e.clientY - d.y)) {
      d.moved = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      used();
    }
    if (!d.moved) return;
    // to the right plays the frames in order; one swipe across the picture is the whole run
    const perFrame = Math.max(6, box.current.clientWidth / Math.max(1, n - 1));
    st.target = Math.round(d.from + (e.clientX - d.x) / perFrame);   // a whole frame, as for the mouse
    follow();
  };
  const onDown = e => {
    if (phase !== 'ready') return;
    if (e.pointerType === 'mouse') { e.preventDefault(); return; }   // no text selection or image drag
    const st = s.current;
    st.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: st.target, moved: false };
  };
  const onUp = e => {
    const st = s.current;
    if (!st.drag || st.drag.id !== e.pointerId) return;
    const moved = st.drag.moved;
    st.drag = null;
    if (moved && e.type !== 'pointercancel') { st.target = Math.round(st.target); follow(); }   // settle on a whole frame
  };
  const onKey = e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step || phase !== 'ready') return;
    e.preventDefault();
    const st = s.current;
    st.target = Math.min(n - 1, Math.max(0, Math.round(st.target) + step));
    used();
    follow();
  };

  return (
    <div
      ref={box}
      className={`spin spin--${phase}`}
      role="slider"
      tabIndex={0}
      aria-label={t('{name}: 360° view. Move across it, swipe, or use the arrow keys to turn it.', { name: label })}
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
          <p>{t('The 360° view could not load.')}</p>
          <button type="button" className="linkish" onClick={onClose}>{t('Back to the photos')}</button>
        </div>
      )}

      {phase === 'ready' && (
        <p className={`spin__hint${touched ? ' is-gone' : ''}`} aria-hidden="true">
          <b>360°</b><span className="spin__dash">—</span>
          <span className="spin__how spin__how--drag">{t('Move across to rotate')}</span>
          <span className="spin__how spin__how--swipe">{t('Swipe to rotate')}</span>
        </p>
      )}
      {note && phase === 'ready' && <p className="spin__note">{note}</p>}

      {/* the rest of the frames arriving */}
      {phase === 'ready' && count < n && (
        <span className="spin__progress" aria-hidden="true"><span style={{ width: `${(count / n) * 100}%` }} /></span>
      )}

      <button type="button" className="spin__close" onClick={onClose} onPointerDown={e => e.stopPropagation()} aria-label={t('Back to the photos')}>
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

/* The frame's background: the median of the pixels just inside its edge line, so the box can match it. */
function edgeColour(img) {
  try {
    const c = document.createElement('canvas');
    const W = 48, H = Math.max(1, Math.round(48 * img.naturalHeight / img.naturalWidth));
    c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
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
