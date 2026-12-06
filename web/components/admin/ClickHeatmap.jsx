'use client';

/**
 * "Where people click": our own click heatmap, drawn over the live shop page
 * as a computer, tablet or phone shows it (Dec 2026). Clarity's own heatmaps
 * cannot be shown inside the admin -- Microsoft offers no API for them and its
 * site refuses to open in a frame -- so the shop records clicks itself
 * (components/ClickMap.jsx -> server/src/clickmap.js).
 *
 * The page opens in a frame at the screen width the visitors had. Each click
 * was stored against the element clicked (a CSS path) and the spot inside it,
 * so the dots are placed on that element as it lays out now, and follow it
 * when the frame is scrolled. Clicks on things not showing right now -- another
 * slide of the slideshow, an open menu, a pop-up -- are listed, not drawn (the
 * map is redrawn every 1.5s, so a slide's clicks appear when it comes round). The frame is for looking:
 * clicks in it are stopped, and the shop counts nothing inside a frame.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../lib/admin';
import { fmt } from './Charts';

const DEVICES = [
  { id: 'desktop', label: 'Computer', min: 1280, max: 1536, fallback: 1366, height: 620 },
  { id: 'tablet', label: 'Tablet', min: 768, max: 1023, fallback: 820, height: 660 },
  { id: 'mobile', label: 'Phone', min: 360, max: 430, fallback: 390, height: 720 },
];

/* light to dark, one warm family: pale yellow, amber, orange, red, deep red */
const STOPS = [[0, '#fff3b0'], [0.25, '#fcd34d'], [0.5, '#f59e0b'], [0.72, '#ea580c'], [0.88, '#c2261c'], [1, '#7a1410']];
const RAMP_CSS = `linear-gradient(90deg, ${STOPS.map(([p, c]) => `${c} ${p * 100}%`).join(', ')})`;

function makeLut() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 1;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 0);
  for (const [p, col] of STOPS) grad.addColorStop(p, col);
  g.fillStyle = grad; g.fillRect(0, 0, 256, 1);
  return g.getImageData(0, 0, 256, 1).data;
}
function makeStamp(r) {
  const c = document.createElement('canvas');
  c.width = c.height = r * 2;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, r * 2, r * 2);
  return c;
}

/** a name for an element with no words: from its tag */
function kindOf(selector) {
  const last = selector.split('>').pop() || '';
  const tag = last.startsWith('#') ? '' : last.split(':')[0];
  return { a: 'A link', button: 'A button', img: 'A picture', picture: 'A picture', input: 'A form field', select: 'A drop-down', label: 'A form label', video: 'The video', svg: 'An icon', path: 'An icon' }[tag]
    || 'Text or picture (not a button)';
}

