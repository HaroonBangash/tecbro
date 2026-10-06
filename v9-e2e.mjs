// End-to-end check of the v8 storefront and admin, in a real browser.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:3000';
const port = 9500 + Math.floor(Math.random() * 200);
const proc = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${port}`,
   `--user-data-dir=${process.env.TEMP}/v8e2e-${port}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let ws;
for (let i = 0; i < 40; i++) {
  try {
    const l = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    const p = l.find(t => t.type === 'page');
    if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; }
  } catch {}
  await sleep(250);
}
await new Promise(r => ws.addEventListener('open', r));

let id = 0; const pend = new Map(); let errors = [];
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') {
    errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errors.push(m.params.args.map(a => a.value || a.description).join(' '));
  }
});
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const go = async (path, wait = 2600) => { await send('Page.navigate', { url: BASE + path }); await sleep(wait); };

/**
 * Poll until a selector exists, up to `ms`.
 *
 * A fixed sleep after navigating races anything that renders only once an async
 * check has resolved -- the admin login form waits on a session lookup, so on a
 * loaded machine 3s was sometimes not enough and the run failed for no reason.
 */
const waitFor = async (selector, ms = 15000) => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await ev(`!!document.querySelector(${JSON.stringify(selector)})`)) return true;
    await sleep(250);
  }
  return false;
};
const shot = async name => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(name, Buffer.from(r.result.data, 'base64'));
};

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });

const results = [];
const check = (name, pass, detail = '') => {
  results.push([pass ? 'PASS' : 'FAIL', name, detail]);
};

/* ---------------------------------------------------------- storefront */
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

await go('/');
// The hero is a campaign slider now; the wordmark is one campaign inside it.
check('home renders the hero campaigns',
  await ev(`document.querySelectorAll('.hero-slider .hslide').length >= 4`),
  `${await ev(`document.querySelectorAll('.hero-slider .hslide').length`)} campaigns`);
check('home shows products', (await ev(`document.querySelectorAll('.pcard').length`)) > 0,
      `${await ev(`document.querySelectorAll('.pcard').length`)} cards`);
check('home has no JS errors', errors.length === 0, errors[0] || '');

errors = [];
await go('/shop');
// The shop paginates at 12, matching the template, so page one shows 12 of 17
// and the toolbar states the total.
const shopCount = await ev(`document.querySelectorAll('.pcard').length`);
check('shop page one lists 12 products', shopCount === 12, `${shopCount} shown`);
const shopTotal = await ev(`document.body.textContent.match(/of (\\d+) results/)?.[1]`);
check('shop reports 17 results in total', shopTotal === '17', `reported ${shopTotal}`);

await go('/shop?sort=price-asc');
const firstPrice = await ev(`document.querySelector('.pcard__price')?.textContent`);
check('shop sorting works', firstPrice?.includes('8.00'), `first = ${firstPrice}`);

await go('/category/gloves');
const gloveCount = await ev(`document.querySelectorAll('.pcard').length`);
check('category filters', gloveCount === 4, `${gloveCount} gloves`);

/* ------------------------------------------------------ product + cart */
errors = [];
await go('/product/chill-bloc-coveralls-with-hood', 3000);
check('pdp renders', await ev(`!!document.querySelector('.pdp')`));

const sizeCount = await ev(`document.querySelectorAll('.swatches .swatch').length`);
check('pdp shows 9 sizes', sizeCount === 9, `${sizeCount} swatches`);

const sizeOrder = await ev(`JSON.stringify([...document.querySelectorAll('.swatch')].map(b=>b.textContent.trim()))`);
check('sizes in wearing order', sizeOrder === '["XS","S","M","L","XL","2XL","3XL","4XL","5XL"]', sizeOrder);

// add-to-cart without choosing a size must be refused
await ev(`[...document.querySelectorAll('button')].find(b=>/Add to basket/i.test(b.textContent))?.click()`);
await sleep(600);
check('blocks add without a size', await ev(`!!document.querySelector('.pdp__stock--out')`),
      await ev(`document.querySelector('.pdp__stock--out')?.textContent || ''`));

// now pick a size and add
await ev(`[...document.querySelectorAll('.swatch')].find(b=>b.textContent.trim()==='L')?.click()`);
await sleep(400);
const shownPrice = await ev(`document.querySelector('.pdp__price')?.textContent`);
check('price updates for the variant', shownPrice === '$310.00', shownPrice);

await ev(`[...document.querySelectorAll('button')].find(b=>/Add to basket/i.test(b.textContent))?.click()`);
await sleep(1500);
// Adding opens the cart drawer -- that is the confirmation now, in place of
// the old corner toast, so assert the thing the customer actually sees.
check('cart drawer confirms add', await ev(`!!document.querySelector('.cdraw.is-open')`));
check('drawer shows the added line',
  await ev(`document.querySelectorAll('.cdraw.is-open .cdraw__line').length`) >= 1,
  `${await ev(`document.querySelectorAll('.cdraw.is-open .cdraw__line').length`)} lines`);
const badge = await ev(`document.querySelector('.masthead__count')?.textContent`);
check('cart badge shows 1', badge === '1', `badge = ${badge}`);

await go('/cart', 3000);
await shot('v8-cart.png');
/* Read the basket rather than naming a figure. The totals moved when the
   shop's sale went live and would move again on the next price change; what
   has to hold is that the rows agree with each other and with the server. */
const num = t => Number(String(t || '').replace(/[^0-9.]/g, '')) || 0;
/* The rows come back raw and are flattened here, not in the page: an escape
   written inside a template literal that is itself inside a template literal
   is read by the outer one, so the regex arrives at the browser broken. */
