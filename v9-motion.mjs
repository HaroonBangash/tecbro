/**
 * Motion system checks.
 *
 * Animation breaks quietly. A reveal that never fires leaves content invisible,
 * and nothing throws -- the page just looks empty, and only on some machines.
 * So each behaviour is asserted in both directions: it moves when it should,
 * and it is fully visible when motion is switched off.
 *
 * Run with MSYS_NO_PATHCONV=1 in Git Bash.
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:3000';
const profile = `${process.env.TEMP}/motion-${Date.now()}`;
const proc = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=0',
   `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let endpoint = null;
for (let i = 0; i < 80; i++) {
  try {
    const l = readFileSync(`${profile}/DevToolsActivePort`, 'utf8').split('\n');
    if (l[0] && l[1]) { endpoint = `http://127.0.0.1:${l[0].trim()}`; break; }
  } catch {}
  await sleep(250);
}
let ws;
for (let i = 0; i < 40; i++) {
  try {
    const list = await (await fetch(`${endpoint}/json`)).json();
    const page = list.find(t => t.type === 'page');
    if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
  } catch {}
  await sleep(250);
}
await new Promise(r => ws.addEventListener('open', r));
let id = 0; const pend = new Map();
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
});
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send('Page.enable'); await send('Runtime.enable');

const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
};

async function go(path, { reduced = false, width = 1440, mobile = false } = {}) {
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile });
  // Touch emulation has to be switched on as well as the media features.
  // setEmulatedMedia alone leaves the page reporting a fine pointer at the
  // moment scripts run, so anything gated on `(pointer: coarse)` — like
  // skipping smooth scroll — behaves as though it were on a desktop.
  await send('Emulation.setTouchEmulationEnabled',
    { enabled: mobile, maxTouchPoints: mobile ? 5 : 0 });
  const features = reduced ? [{ name: 'prefers-reduced-motion', value: 'reduce' }] : [];
  if (mobile) features.push({ name: 'hover', value: 'none' }, { name: 'pointer', value: 'coarse' });
  await send('Emulation.setEmulatedMedia', { features });
  await send('Page.navigate', { url: BASE + path });
  for (let i = 0; i < 60; i++) {
    if ((await ev('document.readyState')) === 'complete') break;
    await sleep(300);
  }
  await sleep(1800);
}

/** Scroll far enough for in-view observers to fire, then settle. */
async function scrollTo(y) { await ev(`window.scrollTo(0, ${y})`); await sleep(900); }

/* ------------------------------------------------------- hero, full motion */
await go('/');

check('hero content is visible after entrance',
  await ev(`[...document.querySelectorAll('.hero__inner > *')]
             .every(el => +getComputedStyle(el).opacity > 0.9)`),
  'all children reached opacity 1');

check('hero children are staggered',
  await ev(`(() => {
    const d = [...document.querySelectorAll('.hero__inner > *')]
      .map(el => getComputedStyle(el).transitionDelay);
    return new Set(d).size > 1;
  })()`),
  await ev(`[...document.querySelectorAll('.hero__inner > *')].map(el=>getComputedStyle(el).transitionDelay).join(',')`));

const p0 = await ev(`(() => { const el=document.querySelector('.hero__bg');
  return el ? getComputedStyle(el).transform : 'none'; })()`);
await scrollTo(400);
const p1 = await ev(`(() => { const el=document.querySelector('.hero__bg');
  return el ? getComputedStyle(el).transform : 'none'; })()`);
check('hero background parallaxes on scroll', p0 !== p1, `${p0} -> ${p1}`);
await scrollTo(0);

/* -------------------------------------------------------- split headings */
check('section headings split into words',
  await ev(`document.querySelectorAll('.splitw__word').length`) > 3,
  `${await ev(`document.querySelectorAll('.splitw__word').length`)} word spans`);

check('split heading keeps its text accessible',
  await ev(`(() => { const el=document.querySelector('.splitw');
    return !!el && (el.getAttribute('aria-label')||'').length > 3; })()`),
  await ev(`document.querySelector('.splitw')?.getAttribute('aria-label')`));

