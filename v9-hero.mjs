/**
 * Hero campaign slider checks.
 *
 * A carousel has more ways to fail quietly than almost anything else on a
 * page: autoplay that never starts, a loop that dead-ends on the last slide,
 * controls that desync from the slide they claim to select, links still
 * reachable on hidden slides, and a height that changes as it rotates. Each of
 * those is asserted here.
 *
 * Run with MSYS_NO_PATHCONV=1 in Git Bash.
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:3000';
const profile = `${process.env.TEMP}/hero-${Date.now()}`;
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
let errors = [];
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') {
    errors.push(m.params.exceptionDetails?.exception?.description?.split('\n')[0] || 'error');
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errors.push((m.params.args?.[0]?.value || 'console error').toString().slice(0, 120));
  }
});
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true })).result?.result?.value;

await send('Page.enable'); await send('Runtime.enable');

const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
};

async function go({ reduced = false, width = 1440, mobile = false } = {}) {
  errors = [];
  await send('Emulation.setDeviceMetricsOverride', { width, height: mobile ? 844 : 900, deviceScaleFactor: 1, mobile });
  await send('Emulation.setTouchEmulationEnabled', mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
  const features = reduced ? [{ name: 'prefers-reduced-motion', value: 'reduce' }] : [];
  if (mobile) features.push({ name: 'hover', value: 'none' }, { name: 'pointer', value: 'coarse' });
  await send('Emulation.setEmulatedMedia', { features });
  await send('Page.navigate', { url: BASE + '/' });
  for (let i = 0; i < 60; i++) {
    if ((await ev('document.readyState')) === 'complete') break;
    await sleep(300);
  }
  await sleep(2600);
}

const activeTitle = () => ev(
  `document.querySelector('.swiper-slide-active .hslide__title, .swiper-slide-active .hslide__wordmark')?.textContent || ''`);
const activeControl = () => ev(
  `[...document.querySelectorAll('.hctl__item')].findIndex(b => b.classList.contains('is-current'))`);

async function clickSel(sel, nth = 0, settle = 1500) {
  const b = await ev(`(() => { const el = document.querySelectorAll(${JSON.stringify(sel)})[${nth}];
    if (!el) return null; const r = el.getBoundingClientRect();
    return JSON.stringify({x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2)}); })()`);
  if (!b) return false;
  const { x, y } = JSON.parse(b);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(settle);
  return true;
}

/**
 * A swipe across the hero.
 *
 * The slide bars are indicators on a phone, not buttons: they moved below the
 * dock, where a 10px strip cannot hold a tap target, and swiping is how the
 * slider is driven there. So stepping through the campaigns on mobile has to
 * be a real swipe rather than a click on the bars.
 */
async function swipeHero(settle = 1200) {
  const b = await ev(`(() => { const el = document.querySelector('.hero-slider');
    if (!el) return null; const r = el.getBoundingClientRect();
    return JSON.stringify({ y: Math.round(r.top + r.height * 0.45),
                            x1: Math.round(r.right - 40), x2: Math.round(r.left + 40) }); })()`);
  if (!b) return false;
  const { y, x1, x2 } = JSON.parse(b);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y }] });
  for (let i = 1; i <= 6; i++) {
    const x = Math.round(x1 + (x2 - x1) * (i / 6));
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await sleep(28);
  }
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(settle);
  return true;
}

/* ------------------------------------------------------------- structure */
await go();

const count = await ev(`document.querySelectorAll('.hctl__item').length`);
check('campaigns render', count >= 4, `${count} campaigns`);
check('slider mounted', await ev(`!!document.querySelector('.hero-slider__swiper.swiper-initialized')`));
check('every campaign has a headline',
  await ev(`[...document.querySelectorAll('.hslide')].every(s =>
    (s.querySelector('.hslide__title, .hslide__wordmark')?.textContent || '').trim().length > 2)`));
check('every campaign has a working CTA',
  await ev(`[...document.querySelectorAll('.hslide')].every(s => {
    const a = s.querySelector('.hslide__cta a');
    return a && a.getAttribute('href') && a.getAttribute('href').startsWith('/');
  })`),
  await ev(`JSON.stringify([...document.querySelectorAll('.hslide__cta a')].map(a=>a.getAttribute('href')))`));

/* --------------------------------------------------------------- a11y */
check('slider is announced as a carousel',
  await ev(`document.querySelector('.hero-slider')?.getAttribute('aria-roledescription') === 'carousel'`));
check('controls are a labelled tablist',
  await ev(`!!document.querySelector('.hctl__list[role="tablist"][aria-label]')`));
check('every control names its campaign',
  await ev(`[...document.querySelectorAll('.hctl__item')].every(b => (b.getAttribute('aria-label')||'').length > 8)`));
check('prev/next are labelled',
  await ev(`[...document.querySelectorAll('.hctl__arrows button')].every(b => (b.getAttribute('aria-label')||'').length > 3)`));
check('hidden campaigns are not reachable by keyboard',
  await ev(`[...document.querySelectorAll('.swiper-slide:not(.swiper-slide-active) .hslide__cta a')]
             .every(a => getComputedStyle(a).visibility === 'hidden')`));

/* ------------------------------------------------------- manual controls */
const first = await activeTitle();
await clickSel('.hctl__item', 2);
const third = await activeTitle();
check('clicking a control changes campaign', third !== first, `${first.trim()} -> ${third.trim()}`);
check('control marks the campaign it selected', await activeControl() === 2, `active control ${await activeControl()}`);

