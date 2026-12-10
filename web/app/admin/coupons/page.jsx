'use client';

import { Fragment, useEffect, useState } from 'react';
import { api } from '../../../lib/admin';
import { price, formatDate } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';

/* the colour of each state, from the order statuses' pills */
const PILL = { live: 'completed', scheduled: 'processing', 'used up': 'pending', expired: 'cancelled', off: 'draft' };
const STATE_TEXT = {
  live: 'Works at checkout now',
  scheduled: 'Not started yet',
  'used up': 'Its usage limit is reached',
  expired: 'Its end date has passed',
  off: 'Turned off',
};

const BLANK = { code: '', kind: 'percent', value: '', minOrder: '', maxUses: '', oncePerCustomer: false, signupOnly: false,
                startsOn: '', endsOn: '', active: true, note: '' };

const randomCode = () => 'TECBRO-' + Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
/* a YYYY-MM-DD day as written, without a time zone moving it */
const day = d => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
const off = c => (c.kind === 'amount' ? `${price(c.value)} off` : `${c.value}% off`);

export default function AdminCoupons() {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);          // the coupon being made or edited
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(null);          // whose orders are shown
  const [orders, setOrders] = useState({});
  const [check, setCheck] = useState('');
  const [flashNode, say] = useFlash();

  const load = () => api.coupons().then(setList).catch(err => setError(err.message));
  useEffect(() => { load(); }, []);

  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setFieldErrors(e => ({ ...e, [k]: undefined })); };

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const body = { ...form };
      const saved = form.id ? await api.saveCoupon(form.id, body) : await api.createCoupon(body);
      say(form.id ? `${saved.code} saved` : `${saved.code} created`);
      setForm(null); setFieldErrors({});
      await load();
    } catch (err) {
      setFieldErrors(err.fields || {});
      say(err.message, true);
    } finally {
      setSaving(false);
    }
  }

  async function toggle(c) {
    try {
      await api.saveCoupon(c.id, { ...c, active: !c.active });
      say(`${c.code} turned ${c.active ? 'off' : 'on'}`);
      await load();
    } catch (err) { say(err.message, true); }
  }

  async function remove(c) {
    const used = c.uses ? ` It is on ${c.uses} order${c.uses === 1 ? '' : 's'}; those keep their discount.` : '';
    if (!window.confirm(`Delete the coupon ${c.code}? It will stop working at checkout.${used}`)) return;
    try {
      await api.deleteCoupon(c.id);
      say(`${c.code} deleted`);
      await load();
    } catch (err) { say(err.message, true); }
  }

  async function showOrders(c) {
    if (open === c.id) { setOpen(null); return; }
    setOpen(c.id);
    try {
      const rows = await api.couponOrders(c.id);
      setOrders(o => ({ ...o, [c.id]: rows }));
    } catch (err) { say(err.message, true); }
  }

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!list) return <p className="adm-muted">Loading…</p>;

  const wanted = check.trim().toUpperCase().replace(/\s+/g, '');
  const found = wanted ? list.find(c => c.code === wanted) : null;
  const err = k => fieldErrors[k] && <p className="adm-error">{fieldErrors[k]}</p>;

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Coupons</h1>
          <p className="adm-muted">
            Codes shoppers type in at checkout. A coupon comes off the products after the sale and bundle
            savings, never off delivery.
          </p>
        </div>
        {!form && (
          <button type="button" className="adm-btn" onClick={() => { setForm({ ...BLANK, code: randomCode() }); setFieldErrors({}); }}>
            New coupon
          </button>
        )}
      </div>

      {form && (
        <form className="adm-panel" onSubmit={save} noValidate>
          <h2>{form.id ? `Edit ${form.code}` : 'New coupon'}</h2>
          <div className="adm-grid">
            <div className="adm-field">
              <label className="adm-label" htmlFor="c-code">Code *</label>
              <div className="adm-row" style={{ flexWrap: 'nowrap' }}>
                <input id="c-code" className="adm-input" value={form.code} autoComplete="off"
                  onChange={e => set('code', e.target.value.toUpperCase())} />
                <button type="button" className="adm-btn adm-btn--ghost" onClick={() => set('code', randomCode())}>Random</button>
              </div>
              {err('code')}
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="c-kind">Takes off</label>
              <select id="c-kind" className="adm-select" value={form.kind} onChange={e => set('kind', e.target.value)}>
                <option value="percent">A percentage</option>
                <option value="amount">A fixed amount (US$)</option>
              </select>
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="c-value">{form.kind === 'amount' ? 'Amount (US$) *' : 'Percentage *'}</label>
              <input id="c-value" type="number" min="0" step={form.kind === 'amount' ? '0.01' : '1'} className="adm-input"
                value={form.value} onChange={e => set('value', e.target.value)} placeholder={form.kind === 'amount' ? '10' : '10'} />
              {err('value')}
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="c-min">Minimum order (US$)</label>
              <input id="c-min" type="number" min="0" step="0.01" className="adm-input" value={form.minOrder}
                onChange={e => set('minOrder', e.target.value)} placeholder="None" />
              <p className="adm-muted" style={{ marginTop: 5 }}>Products only, after sale and bundle savings.</p>
              {err('minOrder')}
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="c-max">Usage limit</label>
              <input id="c-max" type="number" min="1" step="1" className="adm-input" value={form.maxUses ?? ''}
                onChange={e => set('maxUses', e.target.value)} placeholder="No limit" />
              <p className="adm-muted" style={{ marginTop: 5 }}>How many orders in all may use it.</p>
              {err('maxUses')}
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="c-start">Starts</label>
              <input id="c-start" type="date" className="adm-input" value={form.startsOn} onChange={e => set('startsOn', e.target.value)} />
              {err('startsOn')}
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="c-end">Ends (last day it works)</label>
              <input id="c-end" type="date" className="adm-input" value={form.endsOn} onChange={e => set('endsOn', e.target.value)} />
              {err('endsOn')}
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="c-note">Note (only you see this)</label>
              <input id="c-note" className="adm-input" value={form.note} onChange={e => set('note', e.target.value)}
                placeholder="e.g. Instagram giveaway" />
            </div>
          </div>
          <div className="adm-row" style={{ gap: 22, margin: '4px 0 16px' }}>
            <label className="adm-row" style={{ gap: 8 }}>
              <input type="checkbox" checked={form.oncePerCustomer || form.signupOnly} disabled={form.signupOnly}
                     onChange={e => set('oncePerCustomer', e.target.checked)} />
              Once per customer (by email address)
            </label>
            <label className="adm-row" style={{ gap: 8 }} title="Only for people with an account, once each. Taken off at checkout by itself (no code to type), and offered by the gift button on the site.">
              <input type="checkbox" checked={form.signupOnly} onChange={e => set('signupOnly', e.target.checked)} />
              Sign-up offer (account holders, once each; applied by itself; the gift button offers it)
            </label>
            <label className="adm-row" style={{ gap: 8 }}>
              <input type="checkbox" checked={form.active} onChange={e => set('active', e.target.checked)} />
              On (works at checkout)
            </label>
          </div>
          <div className="adm-row">
            <button type="submit" className="adm-btn" disabled={saving}>{saving ? 'Saving…' : form.id ? 'Save coupon' : 'Create coupon'}</button>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => { setForm(null); setFieldErrors({}); }}>Cancel</button>
          </div>
        </form>
      )}

      {/* look a code up: a shopper says they have one -- is it real, does it work? */}
      <div className="adm-panel">
        <h2>Check a code</h2>
        <div className="adm-row" style={{ flexWrap: 'nowrap', maxWidth: 520 }}>
          <input className="adm-input" value={check} onChange={e => setCheck(e.target.value)} placeholder="Type a coupon code" aria-label="Coupon code to check" />
        </div>
        {wanted && (
          found ? (
            <p style={{ margin: '12px 0 0' }}>
              <code>{found.code}</code> <span className={`adm-pill adm-pill--${PILL[found.state]}`}>{found.state}</span>{' '}
              {STATE_TEXT[found.state]}. {off(found)}; used on {found.uses} order{found.uses === 1 ? '' : 's'}
              {found.maxUses ? ` of ${found.maxUses}` : ''}, {price(found.discountGiven)} given in all.
            </p>
          ) : (
            <p className="adm-muted" style={{ margin: '12px 0 0' }}>There is no coupon {wanted}. It would not work at checkout.</p>
          )
        )}
      </div>

      <div className="adm-panel">
        {!list.length ? (
          <p className="adm-empty">No coupons yet. Click <b>New coupon</b> to make one.</p>
        ) : (
          <div className="adm-scroll">
            <table className="adm-table">
              <thead>
                <tr><th>Code</th><th>Discount</th><th>Conditions</th><th>Used</th><th>Given</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {list.map(c => (
                  <Fragment key={c.id}>
                    <tr>
                      <td>
                        <code>{c.code}</code>
                        {c.note && <div className="adm-muted">{c.note}</div>}
                      </td>
                      <td>{off(c)}</td>
                      <td className="adm-muted">
                        {[
                          c.minOrder > 0 && `orders of ${price(c.minOrder)}+`,
                          c.signupOnly ? 'sign-up offer: account holders, once each, applied by itself' : c.oncePerCustomer && 'once per customer',
                          c.startsOn && `from ${day(c.startsOn)}`,
                          c.endsOn && `until ${day(c.endsOn)}`,
                        ].filter(Boolean).join(' · ') || 'none'}
                      </td>
                      <td>{c.uses}{c.maxUses ? ` / ${c.maxUses}` : ''}</td>
                      <td>{price(c.discountGiven)}</td>
                      <td><span className={`adm-pill adm-pill--${PILL[c.state]}`} title={STATE_TEXT[c.state]}>{c.state}</span></td>
                      <td>
                        <div className="adm-row" style={{ flexWrap: 'nowrap', gap: 6 }}>
                          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => showOrders(c)}>
                            {open === c.id ? 'Hide orders' : 'Orders'}
                          </button>
                          <button type="button" className="adm-btn adm-btn--ghost"
                            onClick={() => { setForm({ ...c, value: String(c.value), minOrder: c.minOrder ? String(c.minOrder) : '', maxUses: c.maxUses ?? '' }); setFieldErrors({}); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                            Edit
                          </button>
                          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => toggle(c)}>{c.active ? 'Turn off' : 'Turn on'}</button>
                          <button type="button" className="adm-btn adm-btn--danger" onClick={() => remove(c)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                    {open === c.id && (
                      <tr>
                        <td colSpan={7} style={{ background: 'var(--a-sunken)' }}>
                          {!orders[c.id] ? <p className="adm-muted">Loading…</p> : !orders[c.id].length ? (
                            <p className="adm-muted" style={{ margin: 0 }}>No order has used {c.code} yet.</p>
                          ) : (
                            <table className="adm-table">
                              <thead><tr><th>Order</th><th>Customer</th><th>Coupon took off</th><th>Order total</th><th>Status</th><th>Placed</th></tr></thead>
                              <tbody>
                                {orders[c.id].map(o => (
                                  <tr key={o.reference}>
                                    <td><code>{o.reference}</code></td>
                                    <td>{o.first_name} {o.last_name}<div className="adm-muted">{o.email}</div></td>
                                    <td>−{price(o.coupon_discount)}</td>
                                    <td>{price(o.total)}</td>
                                    <td><span className={`adm-pill adm-pill--${o.status}`}>{o.status}</span></td>
                                    <td className="adm-muted">{formatDate(o.created_at)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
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
