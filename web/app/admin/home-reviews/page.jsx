'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '../../../lib/admin';
import { imageUrl } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';

/**
 * Homepage reviews (Dec 2026): the fanned cards in the green reviews band on
 * the homepage (ReviewCards.jsx, ReviewFan.jsx). Each card is a name, a date,
 * stars, the words, optionally the product it is about, and a picture -- one
 * uploaded here (a cut-out standing on the card's grey backdrop, or a whole
 * photo filling it: server/src/routes/home-reviews.js) or else the product's
 * own photo.
 *
 * All of it is the `home.reviews` content block, saved in one go. Reviews
 * flagged `placeholder` are samples written for the pitch, not from real
 * customers; they are marked here so they can be replaced.
 *
 * The product-page reviews customers send are a different thing: Reviews.
 */

const KEY = 'home.reviews';

const today = () => new Date().toISOString().slice(0, 10);
const blank = () => ({ enabled: true, stars: 5, name: '', date: today(), quote: '', productSlug: '' });

export default function AdminHomeReviews() {
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [products, setProducts] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [flashNode, say] = useFlash();

  useEffect(() => {
    api.content().then(c => {
      const b = c?.[KEY] || { heading: 'Real work. Real reviews.', items: [] };
      setSaved(b); setDraft(structuredClone(b));
    }).catch(err => setError(err.message));
    api.products().then(p => setProducts([...p].sort((a, b) => a.title.localeCompare(b.title)))).catch(() => {});
  }, []);

  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(saved);
  useEffect(() => {
    if (!dirty) return;
    const warn = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!draft) return <p className="adm-muted">Loading…</p>;

  const items = draft.items || [];
  const bySlug = new Map(products.map(p => [p.slug, p]));
  const setItems = next => setDraft(d => ({ ...d, items: next }));
  const update = (i, patch) => setItems(items.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const move = (i, by) => {
    const to = i + by;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    [next[i], next[to]] = [next[to], next[i]];
    setItems(next);
  };
  const showing = items.filter(r => r.enabled !== false && r.quote && (r.image || bySlug.has(r.productSlug))).length;
  const samples = items.filter(r => r.placeholder).length;
  const summaryOn = draft.showSummary !== false && Number(draft.rating) > 0 && Number(draft.count) > 0;

  async function save() {
    const bad = items.findIndex(r => r.enabled !== false && (!r.name?.trim() || !r.quote?.trim() || !(r.image || r.productSlug)));
    if (bad >= 0) { say(`Review ${bad + 1} needs a name, the review words, and a product or a picture (or switch it off).`, true); return; }
    setSaving(true);
    try {
      await api.saveContent(KEY, draft);
      setSaved(structuredClone(draft));
      say('Reviews saved — the homepage updates within 30 seconds');
    } catch (err) {
      say(err.message, true);
    } finally {
      setSaving(false);
    }
  }

  const SaveBtn = () => (
    <button type="button" className="adm-btn" onClick={save} disabled={saving || !dirty}>
      {saving ? 'Saving…' : dirty ? 'Save reviews' : 'Saved'}
    </button>
  );

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Homepage reviews</h1>
          <p className="adm-muted">
            The review cards in the green band on the homepage. {items.length} review{items.length === 1 ? '' : 's'}, {showing} showing.
            {' '}(Reviews customers send from product pages are under <a href="/admin/reviews">Reviews</a>.)
          </p>
        </div>
        <div className="adm-row" style={{ gap: 10 }}>
          <a className="adm-btn adm-btn--ghost" href="/#reviews-heading" target="_blank" rel="noopener">View on homepage ↗</a>
          <SaveBtn />
        </div>
      </div>

      {samples > 0 && (
        <div className="notice hr__notice">
          <b>{samples} of these {samples === 1 ? 'is a sample review' : 'are sample reviews'}</b>, written to show how the section looks — not from real customers.
          Replace {samples === 1 ? 'it' : 'them'} with real reviews (or switch {samples === 1 ? 'it' : 'them'} off) before relying on this section. When you have edited one into a real customer&rsquo;s review, press &ldquo;It&rsquo;s a real review now&rdquo; on it.
        </div>
      )}

      <div className="adm-panel">
        <h2>The section</h2>
        <div className="hr__two">
          <label className="adm-field"><span className="adm-label">Heading</span>
            <input className="adm-input" value={draft.heading || ''} placeholder="Customer reviews" onChange={e => setDraft(d => ({ ...d, heading: e.target.value }))} /></label>
          <div className="adm-field">
            <label className="adm-row" style={{ gap: 7, marginBottom: 8 }}>
              <input type="checkbox" checked={draft.showSummary !== false} onChange={e => setDraft(d => ({ ...d, showSummary: e.target.checked }))} />
              <span className="adm-label" style={{ margin: 0 }}>Show the overall rating under the heading</span>
            </label>
            <div className="adm-row" style={{ gap: 10, opacity: draft.showSummary === false ? .5 : 1 }}>
              <label className="adm-row" style={{ gap: 6 }}>Rating
                <input className="adm-input" type="number" min={0} max={5} step={0.1} style={{ width: 80 }} value={draft.rating ?? ''}
                       onChange={e => setDraft(d => ({ ...d, rating: e.target.value === '' ? '' : Math.min(5, Math.max(0, Number(e.target.value))) }))} />
              </label>
              <label className="adm-row" style={{ gap: 6 }}>from
                <input className="adm-input" type="number" min={0} step={1} style={{ width: 96 }} value={draft.count ?? ''}
                       onChange={e => setDraft(d => ({ ...d, count: e.target.value === '' ? '' : Math.max(0, Math.round(Number(e.target.value))) }))} />
                reviews
              </label>
            </div>
            <span className="adm-muted hr__small">
              {summaryOn ? `Shows “${Number(draft.rating).toFixed(1)} ★ Based on ${draft.count} reviews”.` : 'Not shown.'} Use your real figures: the rating and number of reviews customers have actually given.
            </span>
          </div>
        </div>
      </div>

      {items.map((r, i) => (
        <Review key={i} review={r} index={i} count={items.length} products={products} product={bySlug.get(r.productSlug)} say={say}
                onChange={patch => update(i, patch)} onMove={by => move(i, by)}
                onRemove={() => { if (window.confirm(`Delete the review by ${r.name || 'this customer'}? It goes when you save.`)) setItems(items.filter((_, n) => n !== i)); }} />
      ))}

      <div className="adm-row" style={{ gap: 10, marginTop: 4 }}>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setItems([blank(), ...items])}>+ Add a review (at the top)</button>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setItems([...items, blank()])}>+ Add a review (at the end)</button>
        <SaveBtn />
      </div>
      <p className="adm-muted" style={{ marginTop: 14 }}>
        New words show in English on the Spanish homepage until they are translated on the Spanish page.
      </p>
    </>
  );
}

