/** Checks the new card actions, quick view, zoom, wishlist and compare. */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:3000';
const profile = `${process.env.TEMP}/feat-${Date.now()}`;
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
const ev = async expr => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

async function go(path) {
  await send('Page.navigate', { url: BASE + path });
  for (let i = 0; i < 50; i++) {
    const s = await ev('document.readyState + "|" + (document.querySelectorAll(".pcard, .pdp").length)');
    if (typeof s === 'string' && s.startsWith('complete')) break;
    await sleep(300);
  }
  await sleep(1800);
}

/** Move the real mouse pointer so :hover actually applies. */
async function hover(sel) {
  const box = await ev(`(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return JSON.stringify({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
  })()`);
  if (!box) return null;
  const { x, y } = JSON.parse(box);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 0 });
  await sleep(700);
  return { x, y };
}

async function click(sel) {
  const at = await hover(sel);
  if (!at) return false;
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button: 'left', clickCount: 1 });
  await sleep(900);
  return true;
}

const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
};

/* ---------------------------------------------------------------- shop */
await go('/shop');

check('cards render', await ev('document.querySelectorAll(".pcard").length') >= 3,
  `${await ev('document.querySelectorAll(".pcard").length')} cards`);
check('two action buttons per card',
  await ev('document.querySelector(".pcard .card-actions")?.children.length') === 2);
check('quick view button exists', !!(await ev('!!document.querySelector(".pcard .card-quickview")')));
check('swatch/CTA row exists', !!(await ev('!!document.querySelector(".pcard .pcard__bottom")')));
// the first card is a one-size product, so it correctly reads "Add to cart";
// the second has sizes and must read "Select options"
check('one-size product offers Add to cart',
  (await ev('document.querySelectorAll(".pcard .pcard__cta")[0]?.textContent') || '').includes('Add to cart'));
check('sized product offers Select options',
  (await ev('document.querySelectorAll(".pcard .pcard__cta")[1]?.textContent') || '').includes('Select options'));

// hidden before hover
const beforeBtn = await ev('getComputedStyle(document.querySelector(".pcard .card-actions__btn")).opacity');
const beforeQv = await ev('getComputedStyle(document.querySelector(".pcard .card-quickview")).opacity');
const beforeBot = await ev('getComputedStyle(document.querySelector(".pcard .pcard__bottom")).opacity');
check('actions hidden before hover', beforeBtn === '0', `opacity ${beforeBtn}`);
check('quick view hidden before hover', beforeQv === '0', `opacity ${beforeQv}`);
check('swatch row hidden before hover', beforeBot === '0', `opacity ${beforeBot}`);

await hover('.pcard .pcard__media');
const afterBtn = await ev('getComputedStyle(document.querySelector(".pcard .card-actions__btn")).opacity');
const afterQv = await ev('getComputedStyle(document.querySelector(".pcard .card-quickview")).opacity');
const afterBot = await ev('getComputedStyle(document.querySelector(".pcard .pcard__bottom")).opacity');
const afterTf = await ev('getComputedStyle(document.querySelector(".pcard .card-actions__btn")).transform');
check('actions revealed on hover', afterBtn === '1', `opacity ${afterBtn}`);
check('actions slid back to x=0', afterTf === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(afterTf), afterTf);
check('quick view revealed on hover', afterQv === '1', `opacity ${afterQv}`);
check('swatch row revealed on hover', afterBot === '1', `opacity ${afterBot}`);

// tooltip
await hover('.pcard .card-actions__btn');
const tipOpacity = await ev(`getComputedStyle(document.querySelector(".pcard .card-actions__btn"), "::after").opacity`);
const tipText = await ev(`getComputedStyle(document.querySelector(".pcard .card-actions__btn"), "::after").content`);
check('tooltip shows on button hover', tipOpacity === '1', `opacity ${tipOpacity} ${tipText}`);

/* ------------------------------------------------------- wishlist state */
await click('.pcard .card-actions__btn');
const stored = await ev('window.localStorage.getItem("tecbro.wishlist.v1")');
check('wishlist persisted', !!stored && JSON.parse(stored).length === 1, String(stored));
check('heart shows added state', !!(await ev('!!document.querySelector(".pcard .card-actions__btn.is-on")')));
// The wishlist left the desktop bar when it was cut back to search, basket and
// account. Its count lives in the phone dock now, which is where the check
// looks; the page itself is still at /wishlist.
check('the wishlist count is still shown somewhere',
  (await ev(`document.querySelector('.dock a[href="/wishlist"] .dock__count')?.textContent
             || document.querySelector('a[href="/wishlist"] .masthead__count')?.textContent`)) === '1');

