'use client';

import { Fragment, useEffect, useState } from 'react';
import { api } from '../../../lib/admin';
import { price, formatDate, customSummary } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';
import { CARRIERS, cleanNumber, guessCarrier } from '../../../lib/carriers';

const STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];

export default function AdminOrders() {
  const [orders, setOrders] = useState(null);
  const [open, setOpen] = useState(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [flashNode, say] = useFlash();

  useEffect(() => { api.orders().then(setOrders).catch(err => setError(err.message)); }, []);
  /* the owner's "New order" email links here with ?q=REFERENCE: that order, open */
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q');
    if (!orders || !q || !orders.some(o => o.reference === q)) return;
    setOpen(q);
    setTimeout(() => document.getElementById(`order-${q}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 150);
  }, [orders]);

  async function setStatus(reference, status) {
    const o = orders.find(x => x.reference === reference);
    /* "On its way" goes to the customer now: better with the carrier and tracking number in it */
    if (status === 'shipped' && !o?.shipment && !window.confirm(
      `${reference} has no carrier or tracking number yet, so the customer's "On its way" email will go without them.\n\nPress Cancel, open Details and fill in the Shipment box (it can mark the order as shipped for you), or OK to set it to Shipped anyway.`)) {
      setOpen(reference);
      return;
    }
    try {
      await api.setOrderStatus(reference, status);
      setOrders(list => list.map(o => (o.reference === reference ? { ...o, status } : o)));
      say(`${reference} → ${status}`);
    } catch (err) {
      say(err.message, true);
    }
  }

  /* the customer's emails (server/src/order-emails.js): send one now, or again */
  const [sending, setSending] = useState('');
  async function sendEmail(reference, kind) {
    setSending(`${reference}.${kind}`);
    try {
      const r = await api.sendOrderEmail(reference, kind);
      say(`${{ shipped: '“On its way”', delivered: '“Delivered”' }[kind] || 'Confirmation'} email sent from ${r.from}`);
      setOrders(await api.orders());
    } catch (err) {
      say(err.message, true);
      setOrders(await api.orders().catch(() => orders));
    } finally { setSending(''); }
  }

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!orders) return <p className="adm-muted">Loading…</p>;

  const shown = filter ? orders.filter(o => o.status === filter) : orders;

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Orders</h1>
          <p className="adm-muted">{orders.length} orders</p>
        </div>
        <select className="adm-select adm-search" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="adm-panel">
        {!shown.length ? (
          <p className="adm-empty">No orders{filter ? ` with status "${filter}"` : ' yet'}.</p>
        ) : (
          <div className="adm-scroll">
            <table className="adm-table">
              <thead>
                <tr><th>Reference</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Placed</th><th></th></tr>
              </thead>
              <tbody>
                {shown.map(o => (
                  <Fragment key={o.reference}>
                    <tr id={`order-${o.reference}`}>
                      <td><code>{o.reference}</code></td>
                      <td>
                        {o.first_name} {o.last_name}
                        <div className="adm-muted">{o.email}</div>
                      </td>
                      <td>{o.items.reduce((n, i) => n + i.quantity, 0)}</td>
                      <td>
                        {price(o.total)}
                        {o.coupon_code && <div className="adm-muted">Coupon <code>{o.coupon_code}</code></div>}
                        {o.urgent_fee > 0 && <div className="adm-urgent">Urgent</div>}
                      </td>
                      <td>
                        <select
                          className="adm-select" style={{ width: 130 }}
                          value={o.status} onChange={e => setStatus(o.reference, e.target.value)}
                          aria-label={`Status for ${o.reference}`}
                        >
                          {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                        {o.shipment && (
                          <div className="adm-muted ship-mini" title={o.shipment.number}>
                            {o.shipment.carrierName}{o.shipment.number ? ` · …${o.shipment.number.slice(-6)}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="adm-muted">{formatDate(o.created_at)}</td>
                      <td>
                        <button type="button" className="adm-btn adm-btn--ghost"
                          onClick={() => setOpen(open === o.reference ? null : o.reference)}>
                          {open === o.reference ? 'Hide' : 'Details'}
                        </button>
                      </td>
                    </tr>
                    {open === o.reference && (
                      <tr>
                        <td colSpan={7} style={{ background: 'var(--a-sunken)' }}>
                          <div className="adm-grid">
                            <div>
                              <strong className="adm-label">Ship to</strong>
                              <p style={{ margin: 0 }}>
                                {o.first_name} {o.last_name}<br />
                                {o.address1}{o.address2 ? <><br />{o.address2}</> : null}<br />
                                {o.city}{o.region ? `, ${o.region}` : ''} {o.postcode}<br />
                                {o.country}
                                {o.phone ? <><br />{o.phone}</> : null}
                              </p>
                              {o.notes && (
                                <>
                                  <strong className="adm-label" style={{ marginTop: 12 }}>Notes</strong>
                                  <p style={{ margin: 0 }}>{o.notes}</p>
                                </>
                              )}
                              <ShipmentBox order={o} say={say} sending={sending}
                                onSaved={patch => setOrders(list => list.map(x => (x.reference === o.reference ? { ...x, ...patch } : x)))}
                                onResend={() => sendEmail(o.reference, 'shipped')} />
                            </div>
                            <div>
                              <strong className="adm-label">Items</strong>
                              <table className="adm-table">
                                <tbody>
                                  {o.items.map((item, i) => (
                                    <tr key={item.key || i}>
                                      <td>
                                        {item.title}
                                        <div className="adm-muted">
                                          {[item.size, item.color].filter(Boolean).join(' / ')} · <code>{item.sku}</code>
                                        </div>
                                        {item.urgent && <div className="adm-urgent">Urgent delivery, within 2 business days</div>}
                                        {/* made to measure: what to make it to */}
                                        {item.custom && (
                                          <div className="adm-custom">
                                            <strong>Custom size</strong> {customSummary(item.custom)}
                                            {item.custom.note && <div>Note: {item.custom.note}</div>}
                                            {/* the agreed consent form (Nov 2026 on) */}
                                            {item.custom.consent && (
                                              <div>
                                                Agreed by <strong>{item.custom.consent.name}</strong>
                                                {item.custom.consent.weight !== undefined && <> · {item.custom.consent.weight} {item.custom.consent.weightUnit}, {item.custom.consent.height} {item.custom.unit} tall</>}
                                                {item.custom.consent.signedAt && <> · {formatDate(item.custom.consent.signedAt)}</>}
                                                {item.custom.consent.photo && <> · photo added</>}
                                                {' · '}<a href={`/api/admin/consents/form/${o.reference}/${i}`} target="_blank" rel="noopener noreferrer"><strong>Open the consent form</strong></a>
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </td>
                                      <td>× {item.quantity}</td>
                                      <td>{price(item.lineTotal)}</td>
                                    </tr>
                                  ))}
                                  <tr>
                                    <td colSpan={2}><strong>Subtotal</strong></td>
                                    <td>{price(o.subtotal)}</td>
                                  </tr>
                                  {o.discount - (o.coupon_discount || 0) > 0.004 && (
                                    <tr>
                                      <td colSpan={2}><strong>Sale and bundle savings</strong></td>
                                      <td>−{price(o.discount - (o.coupon_discount || 0))}</td>
                                    </tr>
                                  )}
                                  {o.coupon_code && (
                                    <tr>
                                      <td colSpan={2}><strong>Coupon</strong> <code>{o.coupon_code}</code></td>
                                      <td>−{price(o.coupon_discount || 0)}</td>
                                    </tr>
                                  )}
                                  <tr>
                                    <td colSpan={2}><strong>Shipping</strong></td>
                                    <td>{o.shipping > 0 ? price(o.shipping) : 'Free'}</td>
                                  </tr>
                                  {o.urgent_fee > 0 && (
                                    <tr>
                                      <td colSpan={2}><strong>Urgent delivery</strong></td>
                                      <td>{price(o.urgent_fee)}</td>
                                    </tr>
                                  )}
                                  <tr>
                                    <td colSpan={2}><strong>Total</strong></td>
                                    <td><strong>{price(o.total)}</strong></td>
                                  </tr>
                                </tbody>
                              </table>
                              <p className="adm-muted" style={{ marginTop: 8 }}>
                                Payment: {o.payment_state} {o.payment_ref ? <code>{o.payment_ref}</code> : null}
                              </p>
                              <strong className="adm-label" style={{ marginTop: 14 }}>Emails to the customer</strong>
                              {[['confirmation', 'Order confirmation', o.confirm_email_at], ['shipped', 'On its way', o.ship_email_at], ['delivered', 'Delivered', o.deliver_email_at]].map(([kind, label, at]) => (
                                <div className="adm-row" key={kind} style={{ alignItems: 'center', marginBottom: 6 }}>
                                  <span>
                                    {label}:{' '}
                                    {at ? <span className="adm-pill adm-pill--completed">Sent {formatDate(at)}</span>
                                        : <span className="adm-pill adm-pill--draft">Not sent</span>}
                                  </span>
                                  <button type="button" className="adm-btn adm-btn--ghost" disabled={!!sending}
                                          onClick={() => sendEmail(o.reference, kind)}>
                                    {sending === `${o.reference}.${kind}` ? 'Sending…' : at ? 'Send again' : 'Send now'}
                                  </button>
                                </div>
                              ))}
                              {o.email_error && <p className="notice notice--error" style={{ margin: '6px 0 0' }}>Last email failed: {o.email_error}</p>}
                              <p className="adm-muted" style={{ margin: '6px 0 0' }}>
                                The confirmation goes by itself once an order is paid, &ldquo;On its way&rdquo; (with the carrier and tracking number) when you set it to shipped, and &ldquo;Delivered&rdquo; when you set it to delivered.
                              </p>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------- shipment */

/**
 * Which carrier the order goes with and its tracking number
 * (server/src/carriers.js). The customer then sees them in the "On its way"
 * email, on the order page, on Track your order and in the chat, with a
 * button to the carrier's own tracking page.
 */
function ShipmentBox({ order, say, sending, onSaved, onResend }) {
  const sh = order.shipment;
  const [carrier, setCarrier] = useState(order.carrier || '');
  const [number, setNumber] = useState(order.tracking_number || '');
  const [other, setOther] = useState(order.carrier_other || '');
  const [link, setLink] = useState(order.tracking_url || '');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState({ warning: '', resend: false });
  const shipped = ['shipped', 'delivered'].includes(order.status);
  const n = cleanNumber(number);
  const guess = guessCarrier(n);
  const preview = carrier && carrier !== 'other' && n ? CARRIERS[carrier].url(n) : carrier === 'other' && /^https:\/\//.test(link) ? link : '';
  const dirty = carrier !== (order.carrier || '') || n !== (order.tracking_number || '') || other.trim() !== (order.carrier_other || '') || link.trim() !== (order.tracking_url || '');

  const typeNumber = v => {
    setNumber(v);
    /* no carrier picked yet: pick the one the number belongs to */
    if (!carrier) { const g = guessCarrier(v); if (g) setCarrier(g); }
  };
  async function save(markShipped) {
    if (markShipped && !n && carrier !== 'other' && !window.confirm('There is no tracking number. Mark it as shipped and email the customer without one?')) return;
    setBusy(true);
    try {
      const r = await api.saveShipment(order.reference, { carrier, trackingNumber: n, carrierOther: other, trackingUrl: link, markShipped });
      onSaved({ carrier, tracking_number: n, carrier_other: carrier === 'other' ? other.trim() : '', tracking_url: carrier === 'other' ? link.trim() : '', shipment: r.shipment, status: r.status });
      setNote({ warning: r.warning || '', resend: !!r.resend });
      say(markShipped ? `${order.reference} marked as shipped: the customer is being emailed the tracking details.` : 'Shipment saved.');
    } catch (err) { say(err.message, true); }
    setBusy(false);
  }

  return (
    <div className="ship-box">
      <strong className="adm-label">Shipment</strong>
      <div className="ship-box__carriers" role="group" aria-label="Carrier">
        {[...Object.entries(CARRIERS).map(([id, c]) => [id, c.name]), ['other', 'Other']].map(([id, name]) => (
          <button key={id} type="button" className={carrier === id ? 'is-on' : ''} aria-pressed={carrier === id} onClick={() => setCarrier(carrier === id ? '' : id)}>{name}</button>
        ))}
      </div>
      {carrier === 'other' && (
        <div className="adm-grid" style={{ marginTop: 10 }}>
          <label className="adm-field" style={{ margin: 0 }}><span className="adm-label">Courier name</span>
            <input className="adm-input" value={other} maxLength={60} onChange={e => setOther(e.target.value)} placeholder="e.g. a local courier" /></label>
          <label className="adm-field" style={{ margin: 0 }}><span className="adm-label">Tracking link (optional)</span>
            <input className="adm-input" value={link} maxLength={500} onChange={e => setLink(e.target.value)} placeholder="https://…" /></label>
        </div>
      )}
      <label className="adm-field" style={{ margin: '10px 0 0' }}>
        <span className="adm-label">Tracking number</span>
        <input className="adm-input ship-box__number" value={number} maxLength={60} onChange={e => typeNumber(e.target.value)}
               placeholder="From the shipping label" autoComplete="off" spellCheck={false} />
      </label>
      {n && guess && carrier && carrier !== 'other' && guess !== carrier && (
        <p className="ship-box__warn">This looks like a {CARRIERS[guess].name} number, but {CARRIERS[carrier].name} is chosen.</p>
      )}
      {note.warning && <p className="ship-box__warn">{note.warning}</p>}
      {preview && (
        <p className="ship-box__check"><a href={preview} target="_blank" rel="noopener noreferrer">Check it on the {carrier === 'other' ? 'courier' : CARRIERS[carrier].name} website ↗</a></p>
      )}
      <div className="adm-row" style={{ marginTop: 10 }}>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={() => save(false)} disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save'}</button>
        {!shipped && order.status !== 'cancelled' && (
          <button type="button" className="adm-btn" onClick={() => save(true)} disabled={busy || !carrier || (carrier === 'other' && !other.trim())}>
            Save and mark as shipped
          </button>
        )}
      </div>
      {!shipped && <p className="adm-muted" style={{ margin: '6px 0 0' }}>&ldquo;Save and mark as shipped&rdquo; emails the customer the carrier, the tracking number and a tracking button.</p>}
      {note.resend && (
        <div className="notice" style={{ margin: '10px 0 0' }}>
          The customer&rsquo;s &ldquo;On its way&rdquo; email went with the old details.{' '}
          <button type="button" className="adm-btn adm-btn--sm" disabled={!!sending} onClick={() => { onResend(); setNote(x => ({ ...x, resend: false })); }}>Email them the new tracking details</button>
        </div>
      )}
      {sh && !dirty && <p className="adm-muted" style={{ margin: '8px 0 0' }}>The customer sees: {sh.carrierName}{sh.number ? `, ${sh.number}` : ''}{sh.url ? ', with a tracking button' : ''}.</p>}
    </div>
  );
}
