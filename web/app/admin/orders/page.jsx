'use client';

import { Fragment, useEffect, useState } from 'react';
import { api } from '../../../lib/admin';
import { price, formatDate, customSummary } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';

const STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];

export default function AdminOrders() {
  const [orders, setOrders] = useState(null);
  const [open, setOpen] = useState(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [flashNode, say] = useFlash();

  useEffect(() => { api.orders().then(setOrders).catch(err => setError(err.message)); }, []);

  async function setStatus(reference, status) {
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
                    <tr>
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
                                The confirmation goes by itself once an order is paid, &ldquo;On its way&rdquo; when you set it to shipped, and &ldquo;Delivered&rdquo; when you set it to delivered.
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
