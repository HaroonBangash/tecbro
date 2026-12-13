'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { api } from '../../../../lib/admin';
import { imageUrl, price } from '../../../../lib/format';
import { useFlash } from '../../../../components/admin/Flash';

const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', 'OS'];

const BLANK = {
  slug: '', sku: '', line: 'CHILL-BLOC®', name: '', category: 'coveralls', tagline: '',
  description: [], features: [], specs: [], images: [], sizes: [], colors: [], jobs: [],
  rating: '', warmth: 3, badge: '', featured: false, published: true, position: 0, variants: [],
  sale: { on: false, percent: 20 },
};
/* the product's sale as the form holds it, from the API's salePercent */
const saleOf = p => ({ on: p.salePercent > 0, percent: p.salePercent > 0 ? p.salePercent : 20 });

/** A textarea that edits a list of strings, one per line. */
function ListField({ label, value, onChange, hint, rows = 5 }) {
  return (
    <div className="adm-field">
      <label className="adm-label">{label}</label>
      <textarea
        className="adm-textarea"
        rows={rows}
        value={(value || []).join('\n')}
        onChange={e => onChange(e.target.value.split('\n').map(s => s.trim()).filter(Boolean))}
      />
      {hint && <p className="adm-muted" style={{ marginTop: 5 }}>{hint}</p>}
    </div>
  );
}

