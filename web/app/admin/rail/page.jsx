'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../../lib/admin';
import { price } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';

/**
 * Homepage rail: the garments hanging on the homepage's rail.
 *
 * Each garment is two photos (front view and side view) and the product it
 * stands for. Photos have their plain background taken out on upload. Price
 * and sizes always come live from the product -- nothing here stores them.
 */
export default function AdminRail() {
  const [data, setData] = useState(null);
  const [products, setProducts] = useState([]);
  const [error, setError] = useState('');
  const [flashNode, say] = useFlash();

  const load = () => api.rail().then(setData).catch(err => setError(err.message));
  useEffect(() => {
    load();
    api.products().then(setProducts).catch(() => {});
  }, []);

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!data) return <p className="adm-muted">Loading…</p>;

  const items = data.items;
  const live = items.filter(item => !whyHidden(item)).length;

  const replaceItem = item => setData(d => ({ ...d, items: d.items.map(i => (i.id === item.id ? item : i)) }));
  const move = async (index, by) => {
    const ids = items.map(i => i.id);
    const to = index + by;
    if (to < 0 || to >= ids.length) return;
    [ids[index], ids[to]] = [ids[to], ids[index]];
    try { const next = await api.reorderRail(ids); setData(d => ({ ...d, items: next })); }
    catch (err) { say(err.message, true); load(); }
  };

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Homepage rail</h1>
          <p className="adm-muted">
            {items.length} garment{items.length === 1 ? '' : 's'}, {live} showing.
            {' '}{data.settings.enabled && live < 2 ? 'The rail appears once at least two garments can show.' : ''}
          </p>
        </div>
        <a className="adm-btn adm-btn--ghost" href="/" target="_blank" rel="noopener">View homepage</a>
      </div>

      <Settings data={data} onSaved={settings => { setData(d => ({ ...d, settings })); say('Rail settings saved'); }} say={say} />
      <AddGarment onAdded={(item, removed) => {
        setData(d => ({ ...d, items: [...d.items, item] }));
        say(`Garment added. ${removedNote(removed)}`);
      }} say={say} />

      <div className="adm-panel">
        <h2>Garments, in rail order</h2>
        {!items.length ? <p className="adm-empty">No garments yet. Add the first one above.</p> : (
          <ol className="rail-list">
            {items.map((item, i) => (
              <GarmentRow
                key={item.id} item={item} index={i} count={items.length} products={products}
                onChange={replaceItem}
                onMove={by => move(i, by)}
                onRemoved={() => setData(d => ({ ...d, items: d.items.filter(x => x.id !== item.id) }))}
                say={say}
              />
            ))}
          </ol>
        )}
      </div>
    </>
  );
}

/* why a garment is not on the homepage, or '' when it is */
function whyHidden(item) {
  if (!item.visible) return 'Hidden';
  if (!item.product) return 'No product linked';
  if (!item.product.published) return 'Product not published';
  if (!item.product.inStock) return item.color ? `Sold out in ${item.color}` : 'Product sold out';
  return '';
}
const removedNote = r => {
  const kept = Object.entries(r || {}).filter(([, v]) => !v).map(([k]) => k);
  return kept.length ? `The ${kept.join(' and ')} photo's background was not plain, so it was kept as it was.` : 'Backgrounds removed.';
};

function Settings({ data, onSaved, say }) {
  const [v, setV] = useState(data.settings);
  const [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault(); setBusy(true);
    try { onSaved(await api.saveRailSettings(v)); } catch (err) { say(err.message, true); } finally { setBusy(false); }
  }
  return (
    <form className="adm-panel" onSubmit={save}>
      <h2>Settings</h2>
      <div className="adm-grid">
        <label className="adm-field rail-check">
          <input type="checkbox" checked={v.enabled} onChange={e => setV({ ...v, enabled: e.target.checked })} />
          <span>Show the rail on the homepage</span>
        </label>
        {/* where it sits is set with every other section (admin › Homepage layout) */}
        <div className="adm-field">
          <span className="adm-label">Position on the homepage</span>
          <p className="adm-muted" style={{ margin: 0 }}>
            Move it up or down on the <a href="/admin/homepage" style={{ textDecoration: 'underline' }}>Homepage layout</a> page.
          </p>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="rail-heading">Heading (optional)</label>
          <input id="rail-heading" className="adm-input" value={v.heading} maxLength={120} placeholder="No heading"
                 onChange={e => setV({ ...v, heading: e.target.value })} />
        </div>
      </div>
      <button type="submit" className="adm-btn" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
    </form>
  );
}

function AddGarment({ onAdded, say }) {
  const [front, setFront] = useState(null);
  const [side, setSide] = useState(null);
  const [busy, setBusy] = useState(false);
  const fRef = useRef(null), sRef = useRef(null);
  async function add() {
    if (!front || !side) { say('Choose both photos: the front view and the side view.', true); return; }
    setBusy(true);
    try {
      const { item, removed } = await api.addRailItem(front, side);
      onAdded(item, removed);
      setFront(null); setSide(null);
      if (fRef.current) fRef.current.value = '';
      if (sRef.current) sRef.current.value = '';
    } catch (err) { say(err.message, true); } finally { setBusy(false); }
  }
  return (
    <div className="adm-panel">
      <h2>Add a garment</h2>
      <p className="adm-muted" style={{ marginBottom: 14 }}>
        Two photos of the garment on its hanger, 4:5 with the hook at the top centre: one from the front, one from the side.
        A plain white background is removed automatically, and a front photo without a hanger is put on one.
      </p>
      <div className="adm-grid">
        <div className="adm-field">
          <label className="adm-label" htmlFor="rail-new-front">Front photo</label>
          <input ref={fRef} id="rail-new-front" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setFront(e.target.files?.[0] || null)} />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="rail-new-side">Side photo</label>
          <input ref={sRef} id="rail-new-side" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setSide(e.target.files?.[0] || null)} />
        </div>
      </div>
      <button type="button" id="rail-add" className="adm-btn" onClick={add} disabled={busy}>
        {busy ? 'Removing backgrounds…' : 'Add garment'}
      </button>
    </div>
  );
}

