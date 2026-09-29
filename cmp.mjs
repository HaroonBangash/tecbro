/**
 * Compares the WordPress template (v7) with the Next.js rebuild (v8).
 *
 * Both sites carry the same copy, so elements are matched by their rendered
 * text and their computed styles compared. Also dumps section order/heights and
 * writes aligned screenshots.
 *
 *   node cmp.mjs <v7path> <v8path> <width> <label>
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const [p7 = '/', p8 = '/', W = '1440', LABEL = 'home'] = process.argv.slice(2);
const V7 = 'http://127.0.0.1:8090';
const V8 = 'http://127.0.0.1:3000';

const profile = `${process.env.TEMP}/cmp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
// port 0 makes Chrome pick a free port and write it into the profile directory,
// so we always attach to OUR instance instead of an orphan from an earlier run
const proc = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-prefers-reduced-motion',
   '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const { readFileSync } = await import('node:fs');
let endpoint = null;
for (let i = 0; i < 80; i++) {
  try {
    const line = readFileSync(`${profile}/DevToolsActivePort`, 'utf8').split(String.fromCharCode(10));
    if (line[0] && line[1]) { endpoint = `http://127.0.0.1:${line[0].trim()}`; break; }
  } catch {}
  await sleep(250);
}
if (!endpoint) { console.error('Chrome never reported a debugging port'); process.exit(1); }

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
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.result?.exceptionDetails) return { error: JSON.stringify(r.result.exceptionDetails).slice(0, 400) };
  return r.result?.result?.value;
};

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });

const FINGERPRINT = `(() => {
  const norm = s => s.replace(/\\s+/g, ' ').trim().toLowerCase();
  const out = {};
  const px = v => Math.round(parseFloat(v) || 0);

  for (const el of document.querySelectorAll('h1,h2,h3,h4,h5,h6,p,span,a,button,li,div,strong,b')) {
    // only elements whose own text is their entire content
    if (el.children.length) continue;
    const text = norm(el.textContent || '');
    if (text.length < 3 || text.length > 90) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
    const key = text;
    if (out[key]) continue;                        // first occurrence wins
    out[key] = {
      tag: el.tagName.toLowerCase(),
      ff: (() => {
        const f = (cs.fontFamily || '').split(',')[0].replace(/["']/g, '');
        if (/^__|^display$/.test(f) || f === 'Mona') return 'narrow';
        if (/^Mona Sans/.test(f)) return 'sans';
        return f;
      })(),
      fs: px(cs.fontSize),
      fw: cs.fontWeight,
      lh: px(cs.lineHeight),
      ls: cs.letterSpacing === 'normal' ? 0 : Math.round(parseFloat(cs.letterSpacing) * 100) / 100,
      tt: cs.textTransform,
      color: cs.color,
      w: Math.round(r.width),
      x: Math.round(r.left),
    };
  }
  return JSON.stringify(out);
})()`;

const SECTIONS = `(() => {
  const out = [];
  const seen = new Set();
  const walk = el => {
    for (const child of el.children) {
      const r = child.getBoundingClientRect();
      const cs = getComputedStyle(child);
      if (cs.display === 'none') continue;
      // a "section" is a full-width block taller than 120px
      if (r.height > 120 && r.width > window.innerWidth * 0.85) {
        const text = (child.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 46);
        const key = Math.round(r.top) + '|' + Math.round(r.height);
        if (!seen.has(key) && text) {
          seen.add(key);
          out.push({ top: Math.round(r.top + window.scrollY), h: Math.round(r.height), bg: cs.backgroundColor, text });
        }
        walk(child);
      }
    }
  };
  walk(document.body);
  return JSON.stringify(out.slice(0, 60));
})()`;

async function grab(origin, path, name) {
  await send('Emulation.setDeviceMetricsOverride', { width: +W, height: 1000, deviceScaleFactor: 1, mobile: +W < 700 });
  const nav = await send('Page.navigate', { url: origin + path });
  console.log('  navigate ->', JSON.stringify(nav.result || nav).slice(0, 220));
  // poll until the document is actually there: a fixed sleep proved unreliable
  for (let i = 0; i < 60; i++) {
    const state = await ev('document.readyState + "|" + document.body?.children.length');
    if (typeof state === 'string' && state.startsWith('complete') && +state.split('|')[1] > 0) break;
    await sleep(400);
  }
  await sleep(2200);
  await ev(`window.scrollTo(0, document.body.scrollHeight); window.scrollTo(0,0);`);
  await sleep(1200);
  const rawFp = await ev(FINGERPRINT);
  if (typeof rawFp !== 'string') { console.log('FINGERPRINT failed for', origin + path, JSON.stringify(rawFp).slice(0,300)); }
  const fp = typeof rawFp === 'string' ? JSON.parse(rawFp) : {};
  const rawSec = await ev(SECTIONS);
  if (typeof rawSec !== 'string') { console.log('SECTIONS failed:', JSON.stringify(rawSec).slice(0,300)); }
  const sections = typeof rawSec === 'string' ? JSON.parse(rawSec) : [];
  console.log('  title:', await ev('document.title'), ' bodyChildren:', await ev('document.body.children.length'), ' innerW:', await ev('window.innerWidth'));
  const metrics = await send('Page.getLayoutMetrics');
  const height = Math.ceil(metrics.result.cssContentSize.height);
  await send('Emulation.setDeviceMetricsOverride', { width: +W, height, deviceScaleFactor: 1, mobile: +W < 700 });
  await sleep(900);
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync(name, Buffer.from(shot.result.data, 'base64'));
  return { fp, sections, height };
}

const a = await grab(V7, p7, `cmp-${LABEL}-${W}-wp.png`);
const b = await grab(V8, p8, `cmp-${LABEL}-${W}-next.png`);

console.log(`\n=== ${LABEL} @ ${W}px ===`);
console.log(`page height   wordpress ${a.height}   next ${b.height}   diff ${b.height - a.height}`);

const shared = Object.keys(a.fp).filter(k => b.fp[k]);
console.log(`matched texts ${shared.length} of ${Object.keys(a.fp).length} (wp) / ${Object.keys(b.fp).length} (next)`);

const FIELDS = ['ff', 'fs', 'fw', 'lh', 'ls', 'tt', 'color'];
const diffs = [];
for (const key of shared) {
  const x = a.fp[key], y = b.fp[key];
  const bad = FIELDS.filter(f => String(x[f]) !== String(y[f]));
  if (bad.length) diffs.push({ key, bad, wp: x, next: y });
}

console.log(`\n--- style differences (${diffs.length} of ${shared.length} matched) ---`);
for (const d of diffs.slice(0, 40)) {
  const parts = d.bad.map(f => `${f}: ${d.wp[f]} -> ${d.next[f]}`).join('   ');
  console.log(`"${d.key.slice(0, 44)}"\n    ${parts}`);
}

const counts = {};
for (const d of diffs) for (const f of d.bad) counts[f] = (counts[f] || 0) + 1;
console.log('\n--- differing properties, by frequency ---');
console.log(Object.entries(counts).sort((p, q) => q[1] - p[1]).map(([f, n]) => `${f}:${n}`).join('  '));

console.log('\n--- wordpress sections ---');
for (const s of a.sections.slice(0, 26)) console.log(`  y${String(s.top).padStart(6)} h${String(s.h).padStart(5)}  ${s.text}`);
console.log('\n--- next sections ---');
for (const s of b.sections.slice(0, 26)) console.log(`  y${String(s.top).padStart(6)} h${String(s.h).padStart(5)}  ${s.text}`);

const onlyWp = Object.keys(a.fp).filter(k => !b.fp[k]).slice(0, 25);
const onlyNext = Object.keys(b.fp).filter(k => !a.fp[k]).slice(0, 25);
console.log(`\n--- text only on wordpress (${Object.keys(a.fp).filter(k => !b.fp[k]).length}) ---`);
console.log(onlyWp.map(t => '  ' + t.slice(0, 70)).join('\n'));
console.log(`\n--- text only on next (${Object.keys(b.fp).filter(k => !a.fp[k]).length}) ---`);
console.log(onlyNext.map(t => '  ' + t.slice(0, 70)).join('\n'));

ws.close(); proc.kill(); process.exit(0);
