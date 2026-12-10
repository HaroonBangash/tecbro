'use client';

/**
 * The account's Returns section (Dec 2026; server: server/src/returns.js).
 *
 *   - the policy in brief, with a link to the whole of it
 *   - their requests and where each one is: requested, approved (a prepaid
 *     label is on its way), received, refunded, or not accepted with why
 *   - "Start a return": the orders still in their 30-day window, then a form
 *     for one of them -- which items and how many, the reason, a note, and
 *     that the items meet the conditions
 *
 * /account?tab=returns&order=TB... opens the form for that order (the order
 * page links here).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from '../../lib/i18n/Link';
import { useLang, useLocale, useT } from '../../lib/i18n/client';
import { serverErrors, serverText } from '../../lib/i18n/config';
import { formatDate, imageUrl } from '../../lib/format';
import { Money } from '../../lib/currency';
import Icon from '../Icon';
import { Panel, Empty } from './sections';

export const REASONS = [
  ['too-small', 'Too small'],
  ['too-large', 'Too large'],
  ['not-as-described', 'Not as described'],
  ['damaged', 'Arrived damaged or faulty'],
  ['wrong-item', 'Wrong item sent'],
  ['not-warm-enough', 'Not warm enough'],
  ['changed-mind', 'Changed my mind'],
  ['other', 'Other'],
];
/* these need a few words from them, so the shop can put it right */
const TELL_US = ['damaged', 'wrong-item', 'not-as-described', 'other'];

const STATUS = {
  requested: ['Requested', 'We are looking at it: expect an email within 1 to 2 business days.'],
  approved: ['Approved', 'We are emailing you a prepaid return label. Pack the items unworn and unwashed.'],
  rejected: ['Not accepted', ''],
  received: ['Received', 'Your return is back with us; the refund follows once the items are checked.'],
  refunded: ['Refunded', 'Refunded to your original payment method. Allow 5 to 10 business days.'],
};

const itemLine = (t, i) => [i.size, i.color].filter(Boolean).map(x => t(x)).join(' · ');

