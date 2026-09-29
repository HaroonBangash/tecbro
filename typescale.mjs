/**
 * Reads the WordPress template's real type scale at every breakpoint, so the
 * Next rebuild can reproduce it exactly instead of approximating with vw clamps.
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const ORIGIN = process.env.ORIGIN || 'http://127.0.0.1:8090';
const PATHS = (process.env.PATHS || '/').split(',');
const WIDTHS = [1600, 1440, 1360, 1200, 1100, 1024, 900, 768, 600, 390];

const profile = `${process.env.TEMP}/ts-${Date.now()}`;
const proc = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-prefers-reduced-motion',
   '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let endpoint = null;
for (let i = 0; i < 80; i++) {
  try {
    const l = readFileSync(`${profile}/DevToolsActivePort`, 'utf8').split(String.fromCharCode(10));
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
const ev = async expr => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result?.result?.value;

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });

/** The elements whose type defines the template. */
const TARGETS = `{
  body:        'body',
  navLink:     '.elementor-element-2878746 .menu-item > a, .peakzy-nav-menu a',
  toolLabel:   '.peakzy-header-group .title, .peakzy-search .search-title',
  announce:    '.peakzy-text-carousel .title, .peakzy-text-carousel p',
  heroEyebrow: '.elementor-element-57e12c9 h2, .elementor-element-57e12c9 .elementor-heading-title',
  heroSub:     '.elementor-element-ae868a6 p',
  heroWord:    '.elementor-element-6e67af1 .elementor-heading-title',
  eyebrow:     '.elementor-element-85ed1e3 p',
  h2:          '.elementor-element-6638270 .elementor-heading-title',
  cardTitle:   '.product-inner .woocommerce-loop-product__title a, .product-inner h2 a',
  cardCat:     '.product-inner .product-cat a, .product-inner .posted_in a',
  cardPrice:   '.product-inner .price',
  btn:         '.peakzy-button .button-text, .elementor-button-text',
  marquee:     '.peakzy-slide-scrolling .title span, .scrolling-item span',
  iconTitle:   '.elementor-icon-box-title',
  iconDesc:    '.elementor-icon-box-description',
  postTitle:   '.post-grid .entry-title a, .post-style-2 .entry-title a',
  footLink:    '.peakzy-listitem .title, .elementor-widget-peakzy-listitem a',
  footHead:    '.elementor-element-6684ab6 .elementor-heading-title'
}`;

const PROBE = `(() => {
  const targets = ${TARGETS};
  const px = v => Math.round((parseFloat(v) || 0) * 100) / 100;
  const out = {};
  for (const [name, sel] of Object.entries(targets)) {
    const el = document.querySelector(sel);
    if (!el) { out[name] = null; continue; }
    const cs = getComputedStyle(el);
    out[name] = {
      fs: px(cs.fontSize),
      fw: cs.fontWeight,
      lh: cs.lineHeight === 'normal' ? 'normal' : px(cs.lineHeight),
      ls: cs.letterSpacing === 'normal' ? 0 : px(cs.letterSpacing),
      tt: cs.textTransform,
      color: cs.color,
      ff: (cs.fontFamily || '').split(',')[0].replace(/["']/g, ''),
    };
  }
  out._container = (() => {
    const w = document.querySelector('.elementor-section-boxed > .elementor-container, .e-con-boxed > .e-con-inner, .elementor-widget-container');
    return w ? Math.round(w.getBoundingClientRect().width) : null;
  })();
  return JSON.stringify(out);
})()`;

const rows = {};
for (const path of PATHS) {
  for (const w of WIDTHS) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 768 });
    await send('Page.navigate', { url: ORIGIN + path });
    for (let i = 0; i < 50; i++) {
      const s = await ev('document.readyState + "|" + (document.body ? document.body.children.length : 0)');
      if (typeof s === 'string' && s.startsWith('complete') && +s.split('|')[1] > 0) break;
      await sleep(400);
    }
    await sleep(1400);
    const raw = await ev(PROBE);
    if (typeof raw !== 'string') { console.log(`  probe failed at ${w}`); continue; }
    rows[w] = JSON.parse(raw);
  }
  break;    // the homepage carries every element we need
}

const names = Object.keys(rows[WIDTHS[0]] || {}).filter(n => n !== '_container');
for (const name of names) {
  const line = WIDTHS.map(w => {
    const v = rows[w]?.[name];
    return v ? `${w}:${v.fs}/${v.fw}` : `${w}:-`;
  }).join('  ');
  const sample = WIDTHS.map(w => rows[w]?.[name]).find(Boolean);
  console.log(`\n${name}`);
  console.log(`  ${line}`);
  if (sample) console.log(`  lh ${sample.lh}  ls ${sample.ls}  tt ${sample.tt}  color ${sample.color}  ff ${sample.ff}`);
}

console.log('\ncontainer widths:', WIDTHS.map(w => `${w}:${rows[w]?._container}`).join('  '));

ws.close(); proc.kill(); process.exit(0);