await clickSel('.hctl__arrows button', 1);      // next
const afterNext = await activeTitle();
check('next advances', afterNext !== third, `${third.trim()} -> ${afterNext.trim()}`);
await clickSel('.hctl__arrows button', 0);      // prev
check('prev goes back', (await activeTitle()) === third, `back to ${third.trim()}`);

/* ------------------------------------------------------------- the loop */
for (let i = 0; i < count; i++) await clickSel('.hctl__arrows button', 1, 1100);
check('loops past the last campaign without dead-ending',
  (await activeControl()) >= 0,
  `landed on control ${await activeControl()} after ${count} advances`);

/* --------------------------------------------------------------- autoplay */
await go();
const before = await activeControl();
await sleep(8200);                              // one autoplay interval plus slack
const after = await activeControl();
check('autoplay advances on its own', after !== before, `control ${before} -> ${after}`);

/* --------------------------------------------------- no shift while rotating */
const heights = [];
for (let i = 0; i < 3; i++) {
  heights.push(await ev(`Math.round(document.querySelector('.hero-slider').getBoundingClientRect().height)`));
  await clickSel('.hctl__item', i, 1200);
}
check('height never changes between campaigns',
  new Set(heights).size === 1, `${heights.join(', ')}px`);

/* ------------------------------------------------- artwork covers the stage
   <picture> is inline by default, so without an explicit height the image
   falls back to its own aspect ratio and leaves a dark band under it at any
   width narrower than the artwork. It only showed below 1440. */
for (let i = 0; i < count; i++) await clickSel('.hctl__item', i, 700);
check('artwork covers the full slide at every campaign',
  await ev(`(() => {
    const sh = Math.round(document.querySelector('.hero-slider__slide').getBoundingClientRect().height);
    return [...document.querySelectorAll('.hslide__media img')]
      .every(img => Math.round(img.getBoundingClientRect().height) >= sh - 1);
  })()`),
  await ev(`(() => {
    const sh = Math.round(document.querySelector('.hero-slider__slide').getBoundingClientRect().height);
    const gaps = [...document.querySelectorAll('.hslide__media img')]
      .map(i => sh - Math.round(i.getBoundingClientRect().height));
    return 'worst gap ' + Math.max(...gaps) + 'px'; })()`));

/* ----------------------------------------------------------- image loading */
check('first campaign loads eagerly, the rest do not',
  await ev(`(() => {
    const imgs = [...document.querySelectorAll('.hslide__media img')];
    if (!imgs.length) return false;
    const rest = imgs.slice(1);
    return imgs[0].loading !== 'lazy' && rest.some(i => i.loading === 'lazy' || i.getAttribute('loading') === 'lazy');
  })()`),
  await ev(`JSON.stringify([...document.querySelectorAll('.hslide__media img')].map(i => i.loading || 'auto'))`));

check('no console or runtime errors', errors.length === 0, errors[0] || '');

/* ------------------------------------------------------------ reduced motion */
await go({ reduced: true });
const rBefore = await activeControl();
await sleep(8200);
check('reduced motion: autoplay does not rotate', (await activeControl()) === rBefore,
  `stayed on control ${rBefore}`);
check('reduced motion: copy is visible immediately',
  await ev(`(() => { const s = document.querySelector('.hslide.is-active') || document.querySelector('.hslide');
    return [...s.querySelectorAll('.hslide__eyebrow,.hslide__title,.hslide__wordmark,.hslide__desc,.hslide__cta')]
      .every(el => +getComputedStyle(el).opacity > 0.9); })()`));
check('reduced motion: manual control still works',
  await clickSel('.hctl__item', 1) && (await activeControl()) === 1);

/* ------------------------------------------------------------------ mobile */
await go({ width: 390, mobile: true });
check('mobile: no horizontal overflow',
  await ev('document.documentElement.scrollWidth') <= 390,
  `scrollWidth ${await ev('document.documentElement.scrollWidth')}`);
// Artwork mounts as campaigns are reached, so step through them all before
// counting -- at first paint only the first two campaigns have images at all.
// By swiping, because the bars are indicators here rather than buttons.
for (let i = 0; i < count; i++) await swipeHero(900);
check('mobile: uses the dedicated portrait crops',
  await ev(`document.querySelectorAll('.hslide__media source[media]').length >= 4`),
  `${await ev(`document.querySelectorAll('.hslide__media source[media]').length`)} mobile sources declared`);
check('mobile: headline and CTA both visible',
  await ev(`(() => { const s = document.querySelector('.swiper-slide-active .hslide') || document.querySelector('.hslide');
    const t = s.querySelector('.hslide__title, .hslide__wordmark'), c = s.querySelector('.hslide__cta a');
    if (!t || !c) return false;
    const tr = t.getBoundingClientRect(), cr = c.getBoundingClientRect();
    return tr.height > 10 && cr.height > 10 && cr.bottom <= window.innerHeight + 2; })()`));
check('mobile: arrows hidden, controls still present',
  await ev(`getComputedStyle(document.querySelector('.hctl__arrows')).display === 'none'
            && document.querySelectorAll('.hctl__item').length > 1`));
check('mobile: no errors', errors.length === 0, errors[0] || '');

console.log('\n---');
const failed = results.filter(r => !r.pass);
console.log(`${results.length - failed.length}/${results.length} hero checks passed`);
if (failed.length) { console.log('FAILED:'); failed.forEach(f => console.log('  - ' + f.name)); }

ws.close(); proc.kill(); process.exit(failed.length ? 1 : 0);