function Review({ review: r, index: i, count, products, product, onChange, onMove, onRemove, say }) {
  const on = r.enabled !== false;
  const gone = r.productSlug && !product;
  return (
    <section className={`adm-panel hr${on ? '' : ' is-off'}`}>
      <div className="hr__head">
        <h2>
          Review {i + 1}{r.name ? <span className="adm-muted"> — {r.name}</span> : null}
          {r.placeholder && <span className="adm-pill adm-pill--pending hr__sample">Sample</span>}
        </h2>
        <div className="adm-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {r.placeholder && (
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onChange({ placeholder: undefined })}>It&rsquo;s a real review now</button>
          )}
          <label className="adm-row bn__show">
            <input type="checkbox" checked={on} onChange={e => onChange({ enabled: e.target.checked })} />
            <span>Show on the website</span>
          </label>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onMove(-1)} disabled={i === 0}>▲ Earlier</button>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onMove(1)} disabled={i === count - 1}>▼ Later</button>
          <button type="button" className="adm-btn adm-btn--danger" onClick={onRemove}>Delete</button>
        </div>
      </div>

      <div className="hr__grid">
        <Card review={r} product={product} />

        <div className="hr__fields">
          <div className="hr__three">
            <label className="adm-field"><span className="adm-label">Customer&rsquo;s name</span>
              <input className="adm-input" value={r.name || ''} placeholder="e.g. Jamal W." onChange={e => onChange({ name: e.target.value })} /></label>
            <label className="adm-field"><span className="adm-label">Date</span>
              <input className="adm-input" type="date" value={/^\d{4}-\d{2}-\d{2}$/.test(r.date || '') ? r.date : ''} onChange={e => onChange({ date: e.target.value })} /></label>
            <div className="adm-field"><span className="adm-label">Stars</span>
              <div className="hr__stars" role="radiogroup" aria-label="Stars">
                {[1, 2, 3, 4, 5].map(n => (
                  <button key={n} type="button" role="radio" aria-checked={(r.stars ?? 5) === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
                          className={n <= (r.stars ?? 5) ? 'is-on' : ''} onClick={() => onChange({ stars: n })}>★</button>
                ))}
              </div>
            </div>
          </div>
          <label className="adm-field"><span className="adm-label">What they said</span>
            <textarea className="adm-textarea" rows={3} value={r.quote || ''} onChange={e => onChange({ quote: e.target.value })} /></label>
          <label className="adm-field"><span className="adm-label">Product it is about <span className="adm-muted">(optional: shown as a link on the card)</span></span>
            <select className="adm-select" value={r.productSlug || ''} onChange={e => onChange({ productSlug: e.target.value })}>
              <option value="">— No product —</option>
              {gone && <option value={r.productSlug}>{r.productSlug} (no longer in the shop)</option>}
              {products.map(p => <option key={p.slug} value={p.slug}>{p.title}{p.published ? '' : ' (hidden)'}</option>)}
            </select>
            {gone && <span className="adm-muted hr__small">That product is no longer in the shop: choose another, or none.</span>}
          </label>
          <Picture review={r} product={product} onChange={onChange} say={say} />
        </div>
      </div>
    </section>
  );
}

