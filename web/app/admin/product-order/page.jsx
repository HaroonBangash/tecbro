'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../../lib/admin';
import { imageUrl } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';

/**
 * Product order (Dec 2026): the order products appear in on each listing
 * page, set by hand -- first is top left, then along the row, row by row.
 *
 * Saved as the `shop.order` content block, one list of product slugs per page
 * (`shop`, `sale`, `category:<slug>`); the API follows it under "Default
 * sorting" (server/src/routes/public.js, listingOrder). A product added later
 * goes after the listed ones until it is placed here. "Automatic order" takes
 * a page's list away: new arrivals first, then A-Z.
 *
 * Each page opens in the order customers see right now (the public API,
 * asked exactly as the page asks), so what is arranged here is what shows.
 */

const KEY = 'shop.order';
const COLS = [[4, 'Computer (4 per row)'], [3, 'Laptop / tablet (3 per row)'], [2, 'Phone (2 per row)']];

const same = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);
const moveIn = (list, from, to) => {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, x);
  return next;
};

export default function AdminProductOrder() {
  const [cats, setCats] = useState(null);
  const [saved, setSaved] = useState(null);         // shop.order as stored
  const [page, setPage] = useState('arrivals');
  const [arrDirty, setArrDirty] = useState(false);  // the New Arrivals tab has unsaved changes
  const [live, setLive] = useState({});             // page -> products in the customers' order
  const [drafts, setDrafts] = useState({});         // page -> slugs, while unsaved
  const [cols, setCols] = useState(4);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [flashNode, say] = useFlash();

  useEffect(() => {
    Promise.all([api.categories(), api.content()])
      .then(([c, content]) => { setCats(c || []); setSaved(content?.[KEY] || {}); })
      .catch(err => setError(err.message));
  }, []);

  const pages = useMemo(() => [
    { key: 'arrivals', label: 'Homepage: New Arrivals', href: '/' },
    { key: 'shop', label: 'Shop (all products)', href: '/shop' },
    { key: 'sale', label: 'Sale', href: '/shop?sale=1' },
    ...(cats || []).map(c => ({ key: `category:${c.slug}`, label: c.name, href: `/category/${c.slug}`, category: c.slug })),
  ], [cats]);
  const current = pages.find(p => p.key === page) || pages[0];

  /* the page's products, in the order a customer sees them now */
  const loadLive = useCallback(async p => {
    const q = new URLSearchParams({ sort: 'new', order: p.key, ...(p.category ? { category: p.category } : {}) });
    const res = await fetch(`/api/products?${q}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Could not load the products (${res.status})`);
    let items = (await res.json()).items || [];
    if (p.key === 'sale') items = items.filter(x => x.salePercent > 0);
    setLive(l => ({ ...l, [p.key]: items }));
  }, []);

  useEffect(() => {
    if (current && current.key !== 'arrivals' && !live[current.key]) loadLive(current).catch(err => setError(err.message));
  }, [current?.key, live, loadLive]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* leaving with changes not saved */
  const dirtyKeys = Object.keys(drafts).filter(k => !same(drafts[k], (live[k] || []).map(p => p.slug)));
  useEffect(() => {
    if (!dirtyKeys.length) return;
    const warn = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirtyKeys.length]);

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!cats || !saved) return <p className="adm-muted">Loading…</p>;

  const products = live[current.key];
  const bySlug = new Map((products || []).map(p => [p.slug, p]));
  const order = drafts[current.key] || (products || []).map(p => p.slug);
  const shown = order.map(s => bySlug.get(s)).filter(Boolean);
  const isDirty = dirtyKeys.includes(current.key);
  const isArrivals = current.key === 'arrivals';
  const isManual = Array.isArray(saved[current.key]) && saved[current.key].length > 0;

  const setOrder = next => setDrafts(d => ({ ...d, [current.key]: next }));
  const move = (from, to) => { if (to !== from && to >= 0 && to < order.length) setOrder(moveIn(order, from, to)); };

  async function saveAll() {
    setSaving(true);
    try {
      const next = { ...saved };
      for (const k of dirtyKeys) next[k] = drafts[k];
      await api.saveContent(KEY, next);
      setSaved(next);
      setDrafts(d => { const r = { ...d }; for (const k of dirtyKeys) delete r[k]; return r; });
      setLive(l => { const r = { ...l }; for (const k of dirtyKeys) r[k] = drafts[k].map(s => (l[k] || []).find(p => p.slug === s)).filter(Boolean); return r; });
      say(`Order saved${dirtyKeys.length > 1 ? ` for ${dirtyKeys.length} pages` : ''} — the website updates within 30 seconds`);
    } catch (err) {
      say(err.message, true);
    } finally {
      setSaving(false);
    }
  }

  async function backToAutomatic() {
    if (!window.confirm(`Put "${current.label}" back to the automatic order (new arrivals first, then A to Z)? Your order for this page will be removed.`)) return;
    setSaving(true);
    try {
      const next = { ...saved };
      delete next[current.key];
      await api.saveContent(KEY, next);
      setSaved(next);
      setDrafts(d => { const r = { ...d }; delete r[current.key]; return r; });
      await loadLive(current);
      say(`"${current.label}" is back to the automatic order — the website updates within 30 seconds`);
    } catch (err) {
      say(err.message, true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Product order</h1>
          <p className="adm-muted">
            {isArrivals ? <>Choose which products show in New Arrivals on the homepage, in what order, and how many
              to a page on a computer and on a phone.</> : <>
            Choose the order products appear in on each page. Position 1 is the top left, then along the row and down,
            row by row. Drag a product to its place, use the arrows, or type its position number.
            Customers who pick their own sorting (price, name, warmth) still get that.</>}
          </p>
        </div>
        <div className="adm-row" style={{ gap: 10 }}>
          <a className="adm-btn adm-btn--ghost" href={current.href} target="_blank" rel="noopener">{isArrivals ? 'View the homepage ↗' : 'View this page ↗'}</a>
          {!isArrivals && (
            <button type="button" className="adm-btn" onClick={saveAll} disabled={saving || !dirtyKeys.length}>
              {saving ? 'Saving…' : dirtyKeys.length > 1 ? `Save order (${dirtyKeys.length} pages)` : 'Save order'}
            </button>
          )}
        </div>
      </div>

      <div className="adm-row adm-tabs po-tabs" role="tablist" aria-label="Which page">
        {pages.map(p => (
          <button key={p.key} type="button" role="tab" aria-selected={p.key === current.key}
                  className={`adm-btn ${p.key === current.key ? '' : 'adm-btn--ghost'}`} onClick={() => setPage(p.key)}>
            {p.label}
            {(p.key === 'arrivals' ? arrDirty : dirtyKeys.includes(p.key)) && <span className="po-dot" title="Unsaved changes" aria-label="unsaved" />}
          </button>
        ))}
      </div>

      {/* kept mounted while other tabs are open, so changes not yet saved survive a look elsewhere */}
      <div hidden={!isArrivals}><ArrivalsTab say={say} onDirty={setArrDirty} /></div>

      {!isArrivals && <div className="adm-panel">
        <div className="po-bar">
          <div>
            <h2 style={{ margin: 0 }}>{current.label}</h2>
            <p className="adm-muted" style={{ margin: '4px 0 0' }}>
              {products ? `${shown.length} product${shown.length === 1 ? '' : 's'}` : 'Loading…'}
              {' · '}
              {isDirty ? <b className="po-unsaved">Unsaved changes</b>
                : isManual ? 'Your own order' : 'Automatic order (new arrivals first, then A to Z)'}
            </p>
          </div>
          <div className="adm-row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <label className="adm-row" style={{ gap: 8 }}>
              <span className="adm-muted">Preview as</span>
              <select className="adm-select" value={cols} onChange={e => setCols(Number(e.target.value))}>
                {COLS.map(([n, l]) => <option key={n} value={n}>{l}</option>)}
              </select>
            </label>
            {isDirty && (
              <button type="button" className="adm-btn adm-btn--ghost"
                      onClick={() => setDrafts(d => { const r = { ...d }; delete r[current.key]; return r; })}>
                Undo changes
              </button>
            )}
            {isManual && (
              <button type="button" className="adm-btn adm-btn--danger" onClick={backToAutomatic} disabled={saving}>
                Automatic order
              </button>
            )}
          </div>
        </div>

        {(current.key === 'shop' || current.key === 'sale') && shown.length > 1 && (
          <ByCategory products={shown} cats={cats} onArrange={next => setOrder(next)} />
        )}

        {!products ? <p className="adm-muted">Loading…</p> : !shown.length ? (
          <p className="adm-empty">{current.key === 'sale' ? 'Nothing is on sale right now.' : 'No products on this page.'}</p>
        ) : (
          <Grid products={shown} cols={cols} onMove={move} />
        )}
      </div>}
    </>
  );
}

/* the products as they sit on the page, numbered, each draggable */
function Grid({ products, cols, onMove, start = 0, idx, total, onRemove, muted }) {
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const n = total ?? products.length;
  return (
    <ol className={`po-grid${muted ? ' po-grid--muted' : ''}`} style={{ '--po-cols': cols }} start={start + 1}>
      {products.map((p, k) => { const i = idx ? idx[k] : start + k; return (
        <li key={p.slug}
            className={`po-card${p.published === false ? ' is-hidden' : ''}${drag === i ? ' is-dragging' : ''}${over === i && drag !== null && drag !== i ? ' is-over' : ''}`}
            draggable
            onDragStart={e => { setDrag(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }}
            onDragOver={e => { e.preventDefault(); if (over !== i) setOver(i); }}
            onDragLeave={() => setOver(o => (o === i ? null : o))}
            onDrop={e => { e.preventDefault(); const from = Number(e.dataTransfer.getData('text/plain')); onMove(from, i); setDrag(null); setOver(null); }}
            onDragEnd={() => { setDrag(null); setOver(null); }}>
          <div className="po-card__top">
            <span className="po-card__pos" title={`Row ${Math.floor(k / cols) + 1}`}>{i + 1}</span>
            {p.published === false && <span className="po-card__flag" title="This product is hidden from the shop, so it does not show on the website">Hidden product</span>}
            {onRemove
              ? <button type="button" className="po-card__x" onClick={() => onRemove(i)} title="Take out of New Arrivals" aria-label={`Take ${p.title} out of New Arrivals`}>×</button>
              : <span className="po-card__grip" aria-hidden="true">⠿</span>}
          </div>
          <img className="po-card__img" src={imageUrl(p.images?.[0])} alt="" loading="lazy" draggable={false} />
          <div className="po-card__cat">{p.categoryName}</div>
          <div className="po-card__name">{p.title}</div>
          <div className="po-card__ctl">
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onMove(i, 0)} disabled={i === 0} title="Move to first" aria-label={`Move ${p.title} to first`}>⇤</button>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onMove(i, i - 1)} disabled={i === 0} title="Move one earlier" aria-label={`Move ${p.title} one earlier`}>◀</button>
            <PosInput i={i} n={n} name={p.title} onGo={to => onMove(i, to)} />
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onMove(i, i + 1)} disabled={i === n - 1} title="Move one later" aria-label={`Move ${p.title} one later`}>▶</button>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onMove(i, n - 1)} disabled={i === n - 1} title="Move to last" aria-label={`Move ${p.title} to last`}>⇥</button>
          </div>
        </li>
      ); })}
    </ol>
  );
}

