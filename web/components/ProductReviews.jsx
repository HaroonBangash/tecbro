'use client';

/**
 * Customer reviews on the product page.
 *
 * Only reviews the admin has approved are shown (server/src/reviews.js);
 * a review written here waits for that approval, and the form says so.
 *
 * - The summary: the average, its stars, how many ratings, and a bar for
 *   each star from 5 down to 1.
 * - A sideways row of the latest reviews, each cut to a few lines.
 * - "Read more reviews" opens all of them in a sheet (full screen on a
 *   phone), with a search, Sort by, Rating and Size, each review in full
 *   with the size the writer bought and a Helpful button.
 * - "Write a review" opens the form.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { formatDate } from '../lib/format';
import { lockScroll, unlockScroll } from '../lib/scroll-lock';

/* -------------------------------------------------------------- pieces */

/** five stars, filled to the value (4.6 fills four and most of the fifth) */
export function Stars({ value, size = 16, label = true }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  const row = cls => (
    <span className={cls} aria-hidden="true">
      {[0, 1, 2, 3, 4].map(i => <Icon key={i} name="star" size={size} filled stroke={0} />)}
    </span>
  );
  return (
    <span className="rv-stars" role={label ? 'img' : undefined}
          aria-label={label ? `${value} out of 5 stars` : undefined}>
      {row('rv-stars__base')}
      <span className="rv-stars__fill" style={{ width: `${pct}%` }}>{row('rv-stars__row')}</span>
    </span>
  );
}

const TINTS = ['#f6d76b', '#f4a48c', '#9fd3c7', '#b7c7f2', '#e3b7e8', '#c9dd8f', '#f2c38f'];
const tint = name => TINTS[[...String(name)].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];

function Byline({ review }) {
  return (
    <p className="rv-by">
      <span className="rv-by__avatar" style={{ background: tint(review.name) }} aria-hidden="true">
        {review.name.trim().charAt(0).toUpperCase()}
      </span>
      <span>{review.name} · {formatDate(review.date)}</span>
    </p>
  );
}

