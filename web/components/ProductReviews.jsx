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
import { useT, useLocale } from '../lib/i18n/client';
import { serverText, serverErrors } from '../lib/i18n/config';

/* -------------------------------------------------------------- pieces */

/** five stars, filled to the value (4.6 fills four and most of the fifth) */
export function Stars({ value, size = 16, label = true }) {
  const t = useT();
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  const row = cls => (
    <span className={cls} aria-hidden="true">
      {[0, 1, 2, 3, 4].map(i => <Icon key={i} name="star" size={size} filled stroke={0} />)}
    </span>
  );
  return (
    <span className="rv-stars" role={label ? 'img' : undefined}
          aria-label={label ? t('{value} out of 5 stars', { value }) : undefined}>
      {row('rv-stars__base')}
      <span className="rv-stars__fill" style={{ width: `${pct}%` }}>{row('rv-stars__row')}</span>
    </span>
  );
}

const TINTS = ['#f6d76b', '#f4a48c', '#9fd3c7', '#b7c7f2', '#e3b7e8', '#c9dd8f', '#f2c38f'];
const tint = name => TINTS[[...String(name)].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];

function Byline({ review }) {
  const locale = useLocale();
  return (
    <p className="rv-by">
      <span className="rv-by__avatar" style={{ background: tint(review.name) }} aria-hidden="true">
        {review.name.trim().charAt(0).toUpperCase()}
      </span>
      <span>{review.name} · {formatDate(review.date, locale)}</span>
    </p>
  );
}

