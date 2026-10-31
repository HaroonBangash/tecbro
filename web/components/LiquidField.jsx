'use client';

import { useEffect, useRef } from 'react';

/**
 * A slow liquid running behind the log-in and sign-up pages, in the site
 * orange, that gets pushed along by the pointer. Noise bent through itself and
 * folded into ribbons, drawn on the graphics card at reduced size and stretched
 * to fit, so it stays smooth on an ordinary laptop.
 *
 * It only ever adds to the page: without WebGL, or with data saver on, the
 * canvas stays hidden and the orange gradient behind it shows. Reduced motion
 * gets one still frame. It stops off screen and in a hidden tab, and a machine
 * that cannot keep up drops to a smaller size, then holds still.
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
uniform vec2 u_push;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);
float flow(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { v += a * noise(p); p = TURN * p * 2.02; a *= 0.5; }
  return v / 0.875;
}

void main() {
  float aspect = u_res.x / u_res.y;
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = vec2(uv.x * aspect, uv.y);

  // the pointer shoves the liquid the way it is moving, most of all close by
  vec2 away = p - vec2(u_point.x * aspect, u_point.y);
  float near = exp(-dot(away, away) * 6.0);
  p -= vec2(u_push.x * aspect, u_push.y) * near * 1.5;

  p *= 1.7;
  float t = u_time * 0.07;
  vec2 a = vec2(flow(p + vec2(0.0, t)), flow(p + vec2(4.1, -t * 0.8)));
  vec2 b = vec2(flow(p + 2.4 * a + vec2(1.3 + t * 0.6, 7.7)),
                flow(p + 2.4 * a + vec2(6.2, 2.1 - t * 0.5)));
  float f = flow(p + 2.6 * b);
  float ribbon = 0.5 + 0.5 * sin(f * 15.0 + length(b) * 3.0);

  vec3 ember = vec3(0.847, 0.275, 0.059);
  vec3 orange = vec3(0.949, 0.416, 0.180);
  vec3 amber = vec3(1.0, 0.604, 0.302);
  vec3 cream = vec3(1.0, 0.890, 0.780);

  vec3 col = mix(ember, orange, smoothstep(0.05, 0.55, ribbon));
  col = mix(col, amber, smoothstep(0.5, 0.88, ribbon));
  col = mix(col, cream, smoothstep(0.84, 1.0, ribbon) * smoothstep(0.38, 0.62, f) * 0.75);
  col += amber * near * 0.1;
  gl_FragColor = vec4(col, 1.0);
}
`;

const SIZE = 0.5;       // of the canvas's size on the page
const SMALL = 0.28;     // for a machine that cannot keep up
const STEP = 1000 / 30;
const SLOW = 55;        // ms between drawn frames that counts as not keeping up
const SAMPLE = 40;      // frames to judge that on

function compile(gl, type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  return s;
}

export default function LiquidField({ className = '' }) {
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
    const push = gl.getUniformLocation(program, 'u_push');

    let scale = SIZE;
    const fit = () => {
      const w = Math.max(1, Math.round(canvas.clientWidth * scale));
      const h = Math.max(1, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
      gl.uniform2f(res, w, h);
    };

    // `to` is where the pointer is, `at` trails after it; the gap is the shove
    const to = { x: 0.5, y: 0.5 };
    const at = { x: 0.5, y: 0.5 };
    const draw = t => {
      at.x += (to.x - at.x) * 0.07;
      at.y += (to.y - at.y) * 0.07;
      gl.uniform1f(time, t);
      gl.uniform2f(point, at.x, at.y);
      gl.uniform2f(push, to.x - at.x, to.y - at.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    fit();
    const sized = new ResizeObserver(() => { fit(); if (still) draw(clock); });
    let clock = 40;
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
