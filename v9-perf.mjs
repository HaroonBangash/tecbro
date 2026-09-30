/**
 * Load cost and Core Web Vitals, measured the same way every time.
 *
 * Animation libraries are easy to add and hard to notice the weight of, so
 * this exists to keep the pass honest: if a section reveal costs 300KB of
 * JavaScript, it shows up here rather than on someone's phone.
 *
 * CLS matters most for this work -- entrance animations that move layout
 * rather than paint are exactly how a "premium" pass wrecks a page's vitals.
 *
 * Run with MSYS_NO_PATHCONV=1 in Git Bash.
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:3000';
const PAGES = (process.env.PAGES || '/,/shop,/product/chill-bloc-boreal-jacket').split(',');

const profile = `${process.env.TEMP}/perf-${Date.now()}`;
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
let requests = 0, bytes = 0, jsBytes = 0;
// responseReceived usually reports encodedDataLength 0 -- the real figure only
// arrives with loadingFinished, which does not carry the mime type. So the
// type is remembered per request id and the size added when it lands.
const mimeById = new Map();
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Network.responseReceived') {
    requests++;
    mimeById.set(m.params.requestId, m.params.response?.mimeType || '');
  }
  if (m.method === 'Network.loadingFinished') {
    const n = m.params.encodedDataLength || 0;
    bytes += n;
    if (/javascript/.test(mimeById.get(m.params.requestId) || '')) jsBytes += n;
  }
});
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

/* Vitals are collected from PerformanceObserver rather than guessed at:
   LCP settles only after interaction or load, and CLS accumulates. */
const VITALS = `new Promise(resolve => {
  let lcp = 0, cls = 0;
  try {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) lcp = Math.max(lcp, e.startTime);
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  } catch {}
  setTimeout(() => {
    const n = performance.getEntriesByType('navigation')[0] || {};
    const paint = performance.getEntriesByType('paint')
      .find(p => p.name === 'first-contentful-paint');
    resolve(JSON.stringify({
      ttfb: Math.round(n.responseStart || 0),
      fcp: paint ? Math.round(paint.startTime) : 0,
      lcp: Math.round(lcp),
      cls: +cls.toFixed(4),
      dcl: Math.round(n.domContentLoadedEventEnd || 0),
    }));
  }, 3500);
})`;

console.log('page                        req    transfer       JS     TTFB      FCP      LCP      CLS');
console.log('-'.repeat(94));

let worstCls = 0;
for (const path of PAGES) {
  // first pass warms any cache, second is the one reported
  for (let pass = 0; pass < 2; pass++) {
    requests = 0; bytes = 0; jsBytes = 0; mimeById.clear();
    await send('Page.navigate', { url: BASE + path });
    for (let i = 0; i < 60; i++) {
      if ((await ev('document.readyState')) === 'complete') break;
      await sleep(300);
    }
    // scroll through so scroll-triggered work is included in CLS
    const h = await ev('document.documentElement.scrollHeight');
    for (let y = 0; y < Math.min(h, 9000); y += 900) { await ev(`window.scrollTo(0, ${y})`); await sleep(110); }
    await ev('window.scrollTo(0, 0)');

    if (pass === 1) {
      const v = JSON.parse((await ev(VITALS)) || '{}');
      worstCls = Math.max(worstCls, v.cls || 0);
      console.log(
        `${path.padEnd(26)} ${String(requests).padStart(4)}  ` +
        `${(bytes / 1024 / 1024).toFixed(2).padStart(7)} MB  ` +
        `${(jsBytes / 1024).toFixed(0).padStart(5)} KB  ` +
        `${String(v.ttfb).padStart(5)}ms  ${String(v.fcp).padStart(5)}ms  ` +
        `${String(v.lcp).padStart(5)}ms  ${String(v.cls).padStart(7)}`);
    }
  }
}

console.log('-'.repeat(94));
console.log(`worst CLS ${worstCls}  (Google's "good" threshold is 0.1; entrance animations that`);
console.log('move layout rather than paint are the usual way a motion pass breaks this)');

ws.close(); proc.kill();
process.exit(worstCls > 0.1 ? 1 : 0);
