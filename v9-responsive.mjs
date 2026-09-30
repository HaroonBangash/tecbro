/**
 * Responsive sweep across the breakpoints that matter for this site.
 *
 * Checks the failures that are easy to ship without noticing: horizontal
 * overflow, elements poking past the viewport, text too small to read, and
 * JavaScript errors that only appear at one size. Runs the small widths with
 * touch emulation and coarse-pointer media, because a narrow desktop window
 * and a real phone are not the same thing -- a control hidden behind
 * `(hover: hover)` passes the first and fails the second.
 *
 * Run with MSYS_NO_PATHCONV=1 in Git Bash.
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:3000';

const WIDTHS = [
  { w: 1440, label: 'desktop 1440', mobile: false },
  { w: 1280, label: 'desktop 1280', mobile: false },
  { w: 1024, label: 'tablet 1024', mobile: true },
  { w: 768, label: 'tablet 768', mobile: true },
  { w: 390, label: 'phone 390', mobile: true },
  { w: 360, label: 'phone 360', mobile: true },
];

const PAGES = ['/', '/shop', '/product/chill-bloc-boreal-jacket', '/cart',
               '/journal', '/about', '/contact', '/wishlist', '/compare'];

const profile = `${process.env.TEMP}/resp-${Date.now()}`;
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
});
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true })).result?.result?.value;

await send('Page.enable'); await send('Runtime.enable');

/** Anything sticking out past the right edge, and the smallest text on screen. */
const PROBE = `(() => {
  const vw = document.documentElement.clientWidth;
  const over = [];
  let smallest = 99;
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (r.right > vw + 1) {
      const cs = getComputedStyle(el);
      // fixed/sticky bars parked off-screen are intentional, not overflow
      if (cs.position === 'fixed' && (cs.visibility === 'hidden' || cs.transform !== 'none')) continue;
      over.push((el.tagName.toLowerCase()) + '.' +
        (el.className || '').toString().trim().split(/\\s+/).slice(0,2).join('.') +
        ' R' + Math.round(r.right));
    }
    const t = el.textContent;
    if (t && t.trim().length > 2 && el.children.length === 0) {
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs && fs < smallest) smallest = fs;
    }
  }
  return JSON.stringify({
    scrollWidth: document.documentElement.scrollWidth,
    over: [...new Set(over)].slice(0, 5),
    smallest,
  });
})()`;

const results = [];
let failures = 0;

for (const { w, label, mobile } of WIDTHS) {
  await send('Emulation.setDeviceMetricsOverride',
    { width: w, height: 900, deviceScaleFactor: 1, mobile });
  // maxTouchPoints must be 1-16; 0 makes CDP reject the call and touch stays on
  await send('Emulation.setTouchEmulationEnabled',
    mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
  await send('Emulation.setEmulatedMedia', {
    features: mobile ? [{ name: 'hover', value: 'none' }, { name: 'pointer', value: 'coarse' }] : [],
  });

  console.log(`\n${'='.repeat(70)}\n${label}\n${'='.repeat(70)}`);

  for (const path of PAGES) {
    errors = [];
    await send('Page.navigate', { url: BASE + path });
    for (let i = 0; i < 60; i++) {
      if ((await ev('document.readyState')) === 'complete') break;
      await sleep(300);
    }
    await sleep(900);
    // walk the page so lazy content and reveals settle
    const h = await ev('document.documentElement.scrollHeight');
    for (let y = 0; y < Math.min(h, 9000); y += 900) { await ev(`window.scrollTo(0, ${y})`); await sleep(90); }
    await ev('window.scrollTo(0, 0)');
    await sleep(500);

    const d = JSON.parse((await ev(PROBE)) || '{}');
    const overflow = d.scrollWidth > w + 1;
    const tiny = d.smallest < 11 && d.smallest < 99;
    const bad = overflow || tiny || errors.length;
    if (bad) failures++;

    results.push({ label, path, bad });
    const flags = [
      overflow ? `OVERFLOW ${d.scrollWidth}` : '',
      tiny ? `TEXT ${d.smallest}px` : '',
      errors.length ? `JS ${errors[0].slice(0, 46)}` : '',
    ].filter(Boolean).join('  ');
    console.log(`  ${bad ? 'FAIL' : 'ok  '}  ${path.padEnd(38)} ${flags}`);
    if (overflow && d.over.length) d.over.forEach(o => console.log(`          ${o}`));
  }
}

console.log(`\n---\n${results.length - failures}/${results.length} page/width combinations clean`);
ws.close(); proc.kill(); process.exit(failures ? 1 : 0);
