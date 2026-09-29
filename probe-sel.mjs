/** Reads computed styles for a list of CSS selectors on any page. */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const ORIGIN = process.env.ORIGIN || 'http://127.0.0.1:8090';
const PATH = process.env.PAGE || '/';
const WIDTH = +(process.env.WIDTH || 1440);

const SELECTORS = {
  cardTitle:    '.product-caption .woocommerce-loop-product__title a',
  cardPrice:    '.product-caption .price',
  cardPriceAmt: '.product-caption .price .woocommerce-Price-amount',
  cardCat:      '.product-caption .product-cat, .product-caption .posted_in, .product-caption .category a',
  announce:     '.elementor-textcarousel-item-wrapper .title',
  announceP:    '.elementor-textcarousel-item-wrapper p',
  heroBtn:      '.elementor-element-4ecf4a8 a.elementor-button',
  footPhone:    '.elementor-element-ee268fd a, .elementor-element-ee268fd .elementor-heading-title',
  footHead:     '.elementor-element-6684ab6 .elementor-heading-title',
  pageH1:       '.page-title, .breadcrumb-title, .elementor-widget-peakzy-woocommerce-breadcrumb .title',
  crumb:        '.peakzy-breadcrumb a, .woocommerce-breadcrumb a',
  pdpTitle:     '.product_title',
  pdpPrice:     '.summary .price',
  pdpLabel:     '.variations .label, .variations th',
  swatch:       '.variable-items-wrapper li, .variations li',
  tabLink:      '.wc-tabs li a, .woocommerce-tabs .tabs a',
  specsQuote:   '.peakzy-testimonials .content',
  specsName:    '.peakzy-testimonials .name',
  catTileLabel: '.peakzy-product-categories .title, .peakzy-product-categories .categories-name',
};

const profile = `${process.env.TEMP}/ps-${Date.now()}`;
const proc = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=0',
   `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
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
await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 900, deviceScaleFactor: 1, mobile: WIDTH < 768 });
await send('Page.navigate', { url: ORIGIN + PATH });
for (let i = 0; i < 50; i++) {
  const s = await ev('document.readyState + "|" + (document.body ? document.body.children.length : 0)');
  if (typeof s === 'string' && s.startsWith('complete') && +s.split('|')[1] > 0) break;
  await sleep(400);
}
await sleep(2000);

const expr = `(() => {
  const sels = ${JSON.stringify(SELECTORS)};
  const px = v => Math.round((parseFloat(v)||0)*100)/100;
  const out = {};
  for (const [name, sel] of Object.entries(sels)) {
    let el = null;
    try { el = document.querySelector(sel); } catch {}
    if (!el) { out[name] = null; continue; }
    const cs = getComputedStyle(el);
    out[name] = [
      px(cs.fontSize), cs.fontWeight,
      cs.lineHeight === 'normal' ? 'n' : px(cs.lineHeight),
      cs.letterSpacing === 'normal' ? 0 : px(cs.letterSpacing),
      cs.textTransform, cs.color,
      (cs.fontFamily||'').split(',')[0].replace(/["']/g,''),
      (el.textContent||'').replace(/\\s+/g,' ').trim().slice(0, 28),
    ];
  }
  return JSON.stringify(out);
})()`;

const raw = await ev(expr);
const data = typeof raw === 'string' ? JSON.parse(raw) : {};
console.log(`\n${PATH} @ ${WIDTH}px    [fs, fw, lh, ls, tt, color, family, sample]`);
for (const [k, v] of Object.entries(data)) {
  console.log(`  ${k.padEnd(13)} ${v ? JSON.stringify(v) : '—'}`);
}

ws.close(); proc.kill(); process.exit(0);