/* type a position and press Enter (or leave the box) to move there */
function PosInput({ i, n, name, onGo }) {
  const [v, setV] = useState(String(i + 1));
  useEffect(() => setV(String(i + 1)), [i]);
  const go = () => {
    const to = Math.round(Number(v));
    if (Number.isFinite(to) && to >= 1 && to <= n && to !== i + 1) onGo(to - 1);
    else setV(String(i + 1));
  };
  return (
    <input className="adm-input po-card__num" type="number" min={1} max={n} value={v}
           aria-label={`Position of ${name}`} title="Type a position and press Enter"
           onChange={e => setV(e.target.value)} onBlur={go}
           onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }} />
  );
}

/* Shop and Sale: arrange the whole page by category in one go -- grouped
   (all of one, then the next) or taking turns (one of each, round and round).
   Within a category the products keep the order they have now. */
function ByCategory({ products, cats, onArrange }) {
  const have = new Set(products.map(p => p.category));
  const presentKey = cats.filter(c => have.has(c.slug)).map(c => c.slug).join(',');
  const [seq, setSeq] = useState(() => presentKey.split(','));
  useEffect(() => {
    const present = presentKey.split(',');
    setSeq(s => {
      const next = [...s.filter(x => present.includes(x)), ...present.filter(x => !s.includes(x))];
      return same(next, s) ? s : next;
    });
  }, [presentKey]);
  const name = slug => cats.find(c => c.slug === slug)?.name || slug;

  const arrange = mode => {
    const lists = seq.map(slug => products.filter(p => p.category === slug).map(p => p.slug));
    const rest = products.filter(p => !seq.includes(p.category)).map(p => p.slug);
    let out = [];
    if (mode === 'group') out = lists.flat();
    else for (let r = 0; lists.some(l => l[r]); r++) for (const l of lists) if (l[r]) out.push(l[r]);
    onArrange([...out, ...rest]);
  };

  return (
    <div className="po-cats">
      <div className="po-cats__head">
        <strong>Arrange by category</strong>
        <span className="adm-muted">Put the categories in the order you want, then choose how to lay them out. You can still fine-tune below.</span>
      </div>
      <ol className="po-cats__list">
        {seq.map((slug, i) => (
          <li key={slug} className="po-cats__chip">
            <span className="po-cats__n">{i + 1}</span>
            {name(slug)}
            <button type="button" onClick={() => setSeq(moveIn(seq, i, i - 1))} disabled={i === 0} aria-label={`Move ${name(slug)} earlier`}>◀</button>
            <button type="button" onClick={() => setSeq(moveIn(seq, i, i + 1))} disabled={i === seq.length - 1} aria-label={`Move ${name(slug)} later`}>▶</button>
          </li>
        ))}
      </ol>
      <div className="adm-row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={() => arrange('group')}>
          Group them: all {name(seq[0])}, then all {name(seq[1] || seq[0])}…
        </button>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={() => arrange('turns')}>
          Take turns: one {name(seq[0])}, one {name(seq[1] || seq[0])}… and repeat
        </button>
      </div>
    </div>
  );
}