/* ---------------------------------------------------------- compare bar */
await click('.pcard .card-actions__btn:nth-child(2)');
check('compare tray appeared', !!(await ev('!!document.querySelector(".cbar")')));
check('compare tray has the product',
  await ev('document.querySelectorAll(".cbar__items li:not(.cbar__slot)").length') === 1);

/* ------------------------------------------------------------ quick view */
await click('.shop-grid > :nth-child(2) .card-quickview');
check('quick view opened', !!(await ev('!!document.querySelector(".qv__panel")')));
check('quick view has a title',
  ((await ev('document.querySelector(".qv__title")?.textContent')) || '').length > 3,
  await ev('document.querySelector(".qv__title")?.textContent'));
check('quick view has size swatches',
  await ev('document.querySelectorAll(".qv__panel .swatch").length') > 1,
  `${await ev('document.querySelectorAll(".qv__panel .swatch").length')} swatches`);
check('quick view blocks page scroll', await ev('document.body.style.overflow') === 'hidden');
// escape closes
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await sleep(600);
check('escape closes quick view', !(await ev('!!document.querySelector(".qv__panel")')));

/* ---------------------------------------------------- product page zoom */
await go('/product/chill-bloc-boreal-jacket');
check('zoomer present', !!(await ev('!!document.querySelector(".zoomer")')));
/* Named rather than counted. The row was three actions and gained a fourth --
   the size chart, which only appears where the garment has a size run to look
   up -- and a bare count tells you the number changed without saying whether
   the right thing is there.
   Compare was taken off the product page on request, so it is checked for
   by its absence. */
check('the product action row carries its actions',
  await ev(`(() => {
    const t = [...document.querySelectorAll('.pdp__links .linkish')]
      .map(el => el.textContent.trim().toLowerCase());
    if (t.some(x => x.includes('compare'))) return false;
    // the size chart moved up beside the SIZE label, next to the sizes
    const chart = document.querySelector('.pdp__sizehead .pdp__chartlink');
    return !!chart && /size chart/i.test(chart.textContent)
      && ['ask a question', 'wishlist'].every(want => t.some(x => x.includes(want)));
  })()`),
  await ev(`JSON.stringify([...document.querySelectorAll('.pdp__links .linkish')].map(el => el.textContent.trim()))`));

const restTf = await ev('getComputedStyle(document.querySelector(".zoomer__layer")).transform');
await hover('.zoomer');
await sleep(800);
const zoomTf = await ev('getComputedStyle(document.querySelector(".zoomer__layer")).transform');
const zoomOrigin1 = await ev('document.querySelector(".zoomer__layer").style.transformOrigin');
check('image at rest is unscaled', restTf === 'none' || /matrix\(1, 0, 0, 1/.test(restTf), restTf);
check('image scales up on hover', /matrix\((1\.[6-9]|2)/.test(zoomTf), zoomTf);
check('zoom class applied', !!(await ev('!!document.querySelector(".zoomer.is-zooming")')));

// pan: move to a different corner and confirm the origin follows
const corner = await ev(`(() => {
  const r = document.querySelector('.zoomer').getBoundingClientRect();
  return JSON.stringify({ x: Math.round(r.left + r.width * 0.2), y: Math.round(r.top + r.height * 0.8) });
})()`);
const c = JSON.parse(corner);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x, y: c.y, buttons: 0 });
await sleep(400);
const zoomOrigin2 = await ev('document.querySelector(".zoomer__layer").style.transformOrigin');
check('pan follows the cursor', zoomOrigin1 !== zoomOrigin2, `${zoomOrigin1} -> ${zoomOrigin2}`);

