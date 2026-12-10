'use client';

import { useEffect, useMemo, useState } from 'react';
import { api } from '../../../lib/admin';
import { imageUrl } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';

/**
 * Homepage ring: the garments standing on the turning ring on the homepage
 * (web/components/ProductRing.jsx), and the photo each one shows.
 *
 * Saved in the content block home.ring as `products: [{ slug, image }]`, in
 * ring order. `image` is one of the product's own photos or an upload
 * ("uploads/..."); empty means the product's first photo. Name, price, sizes
 * and colours always come live from the product. With fewer than three
 * garments saved, the ring shows the hanging rail's garments instead.
 */
const MIN = 3;
const MAX = 14;

export default function AdminRing() {
  const [block, setBlock] = useState(null);       // home.ring as saved
  const [list, setList] = useState(null);         // [{ slug, image }]
  const [fromRail, setFromRail] = useState(false);
  const [products, setProducts] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [flashNode, say] = useFlash();

  useEffect(() => {
    Promise.all([api.content(), api.products(), api.rail().catch(() => ({ items: [] }))])
      .then(([content, prods, rail]) => {
        setProducts(prods);
        const b = content['home.ring'] || {};
        setBlock(b);
        const own = (b.products || [])
          .map(x => (typeof x === 'string' ? { slug: x, image: '' } : { slug: x.slug, image: x.image || '' }))
          .filter(x => prods.some(p => p.slug === x.slug));
        if (own.length >= MIN) { setList(own); return; }
        /* nothing of its own yet: start from what the ring shows now, the rail's garments */
        const byId = new Map(prods.map(p => [p.id, p]));
        const slugs = [...new Set((rail.items || []).filter(i => i.visible && i.productId).map(i => byId.get(i.productId)?.slug).filter(Boolean))];
        setList(slugs.map(slug => ({ slug, image: '' })));
        setFromRail(true);
      })
      .catch(err => setError(err.message));
  }, []);

  const bySlug = useMemo(() => new Map(products.map(p => [p.slug, p])), [products]);

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!list) return <p className="adm-muted">Loading…</p>;

  const change = next => { setList(next); setDirty(true); };
  const move = (i, by) => {
    const to = i + by;
    if (to < 0 || to >= list.length) return;
    const next = [...list];
    [next[i], next[to]] = [next[to], next[i]];
    change(next);
  };
  const save = async () => {
    if (list.length < MIN) { say(`The ring needs at least ${MIN} garments.`, true); return; }
    setBusy(true);
    try {
      const value = { ...block, products: list };
      await api.saveContent('home.ring', value);
      setBlock(value); setDirty(false); setFromRail(false);
      say('Ring saved. The homepage shows it within a minute.');
    } catch (err) { say(err.message, true); }
    setBusy(false);
  };

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Homepage ring</h1>
          <p className="adm-muted">
            {list.length} garment{list.length === 1 ? '' : 's'} on the ring, in order (the first one starts in front).
            {' '}Name, price, sizes and colours come live from each product.
          </p>
        </div>
        <a className="adm-btn adm-btn--ghost" href="/" target="_blank" rel="noopener">View homepage</a>
      </div>

      {fromRail && (
        <div className="notice">
          The ring is showing the hanging rail&rsquo;s garments for now. Change anything below and save, and it keeps its own list from then on.
        </div>
      )}

      <div className="adm-panel">
        <h2>Garments on the ring</h2>
        <p className="adm-muted" style={{ marginBottom: 14 }}>
          Pick the photo each garment shows. Photos of the garment on a plain white background work best: the white is made see-through on the ring.
        </p>
        {!list.length ? <p className="adm-empty">No garments yet. Add some below.</p> : (
          <ol className="ring-list">
            {list.map((item, i) => (
              <RingRow
                key={item.slug} item={item} product={bySlug.get(item.slug)} index={i} count={list.length}
                onImage={image => change(list.map((x, j) => (j === i ? { ...x, image } : x)))}
                onMove={by => move(i, by)}
                onRemove={() => change(list.filter((_, j) => j !== i))}
                say={say}
              />
            ))}
          </ol>
        )}

        <div className="adm-field" style={{ marginTop: 18 }}>
          <span className="adm-label">Add a garment</span>
          {list.length >= MAX
            ? <p className="adm-muted" style={{ margin: 0 }}>The ring holds up to {MAX} garments. Remove one to add another.</p>
            : <ProductPicker products={products.filter(p => !list.some(x => x.slug === p.slug))}
                             onPick={p => change([...list, { slug: p.slug, image: '' }])} />}
        </div>

        <div className="adm-row" style={{ marginTop: 18 }}>
          <button type="button" className="adm-btn" onClick={save} disabled={busy || (!dirty && !fromRail)}>
            {busy ? 'Saving…' : 'Save the ring'}
          </button>
          {list.length < MIN && <span className="adm-muted">At least {MIN} garments are needed.</span>}
          {dirty && list.length >= MIN && <span className="adm-muted">Unsaved changes</span>}
        </div>
      </div>
    </>
  );
}

