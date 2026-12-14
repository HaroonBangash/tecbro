'use client';

/**
 * Reviews: everything customers have written from the product pages.
 *
 * A new review waits here as "Waiting" and is not on the shop until it is
 * approved. Approved ones can be hidden again (taken off the product page,
 * kept here) or deleted for good. The writer's email is shown here only.
 * Photos the customer added show with the review (Dec 2026): click one to
 * see it full size; "Remove photo" takes one off and keeps the words. They
 * reach the shop only with the review, once it is approved.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../../../lib/admin';
import { formatDate } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';

const TABS = [
  ['pending', 'Waiting'],
  ['approved', 'On the shop'],
  ['hidden', 'Hidden'],
  ['', 'All'],
];
const LABEL = { pending: 'Waiting', approved: 'On the shop', hidden: 'Hidden' };

const Stars = ({ n }) => (
  <span className="adm-stars" aria-label={`${n} out of 5 stars`}>
    {'★★★★★'.slice(0, n)}<span>{'★★★★★'.slice(n)}</span>
  </span>
);

export default function AdminReviews() {
  const [status, setStatus] = useState('pending');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [flashNode, say] = useFlash();

  const load = useCallback(() => {
    api.reviews(status).then(setData).catch(err => setError(err.message));
  }, [status]);
  useEffect(() => { setData(null); load(); }, [load]);

  async function change(review, next) {
    try {
      await api.setReviewStatus(review.id, next);
      say(next === 'approved' ? 'Approved: it is now on the product page.' : next === 'hidden' ? 'Hidden from the shop.' : 'Moved back to waiting.');
      load();
    } catch (err) { say(err.message, true); }
  }

  async function dropPhoto(review, photo) {
    if (!window.confirm('Remove this photo from the review? The words stay.')) return;
    try { await api.removeReviewPhoto(review.id, photo.name); say('Photo removed.'); load(); }
    catch (err) { say(err.message, true); }
  }

  async function remove(review) {
    if (!window.confirm(`Delete ${review.name}'s review for good? This cannot be undone.`)) return;
    try { await api.deleteReview(review.id); say('Deleted.'); load(); }
    catch (err) { say(err.message, true); }
  }

  if (error) return <div className="notice notice--error">{error}</div>;
  const counts = data?.counts || { pending: 0, approved: 0, hidden: 0 };
  const all = counts.pending + counts.approved + counts.hidden;

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Reviews</h1>
          <p className="adm-muted">
            New reviews wait here until you approve them; only approved reviews (and their photos) appear on the
            product page. The owner is emailed about each new one: see Notifications.
          </p>
        </div>
      </div>

      <div className="adm-row adm-tabs" role="tablist" aria-label="Which reviews">
        {TABS.map(([value, label]) => (
          <button key={label} type="button" role="tab" aria-selected={status === value}
                  className={`adm-btn ${status === value ? '' : 'adm-btn--ghost'}`} onClick={() => setStatus(value)}>
            {label} ({value ? counts[value] : all})
          </button>
        ))}
      </div>

      <div className="adm-panel">
        {!data ? <p className="adm-muted">Loading…</p> : !data.items.length ? (
          <p className="adm-empty">
            {status === 'pending' ? 'Nothing waiting. New reviews from the product pages land here.' : 'No reviews here.'}
          </p>
        ) : (
          <ul className="adm-reviews">
            {data.items.map(r => (
              <li key={r.id} className={`adm-review${r.status === 'pending' ? ' adm-review--new' : ''}`}>
                <div className="adm-review__top">
                  <Stars n={r.rating} />
                  <span className={`adm-pill adm-pill--${r.status === 'approved' ? 'completed' : r.status === 'pending' ? 'pending' : 'draft'}`}>
                    {LABEL[r.status]}
                  </span>
                </div>
                <p className="adm-review__body">{r.body}</p>
                {r.photos?.length > 0 && (
                  <div className="adm-review__photos">
                    {r.photos.map((ph, n) => (
                      <figure key={ph.name} className="adm-review__photo" style={{ margin: 0 }}>
                        <a href={ph.url} target="_blank" rel="noopener noreferrer" title="Open full size">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={ph.url} alt={`Photo ${n + 1} from ${r.name}`} loading="lazy" />
                        </a>
                        <button type="button" onClick={() => dropPhoto(r, ph)}>Remove photo</button>
                      </figure>
                    ))}
                  </div>
                )}
                <p className="adm-muted">
                  <strong>{r.name}</strong> · <a href={`mailto:${r.email}`}>{r.email}</a>
                  {r.size && <> · size {r.size}</>}
                  {' · '}{formatDate(r.date)}
                  {r.helpful > 0 && <> · {r.helpful} found it helpful</>}
                </p>
                <p className="adm-muted">
                  For{' '}
                  {r.product?.slug
                    ? <Link href={`/product/${r.product.slug}`} target="_blank">{r.product.title} ↗</Link>
                    : 'a product that has been deleted'}
                </p>
                <div className="adm-row" style={{ marginTop: 12 }}>
                  {r.status !== 'approved' && (
                    <button type="button" className="adm-btn" onClick={() => change(r, 'approved')}>{r.status === 'pending' ? 'Approve: put it on the shop' : 'Approve'}</button>
                  )}
                  {r.status === 'approved' && (
                    <button type="button" className="adm-btn adm-btn--ghost" onClick={() => change(r, 'hidden')}>Hide from the shop</button>
                  )}
                  {r.status === 'pending' && (
                    <button type="button" className="adm-btn adm-btn--ghost" onClick={() => change(r, 'hidden')}>Ignore: don&apos;t show</button>
                  )}
                  <button type="button" className="adm-btn adm-btn--danger" onClick={() => remove(r)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