const sumRows = async () => {
  const raw = await ev(`JSON.stringify(
    [...document.querySelectorAll('.summary__row')].map(r => r.innerText))`);
  return JSON.parse(raw || '[]').map(t => String(t).split('\n').join(' ').trim());
};
const pick = (list, label) => {
  const r = list.find(x => x.toLowerCase().startsWith(label));
  return r ? Number((r.match(/[\d,.]+/g) || ['0']).pop().replace(/,/g, '')) : 0;
};

const sum1 = await sumRows();
const cartTotal = await ev(`document.querySelector('.summary__row--total span:last-child')?.textContent`);
console.log(`    basket: ${sum1.join('  |  ')}`);
check('the basket adds up', Math.abs((pick(sum1, 'subtotal') - pick(sum1, 'bundle saving') - pick(sum1, 'sale')) - num(cartTotal)) < 0.02,
  `${pick(sum1, 'subtotal')} − discounts = ${num(cartTotal)}`);
check('a discount is applied to a product in the sale',
  pick(sum1, 'sale') > 0 || pick(sum1, 'bundle saving') > 0, sum1.join(' | '));

// quantity control re-prices from the server
await ev(`[...document.querySelectorAll('.qty button')].pop()?.click()`);
await sleep(1600);
const cartTotal2 = await ev(`document.querySelector('.summary__row--total span:last-child')?.textContent`);
check('quantity re-prices server side',
  Math.abs(num(cartTotal2) - num(cartTotal) * 2) < 0.02,
  `${cartTotal} x2 -> ${cartTotal2}`);

/* --------------------------------------------------------------- checkout */
errors = [];
await go('/checkout', 3000);
await ev(`(() => {
  const set = (name, value) => {
    const el = document.querySelector('[name="' + name + '"]');
    if (!el) return;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  set('firstName','Dana'); set('lastName','Reyes'); set('email','dana@example.com');
  set('address1','12 Cold Store Way'); set('city','Brooklyn'); set('postcode','11201');
})()`);
await sleep(400);
await ev(`document.querySelector('button[type="submit"]')?.click()`);
await sleep(3500);
const orderUrl = await ev(`location.pathname`);
check('checkout places the order', /^\/order\/TB/.test(orderUrl), orderUrl);
await shot('v8-order.png');
const orderTotal = await ev(`document.querySelector('.summary__row--total span:last-child')?.textContent`);
check('the order charges what the basket quoted',
  Math.abs(num(orderTotal) - num(cartTotal2)) < 0.02, `${cartTotal2} -> ${orderTotal}`);
const reference = await ev(`document.querySelector('.order-done__ref')?.textContent`);
check('order has a reference', /^TB/.test(reference || ''), reference);
check('cart emptied after order', await ev(`!document.querySelector('.masthead__count')`));

/* ----------------------------------------------------------------- admin */
errors = [];
// Clear cookies first. If a session from earlier in the run is still valid,
// /admin renders the dashboard and the login form never appears -- which
// looked like a flaky timeout but was really a state difference.
await send('Network.clearBrowserCookies');
await go('/admin', 1200);
check('admin shows a login', await waitFor('.adm-login'));

await ev(`(() => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  const [email, pw] = document.querySelectorAll('.adm-login input');
  setter.call(email, 'admin@tecbro.co'); email.dispatchEvent(new Event('input', {bubbles:true}));
  setter.call(pw, 'tecbro123');          pw.dispatchEvent(new Event('input', {bubbles:true}));
})()`);
await sleep(300);
await ev(`document.querySelector('.adm-login button[type="submit"]')?.click()`);
await sleep(2600);
check('admin login works', await ev(`!!document.querySelector('.adm__side')`));
await shot('v8-admin.png');

const dashOrders = await ev(`(() => {
  const card = [...document.querySelectorAll('.adm-card')].find(c => /Orders/i.test(c.textContent));
  return card ? parseInt(card.querySelector('b').textContent, 10) : -1;
})()`);
check('dashboard counts the orders', dashOrders >= 1, `${dashOrders} orders`);

await go('/admin/products', 3000);
const rows = await ev(`document.querySelectorAll('.adm-table tbody tr').length`);
check('admin lists 17 products', rows === 17, `${rows} rows`);

await go('/admin/orders', 3000);
const orderRows = await ev(`document.querySelectorAll('.adm-table tbody tr').length`);
check('admin lists the order', orderRows >= 1, `${orderRows} rows`);

await go('/admin/content', 2600);
check('content editor loads', (await ev(`document.querySelectorAll('.adm-panel').length`)) >= 5);

check('admin has no JS errors', errors.length === 0, errors[0] || '');

/* ---------------------------------------------------------------- mobile */
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
errors = [];
for (const path of ['/', '/shop', '/product/chill-bloc-coveralls-with-hood', '/cart', '/about', '/faq', '/contact', '/journal']) {
  await go(path, 2600);
  const w = await ev(`document.documentElement.scrollWidth`);
  check(`mobile 390px: ${path}`, w <= 391, `scrollWidth ${w}`);
}
await go('/', 2600);
await ev(`document.querySelector('.masthead__burger')?.click()`);
await sleep(900);
check('mobile menu opens', await ev(`!!document.querySelector('.drawer.is-open')`));
await shot('v8-mobile-menu.png');
check('mobile has no JS errors', errors.length === 0, errors[0] || '');

/* ---------------------------------------------------------------- report */
const failed = results.filter(r => r[0] === 'FAIL');
for (const [status, name, detail] of results) {
  console.log(`${status}  ${name}${detail ? `  — ${detail}` : ''}`);
}
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);

ws.close(); proc.kill();
process.exit(failed.length ? 1 : 0);