export function Returns() {
  const t = useT();
  const lang = useLang();
  const locale = useLocale();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [order, setOrder] = useState('');          // the order being returned from
  const [made, setMade] = useState('');            // the reference just made

  const load = useCallback(() => {
    fetch('/api/account/returns', { cache: 'no-store', credentials: 'same-origin' })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => { setData(d); setFailed(false); })
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => { load(); }, [load]);

  /* ?order=TB...: straight to that order's form */
  useEffect(() => {
    if (!data) return;
    const want = new URLSearchParams(window.location.search).get('order');
    if (want && data.orders.some(o => o.reference === want && o.open)) setOrder(want);
  }, [data]);

  const open = useMemo(() => (data?.orders || []).filter(o => o.open && o.items.some(i => !i.why)), [data]);
  const days = data?.days || 30;

  const lead = t('Free returns within {days} days of your order shipping. Choose the order and the items; once we approve it we email you a prepaid label.', { days });

  if (failed) return <Panel title={t('Returns')} lead={lead}><p className="muted">{t('We could not load your returns. Please refresh the page.')}</p></Panel>;
  if (!data) return <Panel title={t('Returns')} lead={lead}><p className="muted">{t('Loading…')}</p></Panel>;

  const chosen = data.orders.find(o => o.reference === order);

  return (
    <>
      <Panel title={t('Returns')} lead={lead}>
        <details className="rtn__policy">
          <summary><Icon name="return" size={17} />{t('How returns work')}<Icon name="chevron" size={15} /></summary>
          <ul>
            <li>{t('Within {days} days of the order shipping.', { days })}</li>
            <li>{t('Items unworn, unwashed and not altered, with no sign of misuse.')}</li>
            <li>{t('Made-to-measure (custom size) items are final sale and cannot be returned.')}</li>
            <li>{t('Return shipping is free: we email a prepaid label once your request is approved.')}</li>
            <li>{t('Refunds go to your original payment method once the items are back with us and checked.')}</li>
            <li>{t('We do not offer direct exchanges: return the item for a refund and order the size you need.')}</li>
          </ul>
          <Link href="/returns-policy" className="linkish">{t('Read the full Returns Policy')}<Icon name="arrow" size={14} /></Link>
        </details>

        {made && (
          <p className="acct__saved rtn__made" role="status">
            <Icon name="check" size={15} />
            {t('Return request {ref} sent. We have emailed you a copy and will reply within 1 to 2 business days.', { ref: made })}
          </p>
        )}

        {chosen ? (
          <ReturnForm order={chosen} lang={lang} locale={locale}
                      onCancel={() => setOrder('')}
                      onDone={ref => { setMade(ref); setOrder(''); load(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        ) : (
          <>
            <h3 className="rtn__h">{t('Start a return')}</h3>
            {open.length ? (
              <ul className="rtn__orders">
                {open.map(o => (
                  <li key={o.reference}>
                    <div className="rtn__thumbs" aria-hidden="true">
                      {o.items.slice(0, 3).map(i => (
                        <Image key={i.line} src={imageUrl(i.image)} alt="" width={56} height={56} />
                      ))}
                    </div>
                    <div className="rtn__ordertext">
                      <b>{o.reference}</b>
                      <span>{t('Ordered {date}', { date: formatDate(o.createdAt, locale) })} · {t('Return by {date}', { date: formatDate(o.until, locale) })}</span>
                    </div>
                    <button type="button" className="btn btn--sm" onClick={() => { setMade(''); setOrder(o.reference); }}>
                      {t('Return items')}<Icon name="arrow" size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="return" title={t('Nothing to return right now')}
                     text={t('Orders show here once they have shipped, for {days} days. Made-to-measure items cannot be returned.', { days })}>
                <Link href="/returns-policy" className="btn btn--sm btn--ghost">{t('Returns Policy')}<Icon name="arrow" size={15} /></Link>
              </Empty>
            )}
          </>
        )}
      </Panel>

      {!!data.returns.length && (
        <Panel title={t('Your return requests')}>
          <ul className="rtn__list">
            {data.returns.map(r => {
              const [label, says] = STATUS[r.status] || [r.status, ''];
              return (
                <li key={r.id} className="rtn__req">
                  <div className="rtn__reqhead">
                    <b>{r.reference}</b>
                    <span className="muted">{t('Order {ref}', { ref: r.order })} · {formatDate(r.createdAt, locale)}</span>
                    <span className={`rtn__status rtn__status--${r.status}`}>{t(label)}</span>
                  </div>
                  <ul className="rtn__items">
                    {r.items.map(i => (
                      <li key={i.line}>
                        <Image src={imageUrl(i.image)} alt="" width={48} height={48} />
                        <span><b>{i.quantity} × {i.title}</b>{itemLine(t, i) && <em>{itemLine(t, i)}</em>}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="rtn__meta">
                    {t('Reason')}: {t((REASONS.find(([k]) => k === r.reason) || [, r.reason])[1])}
                    {r.status === 'refunded' && r.refundAmount > 0 && <> · {t('Refund')}: <Money usd={r.refundAmount} /></>}
                  </p>
                  {says && <p className="rtn__says">{t(says)}</p>}
                  {r.note && <p className="rtn__note"><b>{t('A note from us')}:</b> {r.note}</p>}
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </>
  );
}

function ReturnForm({ order, lang, locale, onCancel, onDone }) {
  const t = useT();
  const [qty, setQty] = useState({});              // line -> how many
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const pick = (line, n) => { setQty(q => ({ ...q, [line]: n })); setErrors(e => ({ ...e, items: undefined })); };
  const chosen = order.items.filter(i => qty[i.line] > 0);

  const submit = async e => {
    e.preventDefault();
    const local = {};
    if (!chosen.length) local.items = t('Choose at least one item to return.');
    if (!reason) local.reason = t('Choose a reason.');
    if (TELL_US.includes(reason) && details.trim().length < 10) local.details = t('Please tell us a little more, so we can put it right.');
    if (!confirm) local.confirm = t('Please confirm the items meet the return conditions.');
    setErrors(local);
    if (Object.keys(local).length) {
      document.querySelector('.rtn__form [aria-invalid="true"], .rtn__form .field__error')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setBusy(true);
    try {
      const r = await fetch('/api/account/returns', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: order.reference, items: chosen.map(i => ({ line: i.line, quantity: qty[i.line] })),
                               reason, details, confirm: true, lang }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErrors(serverErrors(t, d.errors || { form: 'Something went wrong. Please try again.' })); return; }
      onDone(d.return.reference);
    } catch {
      setErrors({ form: t('Something went wrong. Please try again.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="rtn__form" onSubmit={submit} noValidate>
      <div className="rtn__formhead">
        <h3 className="rtn__h">{t('Return from order {ref}', { ref: order.reference })}</h3>
        <span className="muted">{t('Return by {date}', { date: formatDate(order.until, locale) })}</span>
      </div>

      <fieldset className="rtn__fs">
        <legend>{t('1. Which items?')}</legend>
        <ul className="rtn__pick">
          {order.items.map(i => {
            const n = qty[i.line] || 0;
            const blocked = i.why === 'custom' ? t('Made to measure: final sale') : i.why === 'requested' ? t('Already in a return') : '';
            return (
              <li key={i.line} className={`${n ? 'is-on' : ''}${blocked ? ' is-off' : ''}`}>
                <label className="rtn__item">
                  <input type="checkbox" checked={n > 0} disabled={!!blocked}
                         onChange={e => pick(i.line, e.target.checked ? 1 : 0)} />
                  <Image src={imageUrl(i.image)} alt="" width={64} height={64} />
                  <span className="rtn__itemtext">
                    <b>{i.title}</b>
                    {itemLine(t, i) && <em>{itemLine(t, i)}</em>}
                    <small>{blocked || t('Bought {n} · {left} can be returned', { n: i.quantity, left: i.left })}</small>
                  </span>
                </label>
                {n > 0 && i.left > 1 && (
                  <div className="rtn__qty" role="group" aria-label={t('How many of {item}', { item: i.title })}>
                    <button type="button" onClick={() => pick(i.line, Math.max(1, n - 1))} aria-label={t('One fewer')} disabled={n <= 1}><Icon name="minus" size={14} /></button>
                    <output>{n}</output>
                    <button type="button" onClick={() => pick(i.line, Math.min(i.left, n + 1))} aria-label={t('One more')} disabled={n >= i.left}><Icon name="plus" size={14} /></button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {errors.items && <p className="field__error" role="alert">{errors.items}</p>}
      </fieldset>

      <fieldset className="rtn__fs">
        <legend>{t('2. Why are you returning it?')}</legend>
        <div className="rtn__reasons">
          {REASONS.map(([k, label]) => (
            <label key={k} className={`rtn__reason${reason === k ? ' is-on' : ''}`}>
              <input type="radio" name="reason" value={k} checked={reason === k}
                     onChange={() => { setReason(k); setErrors(e => ({ ...e, reason: undefined, details: undefined })); }} />
              {t(label)}
            </label>
          ))}
        </div>
        {errors.reason && <p className="field__error" role="alert">{errors.reason}</p>}
        {(reason === 'too-small' || reason === 'too-large') && (
          <p className="rtn__hint"><Icon name="ruler" size={15} />{t('Need another size? Return this one for a refund and order the size you need; our size guide can help.')} <Link href="/size-guide">{t('Size guide')}</Link></p>
        )}
      </fieldset>

      <fieldset className="rtn__fs">
        <legend>
          {TELL_US.includes(reason) ? t('3. Tell us what happened') : t('3. Anything else we should know? (optional)')}
        </legend>
        <textarea className="field__input rtn__details" rows={4} maxLength={2000} value={details}
                  onChange={e => { setDetails(e.target.value); setErrors(x => ({ ...x, details: undefined })); }}
                  placeholder={reason === 'damaged' ? t('Where is the damage, and how did it arrive? You can send photos by replying to our email.') : t('A few words help us put it right.')}
                  aria-invalid={errors.details ? 'true' : undefined} />
        {errors.details && <p className="field__error" role="alert">{errors.details}</p>}
      </fieldset>

      <label className={`rtn__confirm${errors.confirm ? ' is-error' : ''}`}>
        <input type="checkbox" checked={confirm} onChange={e => { setConfirm(e.target.checked); setErrors(x => ({ ...x, confirm: undefined })); }} />
        <span>{t('The items are unworn, unwashed and not altered, and I have read the')} <Link href="/returns-policy">{t('Returns Policy')}</Link>.</span>
      </label>
      {errors.confirm && <p className="field__error" role="alert">{errors.confirm}</p>}

      <div className="rtn__refund">
        <Icon name="card" size={18} />
        <span>{t('Your refund goes to your original payment method once the items are back with us and checked.')}</span>
      </div>

      {errors.form && <p className="auth__notice" role="alert">{serverText(t, errors.form)}</p>}

      <div className="rtn__actions">
        <button type="submit" className="btn" disabled={busy}>{busy ? t('Sending…') : t('Send return request')}<Icon name="arrow" size={15} /></button>
        <button type="button" className="btn btn--ghost" onClick={onCancel}>{t('Cancel')}</button>
      </div>
    </form>
  );
}
