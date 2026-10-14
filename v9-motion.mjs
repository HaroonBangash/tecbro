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
  // maxTouchPoints must be 1-16; sending 0 makes CDP reject the whole command,
  // so touch stayed enabled from the previous page and every desktop run after
  // a mobile one silently reported a coarse pointer.
  await send('Emulation.setTouchEmulationEnabled',
    mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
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

// The hero is the campaign slider now, covered in full by v9-hero.mjs. What
// belongs here is that its copy arrives staggered and ends up visible.
check('hero campaign copy is visible',
  await ev(`(() => { const s = document.querySelector('.hslide.is-active') || document.querySelector('.hslide');
    if (!s) return false;
    return [...s.querySelectorAll('.hslide__eyebrow,.hslide__title,.hslide__wordmark,.hslide__desc,.hslide__cta')]
      .every(el => +getComputedStyle(el).opacity > 0.9); })()`));

check('hero campaign copy is staggered',
  await ev(`(() => { const s = document.querySelector('.hslide.is-active') || document.querySelector('.hslide');
    const d = [...s.querySelectorAll('.hslide__eyebrow,.hslide__title,.hslide__wordmark,.hslide__desc,.hslide__cta')]
      .map(el => getComputedStyle(el).transitionDelay);
    return new Set(d).size > 1; })()`),
  await ev(`(() => { const s = document.querySelector('.hslide.is-active') || document.querySelector('.hslide');
    return [...s.querySelectorAll('.hslide__eyebrow,.hslide__title,.hslide__desc,.hslide__cta')]
      .map(el => getComputedStyle(el).transitionDelay).join(','); })()`));

// Parallax moved off the hero (the slider owns its own image motion) onto the
// page banners, which are the largest image on the collection pages.
await go('/about');   // /shop's banner is the glow trial now, which has no photograph to move
const p0 = await ev(`(() => { const el = document.querySelector('.page-head__bg');
  return el ? getComputedStyle(el).transform : 'none'; })()`);
await scrollTo(420);
const p1 = await ev(`(() => { const el = document.querySelector('.page-head__bg');
  return el ? getComputedStyle(el).transform : 'none'; })()`);
check('page banner parallaxes on scroll', p0 !== p1, `${p0} -> ${p1}`);
await scrollTo(0);

// back to the homepage: the checks below are about the homepage
await go('/');

/* -------------------------------------------------------- split headings */
check('section headings split into words',
  await ev(`document.querySelectorAll('.splitw__word').length`) > 3,
  `${await ev(`document.querySelectorAll('.splitw__word').length`)} word spans`);

check('split heading keeps its text accessible',
  await ev(`(() => { const el=document.querySelector('.splitw');
    return !!el && (el.getAttribute('aria-label')||'').length > 3; })()`),
  await ev(`document.querySelector('.splitw')?.getAttribute('aria-label')`));

/* ------------------------------------------------------ staggered grid
   Scroll to it rather than to a fixed offset: sections get inserted above it
   (the category showcase did exactly that), and a hardcoded scroll position
   then stops reaching it, which reads as the reveal being broken.

   The target has moved twice: first the carousel rail, then the bundle grid.
   The bundle section left the homepage for the product page (it is a better
   recommendation next to a product than as four offers on the front), so the
   stagger is now checked on the reviews grid -- the Reveal that carries a
   stagger on this page. What is being tested is the stagger, not any one
   section, so following it is right; the check is only ever as good as the
   element it points at. */
await ev(`document.querySelector('.reviews__grid')?.scrollIntoView({ block: 'center' })`);
await sleep(1200);
check('review cards stagger in',
  await ev(`(() => {
    const rail = document.querySelector('.reviews__grid');
    if (!rail) return false;
    const d = [...rail.children].slice(0,4).map(el => getComputedStyle(el).transitionDelay);
    return new Set(d).size > 1;
  })()`));
check('review cards end up visible',
  await ev(`(() => {
    const rail = document.querySelector('.reviews__grid');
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
    const sel = ['.hero__inner > *', '.splitw__word', '.reviews__grid > *'];
    for (const s of sel) {
      for (const el of document.querySelectorAll(s)) {
        const d = getComputedStyle(el).transitionDuration;
        if (d && parseFloat(d) > 0.01) return false;
      }
    }
    return true;
  })()`));
await scrollTo(500);
await go('/shop', { reduced: true });
await scrollTo(400);
check('reduced motion: no parallax',
  await ev(`(() => { const el = document.querySelector('.page-head__bg');
    if (!el) return true; const t = getComputedStyle(el).transform;
    return t === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(t); })()`),
  await ev(`(() => { const el = document.querySelector('.page-head__bg');
    return el ? getComputedStyle(el).transform : 'absent'; })()`));

/* ---------------------------------------- reveals fire further down the page */
await go('/');
const deep = await ev('document.documentElement.scrollHeight');
for (let y = 0; y < deep; y += 700) { await ev(`window.scrollTo(0, ${y})`); await sleep(120); }
await sleep(1200);
check('every reveal on the page fired',
  await ev(`[...document.querySelectorAll('.reveal')].every(el => el.classList.contains('is-in'))`),
  `${await ev(`[...document.querySelectorAll('.reveal')].filter(el=>!el.classList.contains('is-in')).length`)} still hidden`);
check('nothing is left invisible',
  await ev(`[...document.querySelectorAll('.reveal, .reviews__grid > *, .splitw__word')]
             .every(el => +getComputedStyle(el).opacity > 0.9)`));

/* ------------------------------------ quick view dismisses rather than vanishes */
await go('/shop');
const clickAt = async (sel, nth = 0, settle = 700) => {
  await ev(`document.querySelectorAll(${JSON.stringify(sel)})[${nth}]?.scrollIntoView({block:'center'})`);
  await sleep(800);
  const b = await ev(`(() => { const el = document.querySelectorAll(${JSON.stringify(sel)})[${nth}];
    if (!el) return null; const r = el.getBoundingClientRect();
    return JSON.stringify({x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2)}); })()`);
  if (!b) return false;
  const { x, y } = JSON.parse(b);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 0 });
  await sleep(450);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(settle);
  return true;
};