function GarmentRow({ item, index, count, products, onChange, onMove, onRemoved, say }) {
  const [word, setWord] = useState(item.word);
  const [busy, setBusy] = useState('');
  useEffect(() => setWord(item.word), [item.word]);

  const save = async body => {
    try { onChange(await api.saveRailItem(item.id, body)); } catch (err) { say(err.message, true); }
  };
  const replace = async (which, file) => {
    if (!file) return;
    setBusy(which);
    try {
      const { item: next, removed } = await api.replaceRailPhoto(item.id, which, file);
      onChange(next);
      say(removed ? `${which === 'front' ? 'Front' : 'Side'} photo replaced; background removed.` : `${which === 'front' ? 'Front' : 'Side'} photo replaced; its background was not plain, so it was kept as it was.`);
    } catch (err) { say(err.message, true); } finally { setBusy(''); }
  };
  const remove = async () => {
    if (!window.confirm('Remove this garment and its two photos from the rail?')) return;
    try { await api.deleteRailItem(item.id); onRemoved(); say('Garment removed'); } catch (err) { say(err.message, true); }
  };

  const reason = whyHidden(item);
  const p = item.product;

  return (
    <li className="rail-row" data-rail-item={item.id}>
      <div className="rail-row__photos">
        {['front', 'side'].map(which => (
          <figure key={which} className="rail-photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item[which]} alt={`${which} view`} />
            <figcaption>
              {which === 'front' ? 'Front' : 'Side'}
              <label className="rail-photo__replace">
                {busy === which ? 'Working…' : 'Replace'}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { replace(which, e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            </figcaption>
          </figure>
        ))}
      </div>

      <div className="rail-row__fields">
        <div className="adm-field">
          <span className="adm-label">Product</span>
          <ProductPicker products={products} value={p} onPick={product => save({ productId: product ? product.id : null })} />
          {p && (
            <p className="adm-muted" style={{ marginTop: 6 }}>
              {p.salePercent ? <>{price(p.saleMinPrice)} <s>{price(p.minPrice)}</s> (−{p.salePercent}%)</> : price(p.minPrice)}
              {' · '}{p.sizes.map(s => (s.inStock ? s.size : `${s.size} (sold out)`)).join(', ') || 'no sizes'}
              {' · live from the product'}
            </p>
          )}
        </div>
        <div className="adm-grid">
          <div className="adm-field">
            <label className="adm-label" htmlFor={`rail-color-${item.id}`}>Colour shown</label>
            <select id={`rail-color-${item.id}`} className="adm-select rail-color" value={item.color} disabled={!p || p.colors.length < 2}
                    onChange={e => save({ color: e.target.value })}>
              <option value="">{p && p.colors.length === 1 ? p.colors[0] : 'All colours'}</option>
              {p && p.colors.length > 1 && p.colors.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor={`rail-word-${item.id}`}>Big word</label>
            <input id={`rail-word-${item.id}`} className="adm-input rail-word" value={word} maxLength={24}
                   placeholder={item.defaultWord ? `${item.defaultWord} (from the product name)` : 'Worked out from the product'}
                   onChange={e => setWord(e.target.value.toUpperCase())}
                   onBlur={() => { if (word !== item.word) save({ word }); }} />
          </div>
        </div>
        <div className="adm-row">
          <label className="rail-check">
            <input type="checkbox" checked={item.visible} onChange={e => save({ visible: e.target.checked })} />
            <span>Show on the rail</span>
          </label>
          <span className={`adm-pill ${reason ? 'adm-pill--cancelled' : 'adm-pill--completed'}`}>{reason || 'On the homepage'}</span>
          <span style={{ flex: 1 }} />
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Move left on the rail">↑ Earlier</button>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onMove(1)} disabled={index === count - 1} aria-label="Move right on the rail">↓ Later</button>
          <button type="button" className="adm-btn adm-btn--danger" onClick={remove}>Remove</button>
        </div>
      </div>
    </li>
  );
}

/* search the catalogue by name or SKU and pick one */
function ProductPicker({ products, value, onPick }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return products.slice(0, 8);
    return products.filter(p => p.title.toLowerCase().includes(t) || (p.sku || '').toLowerCase().includes(t)).slice(0, 8);
  }, [q, products]);
  return (
    <div className="rail-pick">
      {value
        ? <p className="rail-pick__current"><strong>{value.title}</strong> <span className="adm-muted">{value.sku}</span></p>
        : <p className="rail-pick__current adm-muted">No product linked yet</p>}
      <input
        className="adm-input rail-pick__input" value={q} placeholder="Search by name or SKU to link or change…"
        onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        aria-label="Search products"
      />
      {open && hits.length > 0 && (
        <ul className="rail-pick__list" role="listbox">
          {hits.map(p => (
            <li key={p.id}>
              <button type="button" role="option" aria-selected={value?.id === p.id} data-sku={p.sku}
                      onMouseDown={e => e.preventDefault()} onClick={() => { onPick(p); setQ(''); setOpen(false); }}>
                {p.title} <span className="adm-muted">{p.sku}{p.published ? '' : ' · unpublished'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