export default function AdminProductEditor() {
  const { id } = useParams();
  const router = useRouter();
  const isNew = id === 'new';

  const [product, setProduct] = useState(isNew ? BLANK : null);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragFrom, setDragFrom] = useState(null);     // the photo being dragged, by position
  const [dragOver, setDragOver] = useState(null);     // where it would land
  const [imagesChanged, setImagesChanged] = useState(false);   // not saved yet
  const [flashNode, say] = useFlash();

  useEffect(() => {
    api.categories().then(setCategories).catch(() => {});
    if (isNew) return;
    api.product(id)
      .then(p => setProduct(loaded(p)))
      .catch(err => setError(err.message));
  }, [id, isNew]);

  /* each size remembers the count it loaded with (quantityWas): the server
     writes a count only when it was changed here, so orders that come in
     while this page is open are not undone by saving it (stock.js) */
  const loaded = p => ({ ...p, category: p.category || '', sale: saleOf(p),
    variants: (p.variants || []).map(v => ({ ...v, quantity: v.quantity ?? '', quantityWas: v.quantity ?? '' })) });

  const set = (key, value) => setProduct(p => ({ ...p, [key]: value }));
  const setVariant = (i, change) => set('variants', product.variants.map((x, n) => (n === i ? { ...x, ...change } : x)));

  /** Sizes and colours drive the variant matrix; existing rows keep their price and stock. */
  const rebuildVariants = (sizes, colors) => {
    setProduct(p => {
      const existing = new Map((p.variants || []).map(v => [`${v.size}|${v.color}`, v]));
      const sizeList = sizes.length ? sizes : [''];
      const colorList = colors.length ? colors.map(c => c.name) : [''];
      const fallback = p.variants?.[0]?.price ?? 0;
      const next = [];
      for (const size of sizeList) {
        for (const color of colorList) {
          const found = existing.get(`${size}|${color}`);
          next.push(found || {
            sku: `${p.sku}-${size}-${color}`.toLowerCase().replace(/\s+/g, ''),
            size, color, price: fallback, inStock: true, quantity: '',
          });
        }
      }
      next.sort((a, b) => SIZE_ORDER.indexOf(a.size) - SIZE_ORDER.indexOf(b.size)
        || a.color.localeCompare(b.color));
      return { ...p, sizes, colors, variants: next };
    });
  };

  const priceSummary = useMemo(() => {
    const prices = (product?.variants || []).map(v => Number(v.price) || 0);
    if (!prices.length) return '—';
    const lo = Math.min(...prices); const hi = Math.max(...prices);
    return lo === hi ? price(lo) : `${price(lo)} – ${price(hi)}`;
  }, [product]);

  /** Moves the photo at `from` to position `to` (0 = first, the card photo). */
  const moveImage = (from, to) => {
    setProduct(p => {
      const list = [...(p.images || [])];
      if (from === null || from === to || to < 0 || to >= list.length) return p;
      const [photo] = list.splice(from, 1);
      list.splice(to, 0, photo);
      return { ...p, images: list };
    });
    setImagesChanged(true);
  };
  const endDrag = () => { setDragFrom(null); setDragOver(null); };

  /* One photo per request: camera originals run to 17MB, and several in one
     request would pass the server's limit. The server brings each one down
     to web size (server/src/photo-upload.js); each is added as it lands, so a
     failure part-way keeps the ones before it. */
  const MAX_MB = 30;
  async function onUpload(list) {
    const files = [...(list || [])];
    if (!files.length) return;
    const big = files.find(f => f.size > MAX_MB * 1024 * 1024);
    if (big) { say(`${big.name} is over ${MAX_MB}MB. Export it smaller and try again.`, true); return; }
    let done = 0;
    try {
      for (const file of files) {
        setUploading(files.length > 1 ? `Uploading ${done + 1} of ${files.length}…` : 'Uploading…');
        const { files: saved } = await api.upload([file]);
        setProduct(p => ({ ...p, images: [...(p.images || []), ...saved.map(f => `uploads/${f.name}`)] }));
        setImagesChanged(true);
        done++;
      }
      say(`${done} image${done === 1 ? '' : 's'} uploaded`);
    } catch (err) {
      say(done ? `${done} uploaded, then: ${err.message}` : err.message, true);
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    setSaving(true);
    try {
      const payload = { ...product, warmth: Number(product.warmth) || 0 };
      if (payload.sale?.on && !(Number.isInteger(payload.sale.percent) && payload.sale.percent >= 1 && payload.sale.percent <= 90)) {
        say('The sale discount must be a whole number from 1 to 90 percent.', true);
        setSaving(false);
        return;
      }
      if (isNew) {
        const created = await api.createProduct(payload);
        say('Product created');
        router.push(`/admin/products/${created.id}`);
      } else {
        const updated = await api.saveProduct(id, payload);
        setProduct(loaded(updated));
        setImagesChanged(false);
        say('Saved');
      }
    } catch (err) {
      say(err.message, true);
    } finally {
      setSaving(false);
    }
  }

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!product) return <p className="adm-muted">Loading…</p>;

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>{isNew ? 'New product' : product.title || product.name}</h1>
          <p className="adm-muted">
            {isNew ? 'Fill in the details, then save.' : <>Price range {priceSummary} · {product.variants.length} variants</>}
          </p>
        </div>
        <div className="adm-row">
          <Link href="/admin/products" className="adm-btn adm-btn--ghost">Back</Link>
          {!isNew && product.published && (
            <Link href={`/product/${product.slug}`} target="_blank" className="adm-btn adm-btn--ghost">View ↗</Link>
          )}
          <button type="button" className="adm-btn" onClick={save} disabled={saving}>
            {saving ? 'Saving…' : 'Save product'}
          </button>
        </div>
      </div>

      <div className="adm-panel">
        <h2>Basics</h2>
        <div className="adm-grid">
          <div className="adm-field">
            <label className="adm-label" htmlFor="p-line">Line</label>
            <input id="p-line" className="adm-input" value={product.line} onChange={e => set('line', e.target.value)} />
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor="p-name">Name *</label>
            <input id="p-name" className="adm-input" value={product.name}
              onChange={e => {
                set('name', e.target.value);
                if (isNew) set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
              }} />
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor="p-slug">Slug *</label>
            <input id="p-slug" className="adm-input" value={product.slug} onChange={e => set('slug', e.target.value)} />
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor="p-sku">SKU *</label>
            <input id="p-sku" className="adm-input" value={product.sku} onChange={e => set('sku', e.target.value)} />
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor="p-cat">Category</label>
            <select id="p-cat" className="adm-select" value={product.category || ''} onChange={e => set('category', e.target.value)}>
              <option value="">— none —</option>
              {categories.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor="p-rating">Stated rating</label>
            <input id="p-rating" className="adm-input" value={product.rating} onChange={e => set('rating', e.target.value)}
              placeholder="−50°F" />
            <p className="adm-muted" style={{ marginTop: 5 }}>Leave empty if the manufacturer states none.</p>
          </div>
          {/* a custom size: the largest size's price plus this extra, shown to
              customers as "Custom size · +$90" (server/src/routes/orders.js) */}
          <div className="adm-field">
            <label className="adm-label" htmlFor="p-custom">Custom size: extra charge (US$)</label>
            <input id="p-custom" type="number" min="0" step="0.01" className="adm-input" value={product.customExtra || ''}
              onChange={e => set('customExtra', e.target.value)} placeholder="0 — no extra" />
            <p className="adm-muted" style={{ marginTop: 5 }}>
              {(() => {
                const top = Math.max(0, ...(product.variants || []).map(v => Number(v.price) || 0));
                const extra = Number(product.customExtra) || 0;
                return extra > 0
                  ? <>Added to the largest size&rsquo;s price ({price(top)}): a custom size costs <b>{price(top + extra)}</b>. Customers see &ldquo;Custom size · +{price(extra)}&rdquo;.</>
                  : <>No extra: a custom size costs the same as the largest size ({price(top)}).</>;
              })()}
            </p>
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor="p-warmth">Warmth (1–5)</label>
            <input id="p-warmth" type="number" min="0" max="5" className="adm-input" value={product.warmth}
              onChange={e => set('warmth', e.target.value)} />
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor="p-badge">Badge</label>
            <input id="p-badge" className="adm-input" value={product.badge} onChange={e => set('badge', e.target.value)}
              placeholder="Best for freezers" />
          </div>
        </div>

        <div className="adm-field">
          <label className="adm-label" htmlFor="p-tagline">Tagline</label>
          <input id="p-tagline" className="adm-input" value={product.tagline} onChange={e => set('tagline', e.target.value)} />
        </div>

        <div className="adm-row" style={{ marginTop: 6 }}>
          <label className="adm-row" style={{ gap: 7 }}>
            <input type="checkbox" checked={product.published} onChange={e => set('published', e.target.checked)} />
            <span>Published</span>
          </label>
          <label className="adm-row" style={{ gap: 7 }}>
            <input type="checkbox" checked={product.featured} onChange={e => set('featured', e.target.checked)} />
            <span>Featured on the homepage</span>
          </label>
        </div>
      </div>

      <div className="adm-panel">
        <h2>Images</h2>
        <p className="adm-muted" style={{ marginTop: -4, marginBottom: 12 }}>
          Drag the photos into the order you want, or use the arrows under each one (★ makes it the main photo).
          The main photo is the one on product cards, in search and first on the product page; the second
          shows when a shopper points at a card.
        </p>
        <div className="adm-imagelist" style={{ marginBottom: 14 }}>
          {(product.images || []).map((img, i, all) => (
            <figure
              key={`${img}-${i}`}
              className={[dragFrom === i && 'is-dragging', dragOver === i && dragFrom !== i && 'is-over'].filter(Boolean).join(' ') || undefined}
              draggable
              onDragStart={e => { setDragFrom(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }}
              onDragOver={e => { if (dragFrom === null) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dragOver !== i) setDragOver(i); }}
              onDrop={e => { e.preventDefault(); moveImage(dragFrom, i); endDrag(); }}
              onDragEnd={endDrag}
            >
              <span className="adm-imagelist__n">{i === 0 ? 'Main' : i + 1}</span>
              <Image src={imageUrl(img)} alt="" width={84} height={84} draggable={false}
                unoptimized={img.startsWith('uploads/')} />
              <button type="button" className="adm-imagelist__x" aria-label={`Remove image ${i + 1}`}
                onClick={() => { set('images', product.images.filter((_, n) => n !== i)); setImagesChanged(true); }}>×</button>
              {all.length > 1 && (
                <div className="adm-imagelist__move">
                  <button type="button" disabled={i === 0} onClick={() => moveImage(i, i - 1)}
                    aria-label={`Move image ${i + 1} earlier`} title="Move earlier">←</button>
                  <button type="button" disabled={i === 0} onClick={() => moveImage(i, 0)}
                    aria-label={`Make image ${i + 1} the main photo`} title="Make this the main photo">★</button>
                  <button type="button" disabled={i === all.length - 1} onClick={() => moveImage(i, i + 1)}
                    aria-label={`Move image ${i + 1} later`} title="Move later">→</button>
                </div>
              )}
            </figure>
          ))}
          {!product.images?.length && <p className="adm-muted">No images yet.</p>}
        </div>
        {imagesChanged && (
          <p className="adm-imagelist__unsaved">
            <span>Photos changed. Click <b>Save product</b> to keep them.</span>
            <button type="button" className="adm-btn" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save product'}</button>
          </p>
        )}
        <input type="file" accept="image/*" multiple onChange={e => onUpload(e.target.files)} disabled={!!uploading} />
        {uploading && <p className="adm-muted">{uploading} Large photos take a few seconds each.</p>}
        <p className="adm-muted" style={{ marginTop: 8 }}>
          New photos are added at the end. jpg, png, webp or avif up to {MAX_MB}MB.
        </p>
      </div>

      <div className="adm-panel">
        <h2>Sizes, colours and stock</h2>
        <div className="adm-grid">
          <ListField
            label="Sizes (one per line)"
            value={product.sizes}
            hint={`Sorted automatically: ${SIZE_ORDER.join(', ')}`}
            onChange={sizes => rebuildVariants(sizes, product.colors || [])}
          />
          <ListField
            label="Colours (one per line)"
            value={(product.colors || []).map(c => c.name)}
            hint="Each size × colour becomes a variant below."
            onChange={names => rebuildVariants(product.sizes || [], names.map(n => {
              const existing = (product.colors || []).find(c => c.name === n);
              return existing || { name: n, hex: '#16181c' };
            }))}
          />
        </div>

        {!!product.variants?.length && (
          <div className="adm-scroll" style={{ marginTop: 10 }}>
            <table className="adm-table">
              <thead>
                <tr><th>Size</th><th>Colour</th><th style={{ width: 130 }}>Price</th><th style={{ width: 230 }}>Quantity</th><th>In stock</th><th>SKU</th></tr>
              </thead>
              <tbody>
                {product.variants.map((v, i) => (
                  <tr key={`${v.size}|${v.color}`}>
                    <td>{v.size || '—'}</td>
                    <td>{v.color || '—'}</td>
                    <td>
                      <input
                        type="number" min="0" step="0.01" className="adm-input"
                        value={v.price}
                        onChange={e => set('variants', product.variants.map((x, n) =>
                          n === i ? { ...x, price: Number(e.target.value) || 0 } : x))}
                        aria-label={`Price for ${v.size} ${v.color}`}
                      />
                    </td>
                    <td>
                      <div className="adm-qty">
                        <input
                          type="number" min="0" step="1" inputMode="numeric" className="adm-input"
                          value={v.quantity ?? ''} placeholder="Not counted"
                          onChange={e => setVariant(i, { quantity: e.target.value === '' ? '' : Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                          aria-label={`Pieces in stock: ${v.size} ${v.color}`}
                        />
                        {v.quantity === 0 && <span className="adm-pill adm-pill--cancelled">Sold out</span>}
                        {v.quantity !== '' && v.quantity > 0 && v.quantity <= 5 && <span className="adm-pill adm-pill--pending">Low</span>}
                      </div>
                    </td>
                    <td>
                      <input
                        type="checkbox" checked={v.inStock !== false}
                        onChange={e => setVariant(i, { inStock: e.target.checked })}
                        aria-label={`In stock: ${v.size} ${v.color}`}
                      />
                    </td>
                    <td className="adm-muted"><code>{v.sku}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="adm-row" style={{ marginTop: 14 }}>
          <button type="button" className="adm-btn adm-btn--ghost"
            onClick={() => {
              const value = window.prompt('Set every variant to this price:');
              if (value === null) return;
              const n = Number(value);
              if (!Number.isFinite(n)) return;
              set('variants', product.variants.map(v => ({ ...v, price: n })));
            }}>
            Set all prices
          </button>
          <button type="button" className="adm-btn adm-btn--ghost"
            onClick={() => set('variants', product.variants.map(v => ({ ...v, inStock: true })))}>
            Mark all in stock
          </button>
          <button type="button" className="adm-btn adm-btn--ghost"
            onClick={() => {
              const value = window.prompt('Set every size to this many pieces (leave empty to stop counting):');
              if (value === null) return;
              const n = value.trim() === '' ? '' : Math.floor(Number(value));
              if (n !== '' && !(n >= 0)) return;
              set('variants', product.variants.map(v => ({ ...v, quantity: n })));
            }}>
            Set all quantities
          </button>
        </div>
        <StockNote variants={product.variants || []} />
      </div>

      <SalePanel product={product} onChange={sale => set('sale', sale)} />

      <div className="adm-panel">
        <h2>Copy</h2>
        <ListField label="Description paragraphs (one per line)" value={product.description}
          onChange={v => set('description', v)} rows={6} />
        <ListField label="Features (one per line)" value={product.features}
          onChange={v => set('features', v)} rows={6} />
        <div className="adm-field">
          <label className="adm-label">Specifications (one per line, as &quot;Label: value&quot;)</label>
          <textarea
            className="adm-textarea" rows={6}
            value={(product.specs || []).map(s => `${s[0]}: ${s[1]}`).join('\n')}
            onChange={e => set('specs', e.target.value.split('\n')
              .map(line => {
                const at = line.indexOf(':');
                return at === -1 ? null : [line.slice(0, at).trim(), line.slice(at + 1).trim()];
              })
              .filter(pair => pair && pair[0]))}
          />
        </div>
        <ListField label="Job tags (one per line)" value={product.jobs} onChange={v => set('jobs', v)} rows={4}
          hint="Used by the shop filters: cold-storage, construction, logistics, outdoor." />
      </div>

      <div className="adm-row">
        <button type="button" className="adm-btn" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : 'Save product'}
        </button>
        <Link href="/admin/products" className="adm-btn adm-btn--ghost">Back to products</Link>
      </div>
    </>
  );
}

/**
 * Sale (Dec 2026): put this product on sale, at its own discount. Type the
 * percent off, or the sale price you want and the percent is worked out
 * (whole percents only -- the basket, the badges and the Google feed all
 * work from the percent). Every size's price is shown regular -> sale, and
 * the card as customers see it. Saved with the product.
 */
function SalePanel({ product, onChange }) {
  const sale = product.sale || { on: false, percent: 20 };
  const [saleName, setSaleName] = useState('');
  const [priceText, setPriceText] = useState(null);   // the sale price box while typing
  useEffect(() => { api.content().then(c => setSaleName(c?.['shop.sale']?.title || '')).catch(() => {}); }, []);

  const prices = [...new Set((product.variants || []).map(v => Number(v.price) || 0))].filter(n => n > 0).sort((a, b) => a - b);
  const lowest = prices[0] || 0;
  const pct = Number(sale.percent) || 0;
  const valid = Number.isInteger(pct) && pct >= 1 && pct <= 90;
  const cut = n => Math.floor(Math.round(n * (100 - pct)) / 100) || Math.round(n * (100 - pct)) / 100;   // whole dollars, rounded down, as the shop charges
  const sizesAt = n => (product.variants || []).filter(v => Number(v.price) === n).map(v => v.size || v.color).filter((x, i, a) => x && a.indexOf(x) === i);

  const fromPrice = text => {
    setPriceText(text);
    const v = Number(text);
    if (!lowest || !Number.isFinite(v) || v <= 0) return;
    const p = Math.round((1 - v / lowest) * 100);
    onChange({ ...sale, percent: Math.min(90, Math.max(1, p)) });
  };
  const shownPrice = priceText ?? (lowest && valid ? cut(lowest).toFixed(2) : '');

  return (
    <div className={`adm-panel ps${sale.on ? ' is-on' : ''}`}>
      <div className="ps__head">
        <h2 style={{ margin: 0 }}>Sale</h2>
        <label className="ps__switch">
          <input type="checkbox" checked={sale.on} onChange={e => onChange({ ...sale, on: e.target.checked })} />
          <span>{sale.on ? 'This product is on sale' : 'Put this product on sale'}</span>
        </label>
      </div>
      {!sale.on ? (
        <p className="adm-muted" style={{ margin: '8px 0 0' }}>
          Not on sale: customers pay the regular prices above. Tick the box to give it a discount.
        </p>
      ) : (
        <>
          <div className="ps__inputs">
            <label className="adm-field">
              <span className="adm-label">Discount</span>
              <span className="ps__unit">
                <input className="adm-input" type="number" min={1} max={90} step={1} value={sale.percent}
                       onChange={e => { setPriceText(null); onChange({ ...sale, percent: e.target.value === '' ? '' : Math.round(Number(e.target.value)) }); }} />
                <b>% off</b>
              </span>
            </label>
            <span className="ps__or">or</span>
            <label className="adm-field">
              <span className="adm-label">Sale price{prices.length > 1 ? ` (for the ${price(lowest)} sizes)` : ''}</span>
              <span className="ps__unit">
                <b>$</b>
                <input className="adm-input" type="number" min={0} step="0.01" value={shownPrice}
                       onChange={e => fromPrice(e.target.value)} onBlur={() => setPriceText(null)} />
              </span>
            </label>
          </div>
          {!valid && <p className="notice notice--error" style={{ margin: '10px 0 0' }}>The discount must be a whole number from 1 to 90 percent.</p>}
          {valid && priceText !== null && Number(priceText) > 0 && Math.abs(Number(priceText) - cut(lowest)) >= 0.01 && (
            <p className="adm-muted" style={{ margin: '8px 0 0' }}>
              Discounts are whole percents: that is {pct}% off, so the sale price will be <b>{price(cut(lowest))}</b>.
            </p>
          )}
          {valid && !!prices.length && (
            <>
              <table className="adm-table ps__table">
                <thead><tr><th>Sizes</th><th>Regular price <span className="adm-muted">(shown crossed out)</span></th><th>Sale price</th><th>Customer saves</th></tr></thead>
                <tbody>
                  {prices.map(n => (
                    <tr key={n}>
                      <td>{sizesAt(n).join(', ') || '—'}</td>
                      <td><s>{price(n)}</s></td>
                      <td><b>{price(cut(n))}</b></td>
                      <td>{price(Math.round((n - cut(n)) * 100) / 100)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="ps__preview">
                <span className="adm-muted">Customers see:</span>
                <span className="ps__card"><s>{price(lowest)}</s> <b>{price(cut(lowest))}</b> <em>−{pct}%</em></span>
              </div>
            </>
          )}
          <p className="adm-muted" style={{ margin: '12px 0 0' }}>
            It goes on the Sale page with the other reduced products{saleName ? <> (the “{saleName}” sale)</> : null}, and the discount comes off in the basket.
            Click <b>Save product</b> to put it live.
          </p>
        </>
      )}
    </div>
  );
}

/* The count under the table: how many pieces there are, and what the
   Quantity column means -- orders take from it by themselves. */
function StockNote({ variants }) {
  const counted = variants.filter(v => v.quantity !== '' && v.quantity !== null && v.quantity !== undefined);
  const units = counted.reduce((n, v) => n + (Number(v.quantity) || 0), 0);
  const out = counted.filter(v => Number(v.quantity) === 0).length;
  return (
    <p className="adm-muted adm-stock-note">
      {counted.length
        ? <><strong>{units} {units === 1 ? 'piece' : 'pieces'}</strong> in stock across {counted.length} of {variants.length} sizes{out ? ` · ${out} sold out` : ''}. </>
        : null}
      Type how many pieces of each size you have. Every order takes its pieces off by itself; a cancelled
      order, or a card payment that is never finished, puts them back. A size at 0 shows as sold out on the
      shop. Leave a size empty not to count it. Made-to-measure orders and returns do not change the count:
      add a returned piece back here once you have checked it.
    </p>
  );
}