await clickAt('.card-quickview', 1);
check('quick view opens', await ev(`!!document.querySelector('.qv__panel')`));

// close with no settle, so the exit window can actually be observed
const cb = await ev(`(() => { const el = document.querySelector('.qv__close');
  if (!el) return null; const r = el.getBoundingClientRect();
  return JSON.stringify({x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2)}); })()`);
if (cb) {
  const cp = JSON.parse(cb);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cp.x, y: cp.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cp.x, y: cp.y, button: 'left', clickCount: 1 });
  await sleep(80);
  const mid = await ev(`(() => { const el = document.querySelector('.qv__panel');
    return el ? +getComputedStyle(el).opacity : -1; })()`);
  check('quick view animates out instead of vanishing', mid > 0 && mid < 0.95, `opacity ${mid} mid-dismiss`);
  await sleep(900);
  check('quick view is removed once dismissed',
    await ev(`!document.querySelector('.qv__panel')`));
}

/* ------------------------------------------- gallery: swipe on touch, zoom on pointer */
await go('/product/chill-bloc-boreal-jacket', { width: 390, mobile: true });
check('touch gallery is swipeable',
  await ev(`!!document.querySelector('.gallery__swipe.swiper-initialized')`));
check('touch gallery hides the hover-zoom path',
  await ev(`(() => { const el = document.querySelector('.gallery__main');
    return !el || getComputedStyle(el).display === 'none'; })()`));

await go('/product/chill-bloc-boreal-jacket');
check('desktop keeps hover zoom, no swiper',
  await ev(`!document.querySelector('.gallery__swipe') && !!document.querySelector('.zoomer')`),
  `swiper=${await ev(`!!document.querySelector('.gallery__swipe')`)} ` +
  `zoomer=${await ev(`!!document.querySelector('.zoomer')`)} ` +
  `coarse=${await ev(`window.matchMedia('(pointer: coarse)').matches`)} ` +
  `mainDisplay=${await ev(`(()=>{const e=document.querySelector('.gallery__main');return e?getComputedStyle(e).display:'absent';})()`)}`);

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