/* ── Homepage: New Arrivals ─────────────────────────────────────────────
   The products in the homepage's New Arrivals row, in order, and how the row
   pages: cards per page on a computer (3-6) and on a phone (2 in one row, or
   4 two by two), and how many of the list each shows (none set: all).
   Saved into the `home.newArrivals` content block as `products` (slugs) and
   `layout` -- its heading and other settings are kept as they are. The same
   list also puts these products first under "Default sorting" on listing
   pages that have no order of their own (server/src/routes/public.js). */
const ARR_KEY = 'home.newArrivals';
const DESK = [3, 4, 5, 6];
const layoutOf = l => ({
  desktop: DESK.includes(l?.desktop) ? l.desktop : 5,
  mobile: l?.mobile === 2 ? 2 : 4,
  showDesktop: Number(l?.showDesktop) > 0 ? Number(l.showDesktop) : null,
  showMobile: Number(l?.showMobile) > 0 ? Number(l.showMobile) : null,
});
const pagesText = (n, per) => {
  if (!n) return 'nothing';
  const pages = Math.ceil(n / per);
  const last = n - (pages - 1) * per;
  return `${n} product${n === 1 ? '' : 's'} → ${pages} page${pages === 1 ? '' : 's'}${pages > 1 && last !== per ? ` (the last one has ${last})` : ''}`;
};