function Summary({ data }) {
  const t = useT();
  return (
    <div className="rv-summary">
      <div className="rv-summary__score">
        <p className="rv-summary__avg">{data.average.toFixed(1)}</p>
        <Stars value={data.average} size={20} />
        <p className="rv-summary__count">{data.count === 1 ? t('1 rating') : t('{count} ratings', { count: data.count })}</p>
      </div>
      <ul className="rv-bars" aria-label={t('Ratings by stars')}>
        {data.distribution.map((n, i) => (
          <li key={i}>
            <span className="rv-bars__star">{5 - i}</span>
            <span className="rv-bars__track" aria-hidden="true">
              <span style={{ width: `${data.count ? (n / data.count) * 100 : 0}%` }} />
            </span>
            <span className="sr-only">{t('{stars} stars: {n}', { stars: 5 - i, n })}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------- customers' photos
   (Dec 2026) the photos a customer added to their review: small squares
   under the words; a tap opens them full screen, with arrows between them. */
function ReviewPhotos({ review, max = 3 }) {
  const t = useT();
  const [at, setAt] = useState(-1);
  const list = review.photos || [];
  if (!list.length) return null;
  return (
    <>
      <div className="rv-photos">
        {list.slice(0, max).map((src, i) => (
          <button key={src} type="button" className="rv-photos__one" onClick={() => setAt(i)}
                  aria-label={t('Photo {n} from {name}', { n: i + 1, name: review.name })}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" loading="lazy" decoding="async" />
            {i === max - 1 && list.length > max && <span>+{list.length - max}</span>}
          </button>
        ))}
      </div>
      {at >= 0 && <PhotoViewer list={list} at={at} setAt={setAt} name={review.name} />}
    </>
  );
}

function PhotoViewer({ list, at, setAt, name }) {
  const t = useT();
  const close = () => setAt(-1);
  useEffect(() => {
    /* first, so Escape closes the photo and not the reviews sheet under it */
    const onKey = e => {
      if (e.key === 'Escape') { e.stopPropagation(); setAt(-1); }
      if (e.key === 'ArrowRight') setAt(i => (i + 1) % list.length);
      if (e.key === 'ArrowLeft') setAt(i => (i - 1 + list.length) % list.length);
    };
    window.addEventListener('keydown', onKey, true);
    lockScroll();
    return () => { window.removeEventListener('keydown', onKey, true); unlockScroll(); };
  }, [list.length, setAt]);
  return createPortal(
    <div className="rv-viewer" role="dialog" aria-modal="true" aria-label={t('Photo {n} from {name}', { n: at + 1, name })}
         onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={list[at]} alt={t('Photo {n} from {name}', { n: at + 1, name })} />
      <button type="button" className="rv-viewer__close" onClick={close} aria-label={t('Close')} autoFocus><Icon name="close" size={20} /></button>
      {list.length > 1 && (<>
        <button type="button" className="rv-viewer__nav rv-viewer__nav--prev" onClick={() => setAt((at - 1 + list.length) % list.length)} aria-label={t('Previous')}><Icon name="back" size={20} /></button>
        <button type="button" className="rv-viewer__nav rv-viewer__nav--next" onClick={() => setAt((at + 1) % list.length)} aria-label={t('Next')}><Icon name="forward" size={20} /></button>
        <p className="rv-viewer__count">{at + 1} / {list.length}</p>
      </>)}
    </div>,
    document.body,
  );
}

/* "Helpful" taps are remembered in this browser, one per review */
const HELPED_KEY = 'tecbro-helpful';
const readHelped = () => { try { return new Set(JSON.parse(localStorage.getItem(HELPED_KEY) || '[]')); } catch { return new Set(); } };

function Helpful({ review }) {
  const t = useT();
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
      <Icon name="thumb" size={15} />{t('Helpful')}{count > 0 ? ` (${count})` : ''}
    </button>
  );
}

/* ----------------------------------------------------- a sheet / dialog */

function Sheet({ title, onClose, children, wide = false }) {
  const t = useT();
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
        <button type="button" className="rv-sheet__close" onClick={onClose} aria-label={t('Close')}>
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
  const t = useT();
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
    <Sheet title={t('Reviews')} onClose={onClose} wide>
      <h2 className="rv-sheet__title">{t('Reviews')}</h2>
      <Summary data={data} />
      <label className="rv-search">
        <Icon name="search" size={18} />
        <span className="sr-only">{t('Search the reviews')}</span>
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('Search')} />
      </label>
      <div className="rv-filters">
        <label className="rv-select">
          <span className="sr-only">{t('Sort by')}</span>
          <select value={sort} onChange={e => setSort(e.target.value)}>
            {SORTS.map(([v, l]) => <option key={v} value={v}>{v === 'recent' ? t('Sort by') : t(l)}</option>)}
          </select>
          <Icon name="chevron" size={13} stroke={2.2} />
        </label>
        <label className="rv-select">
          <span className="sr-only">{t('Rating')}</span>
          <select value={stars} onChange={e => setStars(e.target.value)}>
            <option value="">{t('Rating')}</option>
            {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n > 1 ? t('{n} stars', { n }) : t('1 star')}</option>)}
          </select>
          <Icon name="chevron" size={13} stroke={2.2} />
        </label>
        {sizes.length > 0 && (
          <label className="rv-select">
            <span className="sr-only">{t('Size')}</span>
            <select value={size} onChange={e => setSize(e.target.value)}>
              <option value="">{t('Size')}</option>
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
              {r.size && <p className="rv-card__size">{t('Size {size}', { size: r.size })}</p>}
              <p className="rv-card__body">{r.body}</p>
              <ReviewPhotos review={r} max={6} />
              <div className="rv-card__foot">
                <Byline review={r} />
                <Helpful review={r} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rv-none">{t('No reviews match. Try another search or filter.')}</p>
      )}
      <button type="button" className="btn btn--ghost btn--block rv-sheet__write" onClick={onWrite}>{t('Write a review')}</button>
    </Sheet>
  );
}

/* ------------------------------------------------------------ the form */