// leave
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5, buttons: 0 });
await sleep(900);
const outTf = await ev('getComputedStyle(document.querySelector(".zoomer__layer")).transform');
check('zooms back out on leave', outTf === 'none' || /matrix\(1, 0, 0, 1/.test(outTf), outTf);

/* -------------------------------------------------------------- pages */
for (const [path, sel, label] of [
  ['/wishlist', '.pcard', 'wishlist page lists the saved product'],
  ['/compare', '.ctable', 'compare page renders the table'],
]) {
  await go(path);
  check(label, !!(await ev(`!!document.querySelector(${JSON.stringify(sel)})`)));
}
check('compare table has spec rows',
  await ev('document.querySelectorAll(".ctable tbody tr").length') > 4,
  `${await ev('document.querySelectorAll(".ctable tbody tr").length')} rows`);

/* ---------------------------------------------- new arrivals, as a rail
   The category showcase used to be checked here. It was taken off the page:
   four reportage photographs captioned with the same four category names
   Shop by category gives, which answered the same question twice. New
   Arrivals took its slot and became a rail, so that is what is checked. */
await go('/');
check('New Arrivals is the first section after the hero',
  await ev(`(() => {
    const hero = document.querySelector('.hero-slider');
    const rail = document.querySelector('.arrivals');
    const sbc = document.querySelector('.sbc');
    if (!hero || !rail || !sbc) return false;
    const y = el => el.getBoundingClientRect().top + window.scrollY;
    return hero.getBoundingClientRect().bottom + window.scrollY <= y(rail) && y(rail) < y(sbc);
  })()`));

check('the showcase it replaced is gone',
  await ev(`!document.querySelector('.catshow')`));

check('New Arrivals scrolls sideways rather than wrapping',
  await ev(`(() => {
    const g = document.querySelector('.arrivals__grid');
    if (!g) return false;
    const cs = getComputedStyle(g);
    // a flex row, or (since the cards share their lines) grid columns
    return (cs.display === 'flex' || (cs.display === 'grid' && cs.gridAutoFlow.startsWith('column'))) && /auto|scroll/.test(cs.overflowX)
           && g.scrollWidth > g.clientWidth + 4;
  })()`),
  await ev(`(() => { const g = document.querySelector('.arrivals__grid');
    return g ? getComputedStyle(g).display + ' ' + g.scrollWidth + '>' + g.clientWidth : 'missing'; })()`));

check('it snaps, so a card never stops half shown',
  await ev(`(() => { const g = document.querySelector('.arrivals__grid');
    return !!g && getComputedStyle(g).scrollSnapType.startsWith('x'); })()`));

check('the next card peeks, so it reads as scrollable',
  await ev(`(() => {
    const g = document.querySelector('.arrivals__grid');
    const c = g && g.firstElementChild;
    if (!c) return false;
    const n = g.clientWidth / c.getBoundingClientRect().width;
    return n > 3.6 && n < 5;      // about four and a bit in view on a desktop
  })()`),
  await ev(`(() => { const g = document.querySelector('.arrivals__grid');
    const c = g && g.firstElementChild;
    return c ? (g.clientWidth / c.getBoundingClientRect().width).toFixed(2) + ' in view' : 'n/a'; })()`));

/* ------------------------------------------- shop by category (section 3) */
await go('/');
// four now, laid out as quadrants: headwear came out of the row
check('shop-by-category renders four tiles',
  await ev(`document.querySelectorAll('.sbc .sbctile').length`) === 4,
  `${await ev(`document.querySelectorAll('.sbc .sbctile').length`)} tiles`);

check('every tile links into a real category',
  await ev(`[...document.querySelectorAll('.sbc .sbctile')]
    .every(a => /^[/]category[/][a-z-]+$/.test(a.getAttribute('href')))`),
  await ev(`JSON.stringify([...document.querySelectorAll('.sbc .sbctile')].map(a=>a.getAttribute('href')))`));

check('the label sits on the image, not under the card',
  await ev(`(() => {
    const tile = document.querySelector('.sbc .sbctile');
    const media = tile.querySelector('.sbctile__media');
    const label = tile.querySelector('.sbctile__label');
    if (!media || !label) return false;
    const m = media.getBoundingClientRect(), l = label.getBoundingClientRect();
    // the label's box must fall inside the image's box
    return l.top >= m.top - 1 && l.bottom <= m.bottom + 1;
  })()`));

check('labels are visible before any hover',
  await ev(`[...document.querySelectorAll('.sbc .sbctile__label')]
    .every(el => +getComputedStyle(el).opacity > 0.9 && el.textContent.trim().length > 2)`));

check('it carries no product metadata',
  await ev(`!/[$]\d/.test(document.querySelector('.sbc').textContent)`),
  'no prices in the section');

check('it sits under the reviews and above the promises',
  await ev(`(() => {
    const sbc = document.querySelector('.sbc');
    const reviews = document.querySelector('.reviews');
    const promises = document.querySelector('.promises');
    if (!sbc || !reviews || !promises) return false;
    const y = el => el.getBoundingClientRect().top + window.scrollY;
    return y(reviews) < y(sbc) && y(sbc) < y(promises);
  })()`));

/* ------------------------------------------------------------- mobile
   setDeviceMetricsOverride({mobile:true}) resizes the viewport but leaves the
   `hover` and `pointer` media features reporting a mouse, so every reveal still
   evaluates as hover-capable and reads back as opacity 0. That is exactly why a
   control hidden on phones slipped through. Emulate the real media features. */
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await send('Emulation.setEmulatedMedia', {
  features: [{ name: 'hover', value: 'none' }, { name: 'pointer', value: 'coarse' }],
});
await go('/shop');
check('no horizontal overflow at 390px',
  await ev('document.documentElement.scrollWidth') <= 390,
  `scrollWidth ${await ev('document.documentElement.scrollWidth')}`);

/* There is no hover on a phone, so all three controls must simply be present
   and visible. This is the case every check above misses, because they all
   depend on hovering -- which is how Quick View stayed hidden on mobile. */
for (const [sel, label] of [
  ['.card-quickview', 'quick view'],
  ['.card-actions__btn', 'wishlist/compare'],
  ['.pcard__bottom', 'swatch row'],
]) {
  const vis = await ev(`(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) return 'missing';
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (cs.display === 'none') return 'display:none';
    if (cs.visibility === 'hidden') return 'hidden';
    if (cs.opacity === '0') return 'opacity:0';
    if (r.width === 0 || r.height === 0) return 'zero-size';
    if (r.right > document.documentElement.clientWidth + 1) return 'overflows right';
    return 'visible';
  })()`);
  check(`${label} visible at 390px`, vis === 'visible', vis);
}

// the mobile block above is on /shop; the showcase is only on the homepage
await go('/');
// Four quadrants at every width now rather than a rail on phones: four tiles
// fit a phone two by two, and a rail hid half of them behind a swipe.
check('mobile: shop-by-category stays a two-by-two',
  await ev(`(() => { const g = document.querySelector('.sbc__grid');
    if (!g) return false;
    const cols = getComputedStyle(g).gridTemplateColumns.split(' ').length;
    const rows = new Set([...g.querySelectorAll('.sbctile')]
      .map(t => Math.round(t.getBoundingClientRect().top))).size;
    return cols === 2 && rows === 2 && g.scrollWidth <= g.clientWidth + 2; })()`),
  await ev(`getComputedStyle(document.querySelector('.sbc__grid')).gridTemplateColumns`));

check('mobile: tile labels stay readable',
  await ev(`(() => { const l = document.querySelector('.sbc .sbctile__label');
    return !!l && parseFloat(getComputedStyle(l).fontSize) >= 12; })()`));

/* Shop by category is a row of four on a desktop, like Shop by job, and the
   four-quadrant square on a phone. The showcase rail that used to be checked
   here no longer exists. */
check('mobile: the category tiles are a 2x2 square, not a rail',
  await ev(`(() => { const g = document.querySelector('.sbc__grid');
    if (!g) return false;
    const cs = getComputedStyle(g);
    return cs.display === 'grid'
        && cs.gridTemplateColumns.split(' ').length === 2
        && g.scrollWidth <= g.clientWidth + 4; })()`),
  await ev(`(() => { const g = document.querySelector('.sbc__grid');
    return g ? getComputedStyle(g).gridTemplateColumns : 'missing'; })()`));

check('mobile: all four tiles are there',
  await ev(`document.querySelectorAll('.sbc__grid .sbctile').length === 4`),
  `${await ev(`document.querySelectorAll('.sbc__grid .sbctile').length`)} tiles`);

check('mobile: New Arrivals is still a rail',
  await ev(`(() => { const g = document.querySelector('.arrivals__grid');
    if (!g) return false;
    const cs = getComputedStyle(g);
    return (cs.display === 'flex' || (cs.display === 'grid' && cs.gridAutoFlow.startsWith('column'))) && g.scrollWidth > g.clientWidth + 4; })()`));

const errs = await ev('(window.__errs || []).length');
console.log('\n---');
const failed = results.filter(r => !r.pass);
console.log(`${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) { console.log('FAILED:'); failed.forEach(f => console.log('  - ' + f.name + (f.detail ? ' :: ' + f.detail : ''))); }

ws.close(); proc.kill(); process.exit(failed.length ? 1 : 0);
