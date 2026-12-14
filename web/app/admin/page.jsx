'use client';

/**
 * The dashboard: how the shop is doing, at a glance, after the shop's
 * reference design -- sales over time as a glowing area, this month in a warm
 * card, month by month with this month lit, where the orders stand, the
 * latest orders, and the shop's health. Each card says its answer in words.
 *
 * One year of figures is fetched once (the Analytics report); every range and
 * the months are cut from it here.
 */
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '../../lib/admin';
import { useAdmin } from './AdminShell';
import { TrendChart, Columns, Pipeline, Meters, SegmentedBar, Story, Delta, fmt, longDay, shortDay } from '../../components/admin/Charts';

const TZ = 'America/New_York';
const todayNY = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const plus = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const monthName = (ym, style = 'short') => new Date(`${ym}-15T12:00:00Z`).toLocaleDateString('en-US', { month: style, timeZone: 'UTC' });
const when = v => new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  .format(new Date(/T/.test(v) ? v : `${String(v).replace(' ', 'T')}Z`));
const RANGES = [['365', '1 year'], ['182', '6 months'], ['91', '3 months'], ['30', '1 month']];

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** days into weeks, for a year: { date: the week's first day, sales } */
function weekly(rows) {
  const out = [];
  for (let i = 0; i < rows.length; i += 7) {
    const chunk = rows.slice(i, i + 7);
    out.push({ date: chunk[0].date, end: chunk.at(-1).date, sales: chunk.reduce((n, r) => n + r.sales, 0), orders: chunk.reduce((n, r) => n + r.orders, 0) });
  }
  return out;
}

export default function AdminDashboard() {
  const { user } = useAdmin() || {};
  const [sum, setSum] = useState(null);
  const [year, setYear] = useState(null);
  const [error, setError] = useState('');
  const [range, setRange] = useState('91');
  const [live, setLive] = useState(null);

  useEffect(() => {
    api.summary().then(setSum).catch(err => setError(err.message));
    const t = todayNY();
    api.analytics(plus(t, -364), t).then(setYear).catch(() => setYear({ series: [] }));
    api.analyticsLive().then(setLive).catch(() => {});
  }, []);

  const view = useMemo(() => {
    if (!year?.series?.length) return null;
    const all = year.series;
    const n = Number(range);
    const rows = all.slice(-n);
    const before = n === 365 ? null : all.slice(-2 * n, -n);
    const total = rows.reduce((a, r) => a + r.sales, 0);
    const orders = rows.reduce((a, r) => a + r.orders, 0);
    const prevTotal = before ? before.reduce((a, r) => a + r.sales, 0) : all.reduce((a, r) => a + r.prevSales, 0);
    // month by month: the last six months, this one lit
    const months = new Map();
    for (const r of all) { const k = r.date.slice(0, 7); months.set(k, (months.get(k) || 0) + r.sales); }
    const monthRows = [...months].slice(-6).map(([k, v]) => ({ label: monthName(k), long: `${monthName(k, 'long')} ${k.slice(0, 4)}`, value: v }));
    // this month so far, against the same days of last month
    const t = all.at(-1).date, ym = t.slice(0, 7), dayNo = Number(t.slice(8));
    const lastYm = plus(`${ym}-01`, -1).slice(0, 7);
    const thisMonth = all.filter(r => r.date.startsWith(ym));
    const lastMonthSoFar = all.filter(r => r.date.startsWith(lastYm) && Number(r.date.slice(8)) <= dayNo);
    const best = rows.reduce((b, r) => (r.sales > b.sales ? r : b), rows[0]);
    return {
      chart: n === 365 ? weekly(rows) : rows, weeks: n === 365, total, orders, prevTotal, best,
      months: monthRows,
      month: {
        name: monthName(ym, 'long'), sales: thisMonth.reduce((a, r) => a + r.sales, 0), orders: thisMonth.reduce((a, r) => a + r.orders, 0),
        before: lastMonthSoFar.reduce((a, r) => a + r.sales, 0), lastName: monthName(lastYm, 'long'), days: dayNo,
      },
    };
  }, [year, range]);

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!sum) return <p className="adm-muted">Loading…</p>;

  const st = sum.byStatus || {};
  const waiting = st.pending || 0;
  const rangeName = RANGES.find(([k]) => k === range)[1];
  const name = (user?.email || '').split('@')[0];

  return (
    <div className="db">
      <div className="adm-head db-head">
        <div>
          <h1>{greeting()}{name && name !== 'admin' ? `, ${name}` : ''}</h1>
          <p className="adm-muted">
            {new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}
            {live?.visitors != null && <> · <span className="an-live__dot db-dot" aria-hidden="true" /> {fmt.count(live.visitors)} on the site right now</>}
          </p>
        </div>
        <Link href="/admin/analytics" className="adm-btn adm-btn--ghost">Full analytics →</Link>
      </div>

      {/* reviews customers wrote, waiting to be approved or ignored */}
      {sum?.pendingReviews > 0 && (
        <div className="notice notice--warn db-notice" role="status">
          <span><strong>{sum.pendingReviews === 1 ? '1 new customer review is' : `${sum.pendingReviews} new customer reviews are`} waiting for you.</strong>{' '}
            Read {sum.pendingReviews === 1 ? 'it' : 'them'} and choose to put {sum.pendingReviews === 1 ? 'it' : 'them'} on the shop or ignore {sum.pendingReviews === 1 ? 'it' : 'them'}.</span>
          <Link href="/admin/reviews" className="adm-btn">See the reviews →</Link>
        </div>
      )}

      <div className="db-grid">
        <div className="db-main">
          {/* ------------------------------------------------ sales over time */}
          <section className="adm-panel db-hero">
            <div className="db-hero__top">
              <div>
                <p className="db-label">Total sales · {rangeName}</p>
                <p className="db-figure">{view ? fmt.money(view.total) : '–'}
                  {view && view.prevTotal != null && <Delta now={view.total} before={view.prevTotal} />}</p>
              </div>
              <div className="db-ranges" role="group" aria-label="Period">
                {RANGES.map(([k, l]) => <button key={k} type="button" aria-pressed={range === k} onClick={() => setRange(k)}>{l}</button>)}
              </div>
            </div>
            {view ? (
              <>
                <TrendChart rows={view.chart} valueKey="sales" format={fmt.money} axisFormat={fmt.moneyShort} height={250}
                            title={`Sales over ${rangeName}`}
                            labelOf={r => (view.weeks ? monthName(r.date.slice(0, 7)) : shortDay(r.date))}
                            tipOf={r => (view.weeks ? `Week of ${longDay(r.date)}` : longDay(r.date))} />
                <p className="db-foot">
                  <span>{fmt.count(view.orders)} orders</span>
                  <span>Average order <b>{fmt.money(view.orders ? view.total / view.orders : 0)}</b></span>
                  {view.best?.sales > 0 && <span>Best {view.weeks ? 'week' : 'day'} <b>{longDay(view.best.date)}</b></span>}
                </p>
              </>
            ) : <p className="an-empty">{year ? 'No sales yet.' : 'Loading sales…'}</p>}
          </section>

          <div className="db-two">
            {/* ---------------------------------------------- month by month */}
            <section className="adm-panel">
              <h2>Month by month</h2>
              {view?.months.length ? (
                <>
                  <Story>{(() => {
                    const m = view.months, cur = m.at(-1), best = m.reduce((b, r) => (r.value > b.value ? r : b), m[0]);
                    return best === cur ? <><b>{cur.long.split(' ')[0]}</b> is your best month of the last six so far.</>
                      : <>Best month: <b>{best.long}</b>, {fmt.money0(best.value)}.</>;
                  })()}</Story>
                  <Columns rows={view.months} format={fmt.moneyShort} />
                </>
              ) : <p className="an-empty">No sales yet.</p>}
            </section>

            {/* ------------------------------------------------ the orders */}
            <section className="adm-panel">
              <h2>Orders to fulfil</h2>
              <Story>{waiting ? <><b>{fmt.count(waiting)}</b> {waiting === 1 ? 'order is' : 'orders are'} waiting to be packed.</> : 'Every order is on its way. Nothing is waiting.'}</Story>
              <Pipeline steps={['pending', 'processing', 'shipped', 'delivered'].map(k => ({ label: k, value: st[k] || 0, href: '/admin/orders' }))} />
              <p className="adm-muted an-footnote">All orders so far{st.cancelled ? `, besides ${fmt.count(st.cancelled)} cancelled` : ''}.</p>
            </section>
          </div>

          {/* ------------------------------------------------- what sells */}
          {year?.sales?.byCategory?.length > 0 && (
            <section className="adm-panel">
              <h2>What sells</h2>
              <Story>{(() => {
                const c = year.sales.byCategory, total = c.reduce((n, r) => n + r.value, 0), top = c[0], p = year.sales.topProducts?.[0];
                return <><b>{top.label}</b> {top.value / total > 0.5 ? 'carries the shop' : 'leads'}: {fmt.share(top.value / total)} of the last 12 months&apos; sales.{p ? <> Best seller: {p.title}.</> : null}</>;
              })()}</Story>
              <SegmentedBar rows={year.sales.byCategory} format={fmt.money0} />
            </section>
          )}
        </div>

        <aside className="db-side">
          {/* ------------------------------------------------- this month */}
          <section className="db-warm">
            <p className="db-warm__label">{view?.month.name || 'This month'} so far</p>
            <p className="db-warm__figure">{view ? fmt.money(view.month.sales) : '–'}</p>
            {view && (
              <p className="db-warm__note">
                <Delta now={view.month.sales} before={view.month.before} /> against the first {view.month.days} {view.month.days === 1 ? 'day' : 'days'} of {view.month.lastName}
              </p>
            )}
            <div className="db-warm__chips">
              <span><b>{view ? fmt.count(view.month.orders) : '–'}</b> orders</span>
              <span><b>{fmt.money0(sum.revenue)}</b> all time</span>
            </div>
          </section>
          <div className="db-actions">
            <Link href="/admin/orders" className="adm-btn adm-btn--ghost">↘ See orders</Link>
            <Link href="/admin/products" className="adm-btn">↗ Add a product</Link>
          </div>

          {/* ------------------------------------------------ recent orders */}
          <section className="adm-panel db-recent">
            <div className="adm-row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0 }}>Recent orders</h2>
              <Link href="/admin/orders" className="db-link">View all</Link>
            </div>
            {sum.recentOrders.length ? (
              <ul className="db-orders">
                {sum.recentOrders.map(o => {
                  const who = `${o.first_name || ''} ${o.last_name || ''}`.trim() || o.reference;
                  return (
                    <li key={o.reference}>
                      <span className="db-avatar" aria-hidden="true">{who.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()}</span>
                      <span className="db-orders__who"><b>{who}</b><small>{when(o.created_at)} · <span className={`db-st db-st--${o.status}`}>{o.status}</span></small></span>
                      <b className={o.status === 'cancelled' ? 'db-amt db-amt--off' : 'db-amt'}>{o.status === 'cancelled' ? '' : '+'}{fmt.money(o.total)}</b>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="an-empty">No orders yet.</p>}
          </section>

          {/* -------------------------------------------------- shop health */}
          <section className="adm-panel">
            <h2>Your shop</h2>
            <Meters rows={[
              { label: 'Products on the shop', value: sum.published, of: sum.products },
              { label: 'Sizes and colours in stock', value: sum.variants - sum.outOfStock, of: sum.variants },
              ...(sum.messages ? [{ label: 'Messages to answer', value: sum.messages, of: sum.messages, text: `${fmt.count(sum.messages)} unread`, tone: 'bad' }] : []),
            ]} />
            <p className="adm-muted an-footnote">
              {fmt.count(sum.subscribers)} newsletter subscribers · {fmt.count(sum.articles)} journal articles
              {sum.messages ? <> · <Link href="/admin/messages" className="db-link">Read messages</Link></> : null}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