function RingRow({ item, product, index, count, onImage, onMove, onRemove, say }) {
  const [busy, setBusy] = useState(false);
  if (!product) return null;
  const own = product.images || [];
  const chosen = item.image || own[0] || '';
  const upload = async file => {
    if (!file) return;
    setBusy(true);
    try {
      const { files } = await api.upload([file]);
      if (!files?.[0]) throw new Error('The upload did not go through');
      onImage(files[0].url.replace(/^\//, ''));     // "uploads/..."
      say('Photo uploaded. Save the ring to use it.');
    } catch (err) { say(err.message, true); }
    setBusy(false);
  };
  const isOwn = own.includes(chosen);
  return (
    <li className="ring-row">
      <figure className="ring-row__main">
        {chosen ? <img src={imageUrl(chosen)} alt="" /> : <span className="adm-muted">No photo</span>}
      </figure>
      <div className="ring-row__fields">
        <p className="ring-row__title">
          <span className="ring-row__num">{String(index + 1).padStart(2, '0')}</span>
          <strong>{product.title}</strong> <span className="adm-muted">{product.sku}{product.published ? '' : ' · unpublished (hidden on the ring)'}</span>
        </p>
        <span className="adm-label">Photo on the ring</span>
        <div className="ring-photos">
          {own.map(img => (
            <button key={img} type="button" className={`ring-photo${chosen === img ? ' is-on' : ''}`}
                    onClick={() => onImage(img === own[0] ? '' : img)} aria-pressed={chosen === img} title="Use this photo">
              <img src={imageUrl(img)} alt="" />
            </button>
          ))}
          {!isOwn && chosen && (
            <button type="button" className="ring-photo is-on" aria-pressed="true" title="Your uploaded photo">
              <img src={imageUrl(chosen)} alt="" />
            </button>
          )}
          <label className="ring-photo ring-photo--upload">
            {busy ? 'Uploading…' : '+ Upload'}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </div>
        <div className="adm-row" style={{ marginTop: 12 }}>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onMove(-1)} disabled={index === 0}>↑ Earlier</button>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onMove(1)} disabled={index === count - 1}>↓ Later</button>
          <span style={{ flex: 1 }} />
          <button type="button" className="adm-btn adm-btn--danger" onClick={onRemove}>Remove from the ring</button>
        </div>
      </div>
    </li>
  );
}

/* search the catalogue by name or SKU and pick one */
function ProductPicker({ products, onPick }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = products.filter(p => p.images?.length);
    if (!t) return list.slice(0, 8);
    return list.filter(p => p.title.toLowerCase().includes(t) || (p.sku || '').toLowerCase().includes(t)).slice(0, 8);
  }, [q, products]);
  return (
    <div className="rail-pick">
      <input
        className="adm-input rail-pick__input" value={q} placeholder="Search by name or SKU…"
        onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        aria-label="Search products to add"
      />
      {open && hits.length > 0 && (
        <ul className="rail-pick__list" role="listbox">
          {hits.map(p => (
            <li key={p.id}>
              <button type="button" role="option" aria-selected="false" data-sku={p.sku}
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