export default function ClickHeatmap({ from, to }) {
  const [pages, setPages] = useState(null);
  const [path, setPath] = useState('');
  const [device, setDevice] = useState('desktop');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [stageW, setStageW] = useState(900);
  const [tip, setTip] = useState(null);
  const [missing, setMissing] = useState({ n: 0, set: new Set() });
  const [loaded, setLoaded] = useState(false);
  const stage = useRef(null);
  const frame = useRef(null);
  const live = useRef({});   // what the frame's drawing needs between renders

  /* the pages with clicks in these dates */
  useEffect(() => {
    setPages(null); setError('');
    api.clickPages(from, to).then(r => {
      setPages(r);
      setPath(p => (r.pages.some(x => x.path === p) ? p : r.pages[0]?.path || ''));
    }).catch(err => setError(err.message));
  }, [from, to]);

  /* the clicks on the chosen page and screen */
  useEffect(() => {
    if (!path) { setData(null); return; }
    let stop = false;
    api.clicks(path, device, from, to).then(r => { if (!stop) setData(r); }).catch(err => !stop && setError(err.message));
    return () => { stop = true; };
  }, [path, device, from, to]);

  /* the room there is for the frame */
  useEffect(() => {
    const el = stage.current?.parentElement;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setStageW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [pages]);

  const dev = DEVICES.find(d => d.id === device);
  const frameW = data?.width ? Math.min(dev.max, Math.max(dev.min, data.width)) : dev.fallback;
  const scale = Math.min(1, stageW / frameW);
  const viewH = dev.height;

  /* ------------------------------------------------ drawing in the frame */
  const draw = useCallback(() => {
    const L = live.current;
    const win = frame.current?.contentWindow;
    const doc = win?.document;
    if (!doc?.body || !L.canvas || !L.data) return;
    const W = win.innerWidth, H = win.innerHeight;
    const cv = L.canvas;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; L.shadow.width = W; L.shadow.height = H; }
    const ctx = cv.getContext('2d'), sh = L.shadow.getContext('2d', { willReadFrequently: true });

    // where each clicked element is right now
    const rects = new Map();
    let gone = 0; const goneSet = new Set();
    for (const e of L.data.elements) {
      let el = L.found.get(e.s);
      if (el === undefined || (el && !el.isConnected)) {
        try { el = doc.querySelector(e.s); } catch { el = null; }
        L.found.set(e.s, el);
      }
      const r = el?.getBoundingClientRect();
      if (r && r.width && r.height && (el.checkVisibility ? el.checkVisibility() : true)) rects.set(e.s, r);
      else { gone += e.n; goneSet.add(e.s); }
    }
    L.rects = rects;
    if (gone !== L.gone) { L.gone = gone; L.setMissing({ n: gone, set: goneSet }); }

    sh.clearRect(0, 0, W, H);
    const R = L.radius;
    for (const p of L.data.spots) {
      const r = rects.get(p.s);
      if (!r) continue;
      const x = r.left + p.ox * r.width, y = r.top + p.oy * r.height;
      if (x < -R || y < -R || x > W + R || y > H + R) continue;
      sh.globalAlpha = Math.min(1, Math.max(0.14, p.n / L.top));
      sh.drawImage(L.stamp, x - R, y - R);
    }
    const img = sh.getImageData(0, 0, W, H);
    const px = img.data, lut = L.lut;
    for (let i = 3; i < px.length; i += 4) {
      const a = px[i];
      if (!a) continue;
      const j = a * 4;
      px[i - 3] = lut[j]; px[i - 2] = lut[j + 1]; px[i - 1] = lut[j + 2];
      px[i] = Math.min(255, 70 + a * 1.4);
    }
    sh.putImageData(img, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(29, 22, 17, .45)';   // dim the page, so the heat shows on any colour
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(L.shadow, 0, 0);

    // the element under the pointer, outlined
    const hov = L.hover && rects.get(L.hover);
    Object.assign(L.ring.style, hov
      ? { display: 'block', left: `${hov.left - 3}px`, top: `${hov.top - 3}px`, width: `${hov.width + 6}px`, height: `${hov.height + 6}px` }
      : { display: 'none' });
  }, []);

  const schedule = useCallback(() => {
    const L = live.current;
    if (L.raf) return;
    L.raf = requestAnimationFrame(() => { L.raf = 0; draw(); });
  }, [draw]);

  /* the frame's page has loaded: lay the canvas over it and stop its clicks */
  const onLoad = useCallback(() => {
    const win = frame.current?.contentWindow;
    const doc = win?.document;
    if (!doc?.body) return;
    const L = live.current;
    const style = doc.createElement('style');
    style.textContent = 'html{scroll-behavior:auto!important}';
    doc.head.appendChild(style);
    L.canvas = doc.createElement('canvas');
    L.canvas.setAttribute('aria-hidden', 'true');
    Object.assign(L.canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '2147483646' });
    L.ring = doc.createElement('div');
    Object.assign(L.ring.style, { position: 'fixed', display: 'none', pointerEvents: 'none', zIndex: '2147483647', border: '2px solid #fff', borderRadius: '8px', boxShadow: '0 0 0 2px #1d1611' });
    doc.documentElement.append(L.canvas, L.ring);
    L.shadow = doc.createElement('canvas');
    L.found = new Map();

    const stopIt = e => { e.preventDefault(); e.stopPropagation(); };
    for (const t of ['click', 'submit', 'auxclick', 'dblclick']) win.addEventListener(t, stopIt, true);
    win.addEventListener('scroll', schedule, { passive: true });
    win.addEventListener('resize', schedule);
    win.addEventListener('mousemove', e => {
      let best = null, area = Infinity;
      for (const [s, r] of L.rects || []) {
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom && r.width * r.height < area) { best = s; area = r.width * r.height; }
      }
      if (best !== L.hover) { L.hover = best; schedule(); }
      L.setTip(best ? { s: best, x: e.clientX, y: e.clientY } : null);
    });
    win.addEventListener('mouseleave', () => { L.hover = null; L.setTip(null); schedule(); });
    new win.MutationObserver(() => { L.found = new Map(); schedule(); }).observe(doc.body, { childList: true, subtree: true });
    setLoaded(true);
    schedule();
  }, [schedule]);

  /* new figures: into the drawing, and redraw while the page settles (pictures arriving) */
  useEffect(() => {
    const L = live.current;
    L.setTip = setTip; L.setMissing = setMissing;
    L.lut = L.lut || makeLut();
    L.radius = device === 'mobile' ? 20 : 26;
    L.stamp = makeStamp(L.radius);
    L.data = data;
    L.gone = -1;
    const ns = (data?.spots || []).map(s => s.n).sort((a, b) => a - b);
    L.top = Math.max(1, ns[Math.floor(ns.length * 0.92)] || 1);
    schedule();
    const t = setInterval(schedule, 1500);
    return () => clearInterval(t);
  }, [data, device, schedule]);

  /* a new page or screen: the frame loads afresh */
  useEffect(() => { setLoaded(false); live.current.canvas = null; live.current.rects = null; }, [path, device, frameW]);

  const byS = useMemo(() => new Map((data?.elements || []).map(e => [e.s, e])), [data]);
  const total = data?.total || 0;
  const top = (data?.elements || []).slice(0, 14);
  const page = pages?.pages.find(p => p.path === path);
  const nameOf = e => e.label || kindOf(e.s);

  function locate(s) {
    const L = live.current;
    const el = L.found?.get(s);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    L.hover = s; schedule();
    setTimeout(() => { if (L.hover === s) { L.hover = null; schedule(); } }, 2200);
  }

  const tipEl = tip && byS.get(tip.s);

  return (
    <section className="an-section" aria-labelledby="hm-heading">
      <div className="an-section__head">
        <div>
          <h2 id="hm-heading">Where people click <span>Click heatmap</span></h2>
          <p className="adm-muted">Your live pages, with every click visitors made in these dates. Scroll inside the page to see all of it; point at a hot spot for its figures.</p>
        </div>
      </div>

      {error && <div className="notice notice--error" role="alert" style={{ marginBottom: 14 }}>{error}</div>}
      {!pages ? <p className="adm-muted">Loading…</p> : !pages.pages.length ? (
        <div className="adm-panel"><p className="an-empty">
          {pages.everCollected
            ? 'No clicks in these dates. Pick a longer period above.'
            : 'Collecting started now. The first clicks show here within minutes of people using the shop; a useful picture needs a few days of visitors.'}
        </p></div>
      ) : (
        <>
          <div className="hm-bar">
            <label className="hm-page">
              <span className="sr-only">Page</span>
              <select className="adm-select" value={path} onChange={e => setPath(e.target.value)}>
                {pages.pages.map(p => <option key={p.path} value={p.path}>{p.name} — {fmt.count(p.total)} clicks</option>)}
              </select>
            </label>
            <div className="an-tabs" role="tablist" aria-label="Screen">
              {DEVICES.map(d => (
                <button key={d.id} type="button" role="tab" aria-selected={device === d.id} onClick={() => setDevice(d.id)}>
                  {d.label} <span className="hm-n">{fmt.count(page?.[d.id] || 0)}</span>
                </button>
              ))}
            </div>
            <div className="hm-legend" aria-hidden="true"><span>Fewer clicks</span><i style={{ background: RAMP_CSS }} /><span>More</span></div>
          </div>

          <div className="hm-body">
            <div className="hm-stagewrap">
              <div ref={stage} className={`hm-stage hm-stage--${device}`} style={{ width: frameW * scale, height: viewH }}>
                <iframe key={`${path}|${device}|${frameW}`} ref={frame} src={path} title={`${page?.name || path} as a ${dev.label.toLowerCase()} shows it, with its clicks`}
                        onLoad={onLoad} tabIndex={-1}
                        style={{ width: frameW, height: viewH / scale, transform: `scale(${scale})` }} />
                {!loaded && <div className="hm-loading">Loading the page…</div>}
                {tipEl && (
                  <div className="an-tip an-tip--float hm-tip" role="status"
                       style={{ left: Math.max(4, Math.min(tip.x * scale - 90, frameW * scale - 184)), top: Math.max(4, tip.y * scale - 78) }}>
                    <span>{nameOf(tipEl)}</span>
                    <b>{fmt.count(tipEl.n)} {tipEl.n === 1 ? 'click' : 'clicks'}</b>
                    <span>{fmt.share(tipEl.n / (total || 1))} of this page&rsquo;s clicks</span>
                  </div>
                )}
              </div>
              <p className="adm-muted an-footnote">
                {fmt.count(total)} clicks on a {dev.label.toLowerCase()}{data?.width ? `, shown ${frameW}px wide like most of these visitors' screens` : ''}.
                The page is shown as it is today; clicks in it are switched off.
              </p>
            </div>

            <aside className="hm-list" aria-label="Most clicked">
              <h3>Most clicked</h3>
              {!top.length ? <p className="an-empty">No clicks on a {dev.label.toLowerCase()} for this page in these dates.</p> : (
                <ol>
                  {top.map(e => {
                    const off = missing.set.has(e.s);
                    return (
                      <li key={e.s}>
                        <button type="button" onClick={() => locate(e.s)} disabled={off} title={off ? 'Not showing on the page right now: another slide of the slideshow, a closed menu or a pop-up' : 'Show it on the page'}>
                          <span className="hm-list__name">{nameOf(e)}{off && <small> · not showing now</small>}</span>
                          <span className="hm-list__bar"><i style={{ width: `${(e.n / top[0].n) * 100}%` }} /></span>
                          <b>{fmt.count(e.n)}</b><small>{fmt.share(e.n / (total || 1))}</small>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
              {missing.n > 0 && (
                <p className="adm-muted an-footnote">{fmt.count(missing.n)} clicks are on things not showing on the page right now (another slide of the slideshow, an open menu, a pop-up, the basket drawer), so they are listed but not drawn. Slideshow clicks appear as each slide comes round.</p>
              )}
            </aside>
          </div>
        </>
      )}
    </section>
  );
}
