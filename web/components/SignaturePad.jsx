'use client';

import { useEffect, useRef } from 'react';
import { useT } from '../lib/i18n/client';

const W = 900, H = 300;   // the drawing's own size; the box on screen scales it

/**
 * A box to sign in with a finger, pen or mouse. `onChange` gets the drawing
 * as a PNG Blob after each stroke, or null once cleared. The drawing keeps
 * its own resolution whatever the box's size on screen, so turning a phone
 * round does not lose it. Touching it does not scroll the page.
 */
export default function SignaturePad({ onChange, invalid = false, describedBy }) {
  const t = useT();
  const canvas = useRef(null);
  const drawing = useRef(null);
  const changed = useRef(onChange);
  changed.current = onChange;

  useEffect(() => {
    const c = canvas.current;
    const ctx = c.getContext('2d');
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111';

    const at = e => {
      const r = c.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H, k: W / r.width };
    };
    const down = e => {
      if (e.button > 0) return;
      e.preventDefault();
      c.setPointerCapture?.(e.pointerId);
      const p = at(e);
      drawing.current = p;
      ctx.lineWidth = 2.6 * p.k;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = '#111';
      ctx.fill();
    };
    const move = e => {
      if (!drawing.current) return;
      e.preventDefault();
      const p = at(e), q = drawing.current;
      ctx.beginPath();
      ctx.moveTo(q.x, q.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      drawing.current = p;
    };
    const up = () => {
      if (!drawing.current) return;
      drawing.current = null;
      c.toBlob(b => changed.current?.(b), 'image/png');
    };
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', up);
    return () => {
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
      c.removeEventListener('pointerleave', up);
    };
  }, []);

  const clear = () => {
    canvas.current.getContext('2d').clearRect(0, 0, W, H);
    changed.current?.(null);
  };

  return (
    <div className={`sigpad${invalid ? ' has-error' : ''}`}>
      <canvas ref={canvas} width={W} height={H} className="sigpad__box" role="img"
              aria-label={t('Signature box: sign with your finger or mouse')} aria-describedby={describedBy} />
      <span className="sigpad__line" aria-hidden="true">✕</span>
      <button type="button" className="sigpad__clear" onClick={clear}>{t('Clear signature')}</button>
    </div>
  );
}