/* --------------------------------------------------------- carousel rail */
await scrollTo(600);
check('carousel cards stagger in',
  await ev(`(() => {
    const rail = document.querySelector('.carousel__rail');
    if (!rail) return false;
    const d = [...rail.children].slice(0,4).map(el => getComputedStyle(el).transitionDelay);
    return new Set(d).size > 1;
  })()`));
check('carousel cards end up visible',
  await ev(`(() => {
    const rail = document.querySelector('.carousel__rail');
    return !!rail && [...rail.children].every(el => +getComputedStyle(el).opacity > 0.9);
  })()`));

/* ------------------------------------------------------- section rhythm */
// Every top-level band, not just <section> -- the marquees are what carry the
// black beats, and transparent counts as a tone (it renders white).
const bgs = await ev(`JSON.stringify([...document.querySelectorAll('main > *')]
  .map(el => getComputedStyle(el).backgroundColor))`);
const tones = new Set(JSON.parse(bgs || '[]'));
check('page alternates between several background tones',
  tones.size >= 4, `${tones.size} distinct: ${[...tones].join(' | ')}`);

/* ------------------------------------------------- reduced motion honoured */
await go('/', { reduced: true });

check('reduced motion: hero visible immediately',
  await ev(`[...document.querySelectorAll('.hero__inner > *')]
             .every(el => +getComputedStyle(el).opacity > 0.9)`));
check('reduced motion: heading words visible',
  await ev(`[...document.querySelectorAll('.splitw__word')]
             .every(el => +getComputedStyle(el).opacity > 0.9)`));
check('reduced motion: no transition durations',
  await ev(`(() => {
    const sel = ['.hero__inner > *', '.splitw__word', '.carousel__rail > *'];
    for (const s of sel) {
      for (const el of document.querySelectorAll(s)) {
        const d = getComputedStyle(el).transitionDuration;
        if (d && parseFloat(d) > 0.01) return false;
      }
    }
    return true;
  })()`));
await scrollTo(500);
check('reduced motion: no parallax',
  await ev(`(() => { const el=document.querySelector('.hero__bg');
    const t=getComputedStyle(el).transform; return t==='none'||/matrix\\(1, 0, 0, 1, 0, 0\\)/.test(t); })()`),
  await ev(`getComputedStyle(document.querySelector('.hero__bg')).transform`));

/* ---------------------------------------- reveals fire further down the page */
await go('/');
const deep = await ev('document.documentElement.scrollHeight');
for (let y = 0; y < deep; y += 700) { await ev(`window.scrollTo(0, ${y})`); await sleep(120); }
await sleep(1200);
check('every reveal on the page fired',
  await ev(`[...document.querySelectorAll('.reveal')].every(el => el.classList.contains('is-in'))`),
  `${await ev(`[...document.querySelectorAll('.reveal')].filter(el=>!el.classList.contains('is-in')).length`)} still hidden`);
check('nothing is left invisible',
  await ev(`[...document.querySelectorAll('.reveal, .carousel__rail > *, .splitw__word')]
             .every(el => +getComputedStyle(el).opacity > 0.9)`));

/* ------------------------------------------------- mobile: no smooth-scroll hijack */
await go('/', { width: 390, mobile: true });
check('mobile: no horizontal overflow',
  await ev('document.documentElement.scrollWidth') <= 390,
  `scrollWidth ${await ev('document.documentElement.scrollWidth')}`);
check('mobile: content visible',
  await ev(`[...document.querySelectorAll('.hero__inner > *')]
             .every(el => +getComputedStyle(el).opacity > 0.9)`));
// Assert the thing we actually control: SmoothScroll registers its instance
// globally, so an absent instance means native scrolling was left alone.
check('mobile: smooth scroll not engaged (native scrolling kept)',
  await ev(`globalThis.__tecbroLenis == null`),
  `instance: ${await ev('typeof globalThis.__tecbroLenis')}`);

console.log('\n---');
const failed = results.filter(r => !r.pass);
console.log(`${results.length - failed.length}/${results.length} motion checks passed`);
if (failed.length) { console.log('FAILED:'); failed.forEach(f => console.log('  - ' + f.name)); }

ws.close(); proc.kill(); process.exit(failed.length ? 1 : 0);