function ArrivalsTab({ say, onDirty }) {
  const [block, setBlock] = useState(null);     // home.newArrivals as saved
  const [all, setAll] = useState(null);         // every product, hidden ones too
  const [draft, setDraft] = useState(null);     // { products, layout }
  const [view, setView] = useState('desktop');  // preview: desktop | phone
  const [find, setFind] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [content, products] = await Promise.all([api.content(), api.products()]);
    const b = content?.[ARR_KEY] || {};
    setBlock(b);
    setAll(Array.isArray(products) ? products : products?.items || []);
    setDraft({ products: Array.isArray(b.products) ? b.products : [], layout: layoutOf(b.layout) });
  }, []);
  useEffect(() => { load().catch(err => setError(err.message)); }, [load]);

  const savedNow = block && { products: Array.isArray(block.products) ? block.products : [], layout: layoutOf(block.layout) };
  const dirty = !!draft && !!savedNow && JSON.stringify(draft) !== JSON.stringify(savedNow);
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => {
    if (!dirty) return;
    const warn = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!draft || !all) return <div className="adm-panel"><p className="adm-muted">Loading…</p></div>;

  const bySlug = new Map(all.map(p => [p.slug, p]));
  const chosen = draft.products.map(s => bySlug.get(s)).filter(Boolean);
  const order = chosen.map(p => p.slug);            // slugs of products that no longer exist drop out
  const L = draft.layout;
  const set = patch => setDraft(d => ({ ...d, ...patch }));
  const setLayout = patch => setDraft(d => ({ ...d, layout: { ...d.layout, ...patch } }));
  const move = (from, to) => { if (to !== from && to >= 0 && to < order.length) set({ products: moveIn(order, from, to) }); };
  const remove = i => set({ products: order.filter((_, k) => k !== i) });
  const add = slug => set({ products: [...order, slug] });

  /* the homepage skips products hidden from the shop, so pages and "first N"
     count only the ones customers can see; hidden ones are listed apart */
  const liveIdx = chosen.map((p, i) => (p.published === false ? -1 : i)).filter(i => i >= 0);
  const hiddenIdx = chosen.map((p, i) => (p.published === false ? i : -1)).filter(i => i >= 0);
  const onSite = liveIdx.length;
  const showD = Math.min(L.showDesktop ?? Infinity, onSite);
  const showP = Math.min(L.showMobile ?? Infinity, onSite);
  const per = view === 'desktop' ? L.desktop : L.mobile;
  const show = view === 'desktop' ? showD : showP;
  const cols = view === 'desktop' ? L.desktop : 2;
  const pageCount = Math.ceil(show / per);

  const q = find.trim().toLowerCase();
  const rest = all.filter(p => !order.includes(p.slug))
    .filter(p => !q || `${p.title} ${p.categoryName || ''} ${p.sku || ''}`.toLowerCase().includes(q));

  async function save() {
    setSaving(true);
    try {
      const fresh = (await api.content())?.[ARR_KEY] || {};   // keep heading etc. as they are now
      const next = { ...fresh, products: order, layout: L };
      await api.saveContent(ARR_KEY, next);
      setBlock(next);
      setDraft({ products: order, layout: layoutOf(L) });
      say('New Arrivals saved — the homepage updates within 30 seconds');
    } catch (err) {
      say(err.message, true);
    } finally {
      setSaving(false);
    }
  }

  const showOptions = max => [<option key="all" value="">All of them ({onSite})</option>,
    ...Array.from({ length: Math.max(max, 1) }, (_, k) => k + 1).map(n => <option key={n} value={n}>First {n}</option>)];

  return (
    <div className="adm-panel">
      <div className="po-bar">
        <div>
          <h2 style={{ margin: 0 }}>Homepage: New Arrivals</h2>
          <p className="adm-muted" style={{ margin: '4px 0 0' }}>
            {chosen.length} product{chosen.length === 1 ? '' : 's'} chosen
            {onSite !== chosen.length ? ` (${chosen.length - onSite} hidden from the shop, so not shown)` : ''}
            {' · '}
            {dirty ? <b className="po-unsaved">Unsaved changes</b> : 'Saved'}
          </p>
        </div>
        <div className="adm-row" style={{ gap: 10, flexWrap: 'wrap' }}>
          {dirty && (
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setDraft(savedNow)}>Undo changes</button>
          )}
          <button type="button" className="adm-btn" onClick={save} disabled={saving || !dirty}>
            {saving ? 'Saving…' : 'Save New Arrivals'}
          </button>
        </div>
      </div>

      <div className="po-arr-set">
        <fieldset>
          <legend>On a computer</legend>
          <label>
            <span>Products per page</span>
            <select className="adm-select" value={L.desktop} onChange={e => setLayout({ desktop: Number(e.target.value) })}>
              {DESK.map(n => <option key={n} value={n}>{n} in a row</option>)}
            </select>
          </label>
          <label>
            <span>How many to show</span>
            <select className="adm-select" value={L.showDesktop ?? ''} onChange={e => setLayout({ showDesktop: e.target.value ? Number(e.target.value) : null })}>
              {showOptions(Math.max(onSite, L.showDesktop || 0))}
            </select>
          </label>
          <p className="adm-muted">{pagesText(showD, L.desktop)}</p>
        </fieldset>
        <fieldset>
          <legend>On a phone</legend>
          <label>
            <span>Products per page</span>
            <select className="adm-select" value={L.mobile} onChange={e => setLayout({ mobile: Number(e.target.value) })}>
              <option value={4}>4 (two rows of 2)</option>
              <option value={2}>2 (one row)</option>
            </select>
          </label>
          <label>
            <span>How many to show</span>
            <select className="adm-select" value={L.showMobile ?? ''} onChange={e => setLayout({ showMobile: e.target.value ? Number(e.target.value) : null })}>
              {showOptions(Math.max(onSite, L.showMobile || 0))}
            </select>
          </label>
          <p className="adm-muted">{pagesText(showP, L.mobile)}</p>
        </fieldset>
      </div>

      <div className="po-bar" style={{ marginTop: 22 }}>
        <p className="adm-muted" style={{ margin: 0, maxWidth: 720 }}>
          Position 1 shows first. Drag a product to its place, use the arrows, or type its position number;
          × takes it out. Customers swipe (or press the arrows) to the next page.
        </p>
        <label className="adm-row" style={{ gap: 8 }}>
          <span className="adm-muted">Preview as</span>
          <select className="adm-select" value={view} onChange={e => setView(e.target.value)}>
            <option value="desktop">Computer ({L.desktop} per page)</option>
            <option value="phone">Phone ({L.mobile} per page)</option>
          </select>
        </label>
      </div>

      {!chosen.length ? (
        <p className="adm-empty">
          No products chosen — the homepage shows one product from each category instead. Add products below.
        </p>
      ) : (
        <>
          {Array.from({ length: pageCount }, (_, pg) => {
            const ix = liveIdx.slice(pg * per, Math.min((pg + 1) * per, show));
            return (
              <section key={pg} className="po-page">
                <h3 className="po-page__h">Page {pg + 1}</h3>
                <Grid products={ix.map(i => chosen[i])} idx={ix} total={chosen.length} cols={cols} onMove={move} onRemove={remove} />
              </section>
            );
          })}
          {show < onSite && (
            <section className="po-page">
              <h3 className="po-page__h">In the list but not shown on a {view === 'desktop' ? 'computer' : 'phone'}</h3>
              <Grid products={liveIdx.slice(show).map(i => chosen[i])} idx={liveIdx.slice(show)} total={chosen.length}
                    cols={cols} onMove={move} onRemove={remove} muted />
            </section>
          )}
          {hiddenIdx.length > 0 && (
            <section className="po-page">
              <h3 className="po-page__h">Hidden from the shop — not shown until you publish them</h3>
              <Grid products={hiddenIdx.map(i => chosen[i])} idx={hiddenIdx} total={chosen.length}
                    cols={cols} onMove={move} onRemove={remove} muted />
            </section>
          )}
        </>
      )}

      <div className="po-add">
        <div className="po-bar" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Add products</h3>
          <input className="adm-input" type="search" placeholder="Search by name or category" value={find}
                 onChange={e => setFind(e.target.value)} style={{ maxWidth: 320 }} />
        </div>
        {!rest.length ? <p className="adm-muted">{q ? 'No product matches that.' : 'Every product is already in New Arrivals.'}</p> : (
          <ul className="po-add__list">
            {rest.map(p => (
              <li key={p.slug} className={`po-add__item${p.published === false ? ' is-hidden' : ''}`}>
                <img src={imageUrl(p.images?.[0])} alt="" loading="lazy" />
                <div>
                  <div className="po-card__cat">{p.categoryName}{p.published === false ? ' · hidden product' : ''}</div>
                  <div className="po-add__name">{p.title}</div>
                </div>
                <button type="button" className="adm-btn adm-btn--ghost" onClick={() => add(p.slug)} aria-label={`Add ${p.title} to New Arrivals`}>Add</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="adm-muted" style={{ marginTop: 18 }}>
        These products also come first under “Default sorting” on shop pages that don’t have an order of their own.
      </p>
    </div>
  );
}