function Summary({ data }) {
  return (
    <div className="rv-summary">
      <div className="rv-summary__score">
        <p className="rv-summary__avg">{data.average.toFixed(1)}</p>
        <Stars value={data.average} size={20} />
        <p className="rv-summary__count">{data.count} {data.count === 1 ? 'rating' : 'ratings'}</p>
      </div>
      <ul className="rv-bars" aria-label="Ratings by stars">
        {data.distribution.map((n, i) => (
          <li key={i}>
            <span className="rv-bars__star">{5 - i}</span>
            <span className="rv-bars__track" aria-hidden="true">
              <span style={{ width: `${data.count ? (n / data.count) * 100 : 0}%` }} />
            </span>
            <span className="sr-only">{5 - i} stars: {n}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* "Helpful" taps are remembered in this browser, one per review */
const HELPED_KEY = 'tecbro-helpful';
const readHelped = () => { try { return new Set(JSON.parse(localStorage.getItem(HELPED_KEY) || '[]')); } catch { return new Set(); } };

function Helpful({ review }) {
  const [done, setDone] = useState(false);
  const [count, setCount] = useState(review.helpful);
  useEffect(() => { setDone(readHelped().has(review.id)); }, [review.id]);
  const tap = async () => {
    if (done) return;
    setDone(true); setCount(c => c + 1);
    try {
      const set = readHelped(); set.add(review.id);
      localStorage.setItem(HELPED_KEY, JSON.stringify([...set].slice(-500)));
    } catch { /* private window: fine */ }
    fetch(`/api/reviews/${review.id}/helpful`, { method: 'POST' }).catch(() => {});
  };
  return (
    <button type="button" className={`rv-helpful${done ? ' is-on' : ''}`} onClick={tap} aria-pressed={done}>
      <Icon name="thumb" size={15} />Helpful{count > 0 ? ` (${count})` : ''}
    </button>
  );
}

/* ----------------------------------------------------- a sheet / dialog */

function Sheet({ title, onClose, children, wide = false }) {
  const box = useRef(null);
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    lockScroll();
    box.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); unlockScroll(); };
  }, [onClose]);
  return createPortal(
    <div className="rv-sheet" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className={`rv-sheet__panel${wide ? ' rv-sheet__panel--wide' : ''}`}
           role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} data-lenis-prevent="">
        <button type="button" className="rv-sheet__close" onClick={onClose} aria-label="Close">
          <Icon name="close" size={18} />
        </button>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------- all reviews */

const SORTS = [
  ['recent', 'Most recent'],
  ['high', 'Highest rated'],
  ['low', 'Lowest rated'],
  ['helpful', 'Most helpful'],
];

function AllReviews({ data, onClose, onWrite }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('recent');
  const [stars, setStars] = useState('');
  const [size, setSize] = useState('');
  const sizes = useMemo(() => [...new Set(data.items.map(r => r.size).filter(Boolean))], [data.items]);

  const shown = useMemo(() => {
    const words = q.trim().toLowerCase();
    const list = data.items.filter(r =>
      (!words || `${r.body} ${r.name}`.toLowerCase().includes(words))
      && (!stars || r.rating === Number(stars))
      && (!size || r.size === size));
    const by = {
      recent: (a, b) => b.date.localeCompare(a.date),
      high: (a, b) => b.rating - a.rating || b.date.localeCompare(a.date),
      low: (a, b) => a.rating - b.rating || b.date.localeCompare(a.date),
      helpful: (a, b) => b.helpful - a.helpful || b.date.localeCompare(a.date),
    }[sort];
    return [...list].sort(by);
  }, [data.items, q, sort, stars, size]);

  return (
    <Sheet title="Reviews" onClose={onClose} wide>
      <h2 className="rv-sheet__title">Reviews</h2>
      <Summary data={data} />
      <label className="rv-search">
        <Icon name="search" size={18} />
        <span className="sr-only">Search the reviews</span>
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search" />
      </label>
      <div className="rv-filters">
        <label className="rv-select">
          <span className="sr-only">Sort by</span>
          <select value={sort} onChange={e => setSort(e.target.value)}>
            {SORTS.map(([v, l]) => <option key={v} value={v}>{v === 'recent' ? 'Sort by' : l}</option>)}
          </select>
          <Icon name="chevron" size={13} stroke={2.2} />
        </label>
        <label className="rv-select">
          <span className="sr-only">Rating</span>
          <select value={stars} onChange={e => setStars(e.target.value)}>
            <option value="">Rating</option>
            {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} star{n > 1 ? 's' : ''}</option>)}
          </select>
          <Icon name="chevron" size={13} stroke={2.2} />
        </label>
        {sizes.length > 0 && (
          <label className="rv-select">
            <span className="sr-only">Size</span>
            <select value={size} onChange={e => setSize(e.target.value)}>
              <option value="">Size</option>
              {sizes.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <Icon name="chevron" size={13} stroke={2.2} />
          </label>
        )}
      </div>

      {shown.length ? (
        <ul className="rv-list">
          {shown.map(r => (
            <li key={r.id} className="rv-card rv-card--full">
              <Stars value={r.rating} size={18} />
              {r.size && <p className="rv-card__size">Size {r.size}</p>}
              <p className="rv-card__body">{r.body}</p>
              <div className="rv-card__foot">
                <Byline review={r} />
                <Helpful review={r} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rv-none">No reviews match. Try another search or filter.</p>
      )}
      <button type="button" className="btn btn--ghost btn--block rv-sheet__write" onClick={onWrite}>Write a review</button>
    </Sheet>
  );
}

/* ------------------------------------------------------------ the form */

function WriteReview({ product, onClose }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [form, setForm] = useState({ name: '', email: '', size: '', body: '', website: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const sizes = product.sizes || [];
  const set = k => e => { setForm(f => ({ ...f, [k]: e.target.value })); setErrors(x => ({ ...x, [k]: undefined, form: undefined })); };

  async function submit(e) {
    e.preventDefault();
    const local = {};
    if (!rating) local.rating = 'Choose from one to five stars.';
    if (form.name.trim().length < 2) local.name = 'Add your name.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) local.email = 'Add a valid email address.';
    if (form.body.trim().length < 10) local.body = 'Tell us a little more: at least 10 characters.';
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/products/${product.slug}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, rating }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setErrors(data.errors || { form: data.error || 'That did not go through. Please try again.' }); return; }
      setSent(true);
    } catch {
      setErrors({ form: 'That did not go through. Check your connection and try again.' });
    } finally {
      setBusy(false);
    }
  }

  /* an <em>, not a <span>: the form styles every span straight inside a .field as its label */
  const err = k => errors[k] && <em className="rv-form__error" id={`rv-err-${k}`} role="alert">{errors[k]}</em>;

  return (
    <Sheet title="Write a review" onClose={onClose}>
      <h2 className="rv-sheet__title">Write a review</h2>
      <p className="rv-form__for">{product.title}</p>
      {sent ? (
        <div className="rv-sent" role="status">
          <Icon name="check" size={26} />
          <p><strong>Thank you for your review.</strong></p>
          <p>It will appear on this page once our team has checked it.</p>
          <button type="button" className="btn" onClick={onClose}>Done</button>
        </div>
      ) : (
        <form className="rv-form" onSubmit={submit} noValidate>
          <fieldset className="rv-form__stars">
            <legend>Your rating</legend>
            <div onMouseLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5].map(n => (
                <button key={n} type="button" aria-label={`${n} star${n > 1 ? 's' : ''}`} aria-pressed={rating === n}
                        className={(hover || rating) >= n ? 'is-on' : ''}
                        onMouseEnter={() => setHover(n)} onClick={() => { setRating(n); setErrors(x => ({ ...x, rating: undefined })); }}>
                  <Icon name="star" size={30} filled stroke={0} />
                </button>
              ))}
            </div>
            {err('rating')}
          </fieldset>

          <label className="field">
            <span>Your name</span>
            <input value={form.name} onChange={set('name')} maxLength={40} autoComplete="name"
                   aria-invalid={!!errors.name} aria-describedby={errors.name ? 'rv-err-name' : undefined} />
            {err('name')}
          </label>
          <label className="field">
            <span>Email <small>(not shown on the site)</small></span>
            <input type="email" value={form.email} onChange={set('email')} maxLength={160} autoComplete="email"
                   aria-invalid={!!errors.email} aria-describedby={errors.email ? 'rv-err-email' : undefined} />
            {err('email')}
          </label>
          {sizes.length > 1 && (
            <label className="field">
              <span>Size you bought <small>(optional)</small></span>
              <select value={form.size} onChange={set('size')}>
                <option value="">Choose a size</option>
                {sizes.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              {err('size')}
            </label>
          )}
          <label className="field">
            <span>Your review</span>
            <textarea rows={5} value={form.body} onChange={set('body')} maxLength={2000}
                      placeholder="How does it fit, how warm is it, how has it held up?"
                      aria-invalid={!!errors.body} aria-describedby={errors.body ? 'rv-err-body' : undefined} />
            {err('body')}
          </label>
          {/* left empty by people; a bot fills it in */}
          <input className="rv-form__trap" tabIndex={-1} autoComplete="off" aria-hidden="true"
                 name="website" value={form.website} onChange={set('website')} />
          {errors.form && <p className="notice notice--error" role="alert">{errors.form}</p>}
          <button type="submit" className="btn btn--block" disabled={busy}>{busy ? 'Sending…' : 'Send review'}</button>
          <p className="fineprint">Reviews are checked by our team before they appear.</p>
        </form>
      )}
    </Sheet>
  );
}

/* ------------------------------------------------------------- the block */

export default function ProductReviews({ product, data }) {
  const [open, setOpen] = useState(null);   // 'all' | 'write' | null

  if (!data) return <p className="rv-none">Loading reviews…</p>;

  return (
    <div className="rv">
      {data.count > 0 ? (<>
        <Summary data={data} />
        <ul className="rv-row" aria-label="Latest reviews" data-lenis-prevent-wheel="">
          {data.items.slice(0, 8).map(r => (
            <li key={r.id} className="rv-card">
              <Stars value={r.rating} size={15} />
              <p className="rv-card__body rv-card__body--clamp">{r.body}</p>
              <Byline review={r} />
            </li>
          ))}
        </ul>
        <div className="rv-actions">
          <button type="button" className="rv-more" onClick={() => setOpen('all')}>Read more reviews</button>
          <button type="button" className="rv-write" onClick={() => setOpen('write')}>
            <Icon name="plus" size={15} />Write a review
          </button>
        </div>
      </>) : (
        <div className="rv-empty">
          <p><strong>No reviews yet.</strong> Bought this? Tell other customers what you think.</p>
          <button type="button" className="rv-more" onClick={() => setOpen('write')}>Write a review</button>
        </div>
      )}

      {open === 'all' && <AllReviews data={data} onClose={() => setOpen(null)} onWrite={() => setOpen('write')} />}
      {open === 'write' && <WriteReview product={product} onClose={() => setOpen(null)} />}
    </div>
  );
}