/* the card's picture: an upload, or the product's own photo */
function Picture({ review: r, product, onChange, say }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [keep, setKeep] = useState(false);
  async function pick(file) {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append('keep', keep ? '1' : '0');
      form.append('file', file);
      const res = await fetch('/api/admin/home-reviews/photo', { method: 'POST', body: form, credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Upload failed (${res.status})`);
      onChange({ image: data.name, imageW: data.width, imageH: data.height, imageFit: data.fit });
      say(data.fit === 'cutout'
        ? 'Picture uploaded — its plain background was taken out, so it stands on the card’s grey backdrop. Save reviews to put it live.'
        : 'Picture uploaded — it fills the card’s picture. Save reviews to put it live.');
    } catch (err) {
      say(err.message, true);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  return (
    <div className="adm-field">
      <span className="adm-label">Picture</span>
      <p className="adm-muted hr__small" style={{ margin: '0 0 8px' }}>
        {r.image
          ? (r.imageFit === 'fill' ? 'Your uploaded photo, filling the card’s picture.' : 'Your uploaded picture, standing on the card’s grey backdrop.')
          : product ? 'The product’s own photo. Upload one to use a different picture (a product shot, or the customer’s own photo).'
          : 'None yet: upload one, or choose a product to use its photo.'}
      </p>
      <div className="adm-row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={() => input.current?.click()} disabled={busy}>
          {busy ? 'Uploading…' : r.image ? 'Replace picture' : 'Upload a picture'}
        </button>
        {r.image && (
          <>
            <button type="button" className="adm-btn adm-btn--ghost" disabled={busy}
                    onClick={() => onChange({ imageFit: r.imageFit === 'fill' ? 'cutout' : 'fill' })}
                    title={r.imageFit === 'fill' ? 'Show it whole on the grey backdrop instead' : 'Make it fill the picture instead'}>
              {r.imageFit === 'fill' ? 'Show whole on grey' : 'Fill the picture'}
            </button>
            <button type="button" className="adm-btn adm-btn--ghost" disabled={busy}
                    onClick={() => onChange({ image: undefined, imageW: undefined, imageH: undefined, imageFit: undefined })}>
              {product ? 'Use the product’s photo' : 'Remove picture'}
            </button>
          </>
        )}
      </div>
      <label className="adm-row hr__small" style={{ gap: 6, marginTop: 8 }}>
        <input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} />
        <span>Keep the photo&rsquo;s background when I upload (otherwise a plain white or grey background is taken out)</span>
      </label>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={e => pick(e.target.files?.[0])} />
    </div>
  );
}

/* the card as the homepage draws it, small */
function Card({ review: r, product }) {
  const src = r.image || product?.images?.[0];
  const fill = r.image && r.imageFit === 'fill';
  const zoom = r.image && !fill && r.imageW > 0 && r.imageH > 0 ? Math.min(1.5, Math.max(1.05, 0.6 / (r.imageW / r.imageH))) : 1;
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(r.date || '');
  return (
    <figure className="hr__card" aria-label="Preview of the card">
      <div className={`hr__pic${fill ? ' hr__pic--fill' : ''}`}>
        {src ? <img src={imageUrl(src)} alt="" style={fill ? undefined : { height: `${93 * zoom}%` }} /> : <span className="adm-muted">No picture</span>}
        <span className="hr__tag">{r.name || 'Name'} · <span className="hr__tagstars">{'★'.repeat(r.stars ?? 5)}<span>{'★'.repeat(5 - (r.stars ?? 5))}</span></span></span>
      </div>
      {product && <p className="hr__prod"><span>Product:</span> {product.title}</p>}
      <p className="hr__quote">{r.quote || 'What they said…'}</p>
      {date && <p className="hr__date">{new Date(Date.UTC(+date[1], +date[2] - 1, +date[3])).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}</p>}
    </figure>
  );
}