function WriteReview({ product, onClose }) {
  const t = useT();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [form, setForm] = useState({ name: '', email: '', size: '', body: '', website: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [photos, setPhotos] = useState([]);   // [{ file, url }], at most 3
  const fileRef = useRef(null);
  const sizes = product.sizes || [];
  useEffect(() => () => photos.forEach(p => URL.revokeObjectURL(p.url)), []);   // eslint-disable-line react-hooks/exhaustive-deps

  /* a phone photo is 3-8MB: made smaller here (2000px, JPEG) before it is
     sent, which also turns an iPhone's HEIC into a JPEG; if the browser
     cannot, the file goes as it is and the server judges it */
  const shrink = async file => {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      bmp.close?.();
      const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.88));
      return blob ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
    } catch { return file; }
  };
  async function addPhotos(e) {
    const picked = [...(e.target.files || [])];
    e.target.value = '';
    const room = 3 - photos.length;
    if (picked.length > room) setErrors(x => ({ ...x, photos: t('Up to 3 photos.') }));
    const ok = [];
    for (const f of picked.slice(0, Math.max(0, room))) {
      if (!/^image\//.test(f.type) && !/\.(heic|heif)$/i.test(f.name)) { setErrors(x => ({ ...x, photos: t('Add photos only (JPG, PNG or WebP).') })); continue; }
      if (f.size > 25 * 1024 * 1024) { setErrors(x => ({ ...x, photos: t('That photo is too large.') })); continue; }
      const small = await shrink(f);
      if (small.size > 10 * 1024 * 1024) { setErrors(x => ({ ...x, photos: t('That photo is too large.') })); continue; }
      ok.push({ file: small, url: URL.createObjectURL(small) });
    }
    if (ok.length) { setPhotos(p => [...p, ...ok].slice(0, 3)); if (picked.length <= room) setErrors(x => ({ ...x, photos: undefined })); }
  }
  const dropPhoto = i => setPhotos(p => { URL.revokeObjectURL(p[i].url); return p.filter((_, n) => n !== i); });
  const set = k => e => { setForm(f => ({ ...f, [k]: e.target.value })); setErrors(x => ({ ...x, [k]: undefined, form: undefined })); };

  async function submit(e) {
    e.preventDefault();
    const local = {};
    if (!rating) local.rating = t('Choose from one to five stars.');
    if (form.name.trim().length < 2) local.name = t('Add your name.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) local.email = t('Add a valid email address.');
    if (form.body.trim().length < 10) local.body = t('Tell us a little more: at least 10 characters.');
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      /* a form, so the photos can come with it */
      const body = new FormData();
      for (const [k, v] of Object.entries({ ...form, rating })) body.append(k, String(v));
      photos.forEach(p => body.append('photos', p.file, p.file.name));
      const res = await fetch(`/api/products/${product.slug}/reviews`, { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setErrors(serverErrors(t, data.errors) || { form: serverText(t, data.error) || t('That did not go through. Please try again.') }); return; }
      setSent(true);
    } catch {
      setErrors({ form: t('That did not go through. Check your connection and try again.') });
    } finally {
      setBusy(false);
    }
  }

  /* an <em>, not a <span>: the form styles every span straight inside a .field as its label */
  const err = k => errors[k] && <em className="rv-form__error" id={`rv-err-${k}`} role="alert">{errors[k]}</em>;

  return (
    <Sheet title={t('Write a review')} onClose={onClose}>
      <h2 className="rv-sheet__title">{t('Write a review')}</h2>
      <p className="rv-form__for">{product.title}</p>
      {sent ? (
        <div className="rv-sent" role="status">
          <Icon name="check" size={26} />
          <p><strong>{t('Thank you for your review.')}</strong></p>
          <p>{t('It will appear on this page once our team has checked it.')}</p>
          <button type="button" className="btn" onClick={onClose}>{t('Done')}</button>
        </div>
      ) : (
        <form className="rv-form" onSubmit={submit} noValidate>
          <fieldset className="rv-form__stars">
            <legend>{t('Your rating')}</legend>
            <div onMouseLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5].map(n => (
                <button key={n} type="button" aria-label={n > 1 ? t('{n} stars', { n }) : t('1 star')} aria-pressed={rating === n}
                        className={(hover || rating) >= n ? 'is-on' : ''}
                        onMouseEnter={() => setHover(n)} onClick={() => { setRating(n); setErrors(x => ({ ...x, rating: undefined })); }}>
                  <Icon name="star" size={30} filled stroke={0} />
                </button>
              ))}
            </div>
            {err('rating')}
          </fieldset>

          <label className="field">
            <span>{t('Your name')}</span>
            <input value={form.name} onChange={set('name')} maxLength={40} autoComplete="name"
                   aria-invalid={!!errors.name} aria-describedby={errors.name ? 'rv-err-name' : undefined} />
            {err('name')}
          </label>
          <label className="field">
            <span>{t('Email')} <small>{t('(not shown on the site)')}</small></span>
            <input type="email" value={form.email} onChange={set('email')} maxLength={160} autoComplete="email"
                   aria-invalid={!!errors.email} aria-describedby={errors.email ? 'rv-err-email' : undefined} />
            {err('email')}
          </label>
          {sizes.length > 1 && (
            <label className="field">
              <span>{t('Size you bought')} <small>{t('(optional)')}</small></span>
              <select value={form.size} onChange={set('size')}>
                <option value="">{t('Choose a size')}</option>
                {sizes.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              {err('size')}
            </label>
          )}
          <label className="field">
            <span>{t('Your review')}</span>
            <textarea rows={5} value={form.body} onChange={set('body')} maxLength={2000}
                      placeholder={t('How does it fit, how warm is it, how has it held up?')}
                      aria-invalid={!!errors.body} aria-describedby={errors.body ? 'rv-err-body' : undefined} />
            {err('body')}
          </label>
          <div className="field rv-addphotos">
            <span>{t('Photos')} <small>{t('(optional, up to 3)')}</small></span>
            <p className="rv-addphotos__why">{t('Show other customers what you received: the product on you, or at work.')}</p>
            <div className="rv-addphotos__row">
              {photos.map((p, i) => (
                <span key={p.url} className="rv-addphotos__one">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={t('Your photo {n}', { n: i + 1 })} />
                  <button type="button" onClick={() => dropPhoto(i)} aria-label={t('Remove photo {n}', { n: i + 1 })}><Icon name="close" size={13} /></button>
                </span>
              ))}
              {photos.length < 3 && (
                <button type="button" className="rv-addphotos__add" onClick={() => fileRef.current?.click()}>
                  <Icon name="plus" size={20} /><span>{t('Add photos')}</span>
                </button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={addPhotos} />
            {err('photos')}
          </div>
          {/* left empty by people; a bot fills it in */}
          <input className="rv-form__trap" tabIndex={-1} autoComplete="off" aria-hidden="true"
                 name="website" value={form.website} onChange={set('website')} />
          {errors.form && <p className="notice notice--error" role="alert">{errors.form}</p>}
          <button type="submit" className="btn btn--block" disabled={busy}>{busy ? t('Sending…') : t('Send review')}</button>
          <p className="fineprint">{t('Reviews are checked by our team before they appear.')}</p>
        </form>
      )}
    </Sheet>
  );
}

/* ------------------------------------------------------------- the block */

export default function ProductReviews({ product, data }) {
  const [open, setOpen] = useState(null);   // 'all' | 'write' | null
  const t = useT();

  if (!data) return <p className="rv-none">{t('Loading reviews…')}</p>;

  return (
    <div className="rv">
      {data.count > 0 ? (<>
        <Summary data={data} />
        <ul className="rv-row" aria-label={t('Latest reviews')} data-lenis-prevent-wheel="">
          {data.items.slice(0, 8).map(r => (
            <li key={r.id} className="rv-card">
              <Stars value={r.rating} size={15} />
              <p className="rv-card__body rv-card__body--clamp">{r.body}</p>
              <ReviewPhotos review={r} />
              <Byline review={r} />
            </li>
          ))}
        </ul>
        <div className="rv-actions">
          <button type="button" className="rv-more" onClick={() => setOpen('all')}>{t('Read more reviews')}</button>
          <button type="button" className="rv-write" onClick={() => setOpen('write')}>
            <Icon name="plus" size={15} />{t('Write a review')}
          </button>
        </div>
      </>) : (
        <div className="rv-empty">
          <p><strong>{t('No reviews yet.')}</strong> {t('Bought this? Tell other customers what you think.')}</p>
          <button type="button" className="rv-more" onClick={() => setOpen('write')}>{t('Write a review')}</button>
        </div>
      )}

      {open === 'all' && <AllReviews data={data} onClose={() => setOpen(null)} onWrite={() => setOpen('write')} />}
      {open === 'write' && <WriteReview product={product} onClose={() => setOpen(null)} />}
    </div>
  );
}
