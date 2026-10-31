'use client';

import { useEffect, useRef } from 'react';

/**
 * The art behind the log-in and sign-up pages: layers of orange ribbon, each
 * lying over the one behind it, sweeping in from the right over the black and
 * moving slowly, with a little give under the pointer. Drawn on the graphics
 * card as curves, not an image, so it stays sharp at any size.
 *
 * It only ever adds to the page: without WebGL, or with data saver on, the
 * canvas stays hidden and the gradient behind it shows. Reduced motion gets one
 * still frame. It stops off screen and in a hidden tab, and a machine that
 * cannot keep up drops to a smaller size, then holds still.
 */
const VERTEX = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_point;
uniform float u_side;      // 1 beside the form, 0 as a band across the top of it

const float GAP = 0.088;

// across a ribbon, from its lit edge down into its own shade
vec3 ribbon(float d) {
  vec3 c = mix(vec3(1.0, 0.86, 0.70), vec3(1.0, 0.60, 0.32), smoothstep(0.0, 0.07, d));
  c = mix(c, vec3(1.0, 0.33, 0.07), smoothstep(0.05, 0.3, d));
  c = mix(c, vec3(0.76, 0.14, 0.04), smoothstep(0.3, 0.72, d));
  return mix(c, vec3(0.27, 0.05, 0.03), smoothstep(0.7, 1.15, d));
}

void main() {
  float aspect = u_res.x / u_res.y;
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = vec2((uv.x - 1.0) * aspect, uv.y);       // measured from the right edge

  vec2 off = p - vec2((u_point.x - 1.0) * aspect, u_point.y);
  float near = exp(-dot(off, off) * 4.0);

  float along = p.x * 0.78 + p.y * 0.62;
  float across = p.y * 0.78 - p.x * 0.62;
  float t = u_time * 0.14;

  vec3 col = vec3(0.055, 0.047, 0.043);
  for (int i = 0; i < 15; i++) {
    float n = float(i);
    float crest = 1.28 - n * GAP
      + 0.17 * sin(along * 1.9 + n * 0.34 + t)
      + 0.055 * sin(along * 4.4 - n * 0.52 - t * 1.5)
      + 0.05 * near * sin(n * 0.9 + t);
    float d = crest - across;
    col *= 1.0 - 0.62 * smoothstep(0.14, 0.0, -d) * step(d, 0.0);
    col = mix(col, ribbon(d / (GAP * 2.1)), smoothstep(0.0, 0.0035, d));
  }

  // the ribbons give way to the black on the left, where the form is
  float reach = mix(1.0, smoothstep(0.37, 0.66, uv.x + (uv.y - 0.5) * 0.08), u_side);
  col = mix(vec3(0.055, 0.047, 0.043), col * vec3(1.0, reach * 0.5 + 0.5, reach * 0.8 + 0.2), reach);
  gl_FragColor = vec4(col, 1.0);
}
`;

const SIZE = 1;         // of the canvas's size on the page
const SMALL = 0.6;      // for a machine that cannot keep up
const MOST = 1800;      // pixels across, however wide the screen
const STEP = 1000 / 30;
const SLOW = 55;        // ms between drawn frames that counts as not keeping up
const SAMPLE = 40;      // frames to judge that on

function compile(gl, type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  return s;
}

export default function LayeredRibbons({ className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || navigator.connection?.saveData) return;
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) return;

    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
    const res = gl.getUniformLocation(program, 'u_res');
    const time = gl.getUniformLocation(program, 'u_time');
    const point = gl.getUniformLocation(program, 'u_point');
    const side = gl.getUniformLocation(program, 'u_side');
    const beside = window.matchMedia('(min-width: 961px)');

    let scale = SIZE;
    const fit = () => {
      const s = Math.min(scale, MOST / Math.max(1, canvas.clientWidth));
      const w = Math.max(1, Math.round(canvas.clientWidth * s));
      const h = Math.max(1, Math.round(canvas.clientHeight * s));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
      gl.uniform2f(res, w, h);
      gl.uniform1f(side, beside.matches ? 1 : 0);
    };

    // `to` is where the pointer is, `at` drifts after it
    const to = { x: 0.8, y: 0.5 };
    const at = { x: 0.8, y: 0.5 };
    const draw = t => {
      at.x += (to.x - at.x) * 0.06;
      at.y += (to.y - at.y) * 0.06;
      gl.uniform1f(time, t);
      gl.uniform2f(point, at.x, at.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    fit();
    const sized = new ResizeObserver(() => { fit(); if (still) draw(clock); });
    let clock = 12;
    let still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, last = 0, seen = true, total = 0, frames = 0;

    const frame = now => {
      raf = still ? 0 : requestAnimationFrame(frame);
      if (now - last < STEP) return;
      const gap = last ? now - last : STEP;
      last = now;
      clock += Math.min(gap, 100) / 1000;
      draw(clock);
      total += gap;
      if (++frames < SAMPLE) return;
      if (total / frames > SLOW) {
        if (scale === SIZE) { scale = SMALL; fit(); } else still = true;
      }
      total = frames = 0;
    };
    const run = () => {
      cancelAnimationFrame(raf);
      last = 0;
      raf = seen && !still && !document.hidden ? requestAnimationFrame(frame) : 0;
    };

    const onMove = e => {
      const r = canvas.getBoundingClientRect();
      to.x = (e.clientX - r.left) / r.width;
      to.y = 1 - (e.clientY - r.top) / r.height;
    };
    const visible = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); });

    draw(clock);
    canvas.dataset.ready = 'true';
    sized.observe(canvas);
    visible.observe(canvas);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('visibilitychange', run);

    return () => {
      cancelAnimationFrame(raf);
      sized.disconnect();
      visible.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', run);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
