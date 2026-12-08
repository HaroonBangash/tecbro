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
  const [page, setPage] = useState('shop');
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
    if (current && !live[current.key]) loadLive(current).catch(err => setError(err.message));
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
            Choose the order products appear in on each page. Position 1 is the top left, then along the row and down,
            row by row. Drag a product to its place, use the arrows, or type its position number.
            Customers who pick their own sorting (price, name, warmth) still get that.
          </p>
        </div>
        <div className="adm-row" style={{ gap: 10 }}>
          <a className="adm-btn adm-btn--ghost" href={current.href} target="_blank" rel="noopener">View this page ↗</a>
          <button type="button" className="adm-btn" onClick={saveAll} disabled={saving || !dirtyKeys.length}>
            {saving ? 'Saving…' : dirtyKeys.length > 1 ? `Save order (${dirtyKeys.length} pages)` : 'Save order'}
          </button>
        </div>
      </div>

      <div className="adm-row adm-tabs po-tabs" role="tablist" aria-label="Which page">
        {pages.map(p => (
          <button key={p.key} type="button" role="tab" aria-selected={p.key === current.key}
                  className={`adm-btn ${p.key === current.key ? '' : 'adm-btn--ghost'}`} onClick={() => setPage(p.key)}>
            {p.label}
            {dirtyKeys.includes(p.key) && <span className="po-dot" title="Unsaved changes" aria-label="unsaved" />}
          </button>
        ))}
      </div>

      <div className="adm-panel">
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
      </div>
    </>
  );
}

/* the products as they sit on the page, numbered, each draggable */
function Grid({ products, cols, onMove }) {
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const n = products.length;
  return (
    <ol className="po-grid" style={{ '--po-cols': cols }}>
      {products.map((p, i) => (
        <li key={p.slug}
            className={`po-card${drag === i ? ' is-dragging' : ''}${over === i && drag !== null && drag !== i ? ' is-over' : ''}`}
            draggable
            onDragStart={e => { setDrag(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }}
            onDragOver={e => { e.preventDefault(); if (over !== i) setOver(i); }}
            onDragLeave={() => setOver(o => (o === i ? null : o))}
            onDrop={e => { e.preventDefault(); const from = Number(e.dataTransfer.getData('text/plain')); onMove(from, i); setDrag(null); setOver(null); }}
            onDragEnd={() => { setDrag(null); setOver(null); }}>
          <div className="po-card__top">
            <span className="po-card__pos" title={`Row ${Math.floor(i / cols) + 1}`}>{i + 1}</span>
            <span className="po-card__grip" aria-hidden="true">⠿</span>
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
      ))}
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
