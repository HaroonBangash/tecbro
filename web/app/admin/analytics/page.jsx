'use client';

/**
 * Analytics: the store's figures for a chosen period, each against the
 * period before it -- the overview a Shopify store opens on.
 *
 * Sales, orders, products and customers come from the store's own orders
 * (exact). Visitors, sources, devices, countries and the funnel come from
 * Google Analytics, once it is connected in the panel at the bottom; until
 * then those parts say how to connect it. Below them, what visitors do on the
 * pages, from Microsoft Clarity (components/admin/ClarityPanel.jsx). Server
 * side: server/src/analytics.js and server/src/clarity.js.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '../../../lib/admin';
import {
  Stat, TrendChart, TrendTable, BarList, Funnel, Delta, fmt, longDay, topWithOther,
  Story, Waterfall, SegmentedBar, Waffle, TileMap, Heatmap, Ring, Pipeline, busiest,
} from '../../../components/admin/Charts';
import { useClarity, ClarityInsights, ClarityConnection } from '../../../components/admin/ClarityPanel';
import ClickHeatmap from '../../../components/admin/ClickHeatmap';

const TZ = 'America/New_York';
const dayIn = d => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const plus = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

function presets() {
  const t = dayIn(new Date());
  const [y, m] = t.split('-');
  const monthStart = `${y}-${m}-01`;
  const lastMonthEnd = plus(monthStart, -1);
  return [
    { id: 'today', label: 'Today', from: t, to: t },
    { id: 'yesterday', label: 'Yesterday', from: plus(t, -1), to: plus(t, -1) },
    { id: '7', label: 'Last 7 days', from: plus(t, -6), to: t },
    { id: '30', label: 'Last 30 days', from: plus(t, -29), to: t },
    { id: '90', label: 'Last 90 days', from: plus(t, -89), to: t },
    { id: 'month', label: 'This month', from: monthStart, to: t },
    { id: 'lastmonth', label: 'Last month', from: `${lastMonthEnd.slice(0, 8)}01`, to: lastMonthEnd },
    { id: 'year', label: 'This year', from: `${y}-01-01`, to: t },
  ];
}

const span = (a, b) => (a === b ? longDay(a) : `${longDay(a)} – ${longDay(b)}`);

const METRICS = [
  { id: 'sales', label: 'Total sales', key: 'sales', prev: 'prevSales', format: fmt.money, axis: fmt.moneyShort },
  { id: 'orders', label: 'Orders', key: 'orders', prev: 'prevOrders', format: fmt.count, axis: fmt.countShort },
  { id: 'sessions', label: 'Sessions', key: 'sessions', prev: 'prevSessions', format: fmt.count, axis: fmt.countShort, traffic: true },
];

export default function AnalyticsPage() {
  const all = useMemo(presets, []);
  const [range, setRange] = useState(() => ({ ...all.find(p => p.id === '30') }));
  const [custom, setCustom] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [metric, setMetric] = useState('sales');
  const [asTable, setAsTable] = useState(false);
  const [live, setLive] = useState(null);
  const clarity = useClarity();

  const load = useCallback(() => {
    setBusy(true); setError('');
    api.analytics(range.from, range.to)
      .then(setData).catch(err => setError(err.message)).finally(() => setBusy(false));
  }, [range.from, range.to]);
  useEffect(load, [load]);

  // visitors right now, refreshed each minute while the page is open
  useEffect(() => {
    let stop = false;
    const tick = () => api.analyticsLive().then(r => { if (!stop) setLive(r); }).catch(() => {});
    tick();
    const t = setInterval(tick, 60e3);
    return () => { stop = true; clearInterval(t); };
  }, []);

  const s = data?.sales, tr = data?.traffic, ok = tr && !tr.error;
  const series = data?.series || [];
  const chosen = METRICS.find(m => m.id === metric);
  const canShow = m => !m.traffic || ok;

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Analytics</h1>
          <p className="adm-muted">
            {data ? <>{span(data.range.from, data.range.to)}, compared with {span(data.range.prevFrom, data.range.prevTo)} · New York time</> : 'Loading…'}
          </p>
        </div>
        {live?.visitors != null && (
          <p className="an-live" aria-live="polite"><span className="an-live__dot" aria-hidden="true" />{fmt.count(live.visitors)} {live.visitors === 1 ? 'visitor' : 'visitors'} right now</p>
        )}
      </div>

      {/* ------------------------------------------------------- the period */}
      <div className="an-filters" role="group" aria-label="Dates">
        {all.map(p => (
          <button key={p.id} type="button" aria-pressed={!custom && range.id === p.id}
                  onClick={() => { setCustom(false); setRange({ ...p }); }}>{p.label}</button>
        ))}
        <button type="button" aria-pressed={custom} onClick={() => setCustom(true)}>Custom</button>
        {custom && (
          <form className="an-custom" onSubmit={e => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const from = f.get('from'), to = f.get('to');
            if (from && to && from <= to) setRange({ id: 'custom', from, to });
          }}>
            <label><span className="sr-only">From</span><input type="date" name="from" defaultValue={range.from} className="adm-input" required /></label>
            <span aria-hidden="true">to</span>
            <label><span className="sr-only">To</span><input type="date" name="to" defaultValue={range.to} className="adm-input" required /></label>
            <button type="submit" className="adm-btn">Apply</button>
          </form>
        )}
        {busy && <span className="adm-muted">Updating…</span>}
      </div>

      {error && <div className="notice notice--error" role="alert" style={{ marginBottom: 18 }}>{error}</div>}

      {s && (
        <>
          {/* --------------------------------------------------- headline */}
          <div className="an-stats">
            <Stat label="Total sales" value={fmt.money(s.current.totalSales)} now={s.current.totalSales} before={s.previous.totalSales} trend={series.map(r => r.sales)} />
            <Stat label="Orders" value={fmt.count(s.current.orders)} now={s.current.orders} before={s.previous.orders} trend={series.map(r => r.orders)} />
            <Stat label="Average order value" value={fmt.money(s.current.aov)} now={s.current.aov} before={s.previous.aov} />
            <Stat label="Sessions" value={ok ? fmt.count(tr.current.sessions) : '–'} now={ok ? tr.current.sessions : null} before={ok ? tr.previous.sessions : null}
                  trend={ok ? series.map(r => r.sessions) : null} note={ok ? null : 'Connect Google Analytics'} />
            <Stat label="Conversion rate" value={ok ? fmt.percent(tr.current.conversion) : '–'} now={ok ? tr.current.conversion : null} before={ok ? tr.previous.conversion : null} points
                  note={ok ? 'orders per session' : 'needs sessions'} />
            <Stat label="Returning customer rate" value={fmt.percent(s.current.returningRate)} now={s.current.returningRate} before={s.previous.returningRate} points
                  note={`${fmt.count(s.current.customers)} customers`} />
          </div>

          {/* ------------------------------------------------- over time */}
          <section className="adm-panel">
            <div className="an-panel-head">
              <div className="an-tabs" role="tablist" aria-label="Measure over time">
                {METRICS.map(m => (
                  <button key={m.id} type="button" role="tab" aria-selected={metric === m.id} disabled={!canShow(m)}
                          title={canShow(m) ? undefined : 'Connect Google Analytics to see sessions'}
                          onClick={() => setMetric(m.id)}>{m.label} over time</button>
                ))}
              </div>
              <button type="button" className="an-link" onClick={() => setAsTable(v => !v)}>{asTable ? 'Show chart' : 'Show as table'}</button>
            </div>
            <Story>{trendStory(chosen, series)}</Story>
            {asTable ? (
              <TrendTable rows={series} columns={[
                { label: 'Total sales', value: r => fmt.money(r.sales) },
                { label: 'Orders', value: r => fmt.count(r.orders) },
                ...(ok ? [{ label: 'Sessions', value: r => fmt.count(r.sessions) }] : []),
                { label: 'Sales, previous period', value: r => fmt.money(r.prevSales) },
              ]} />
            ) : (
              <TrendChart rows={series} valueKey={chosen.key} prevKey={chosen.prev} format={chosen.format} axisFormat={chosen.axis}
                          title={`${chosen.label} by day`}
                          legend={[span(data.range.from, data.range.to), span(data.range.prevFrom, data.range.prevTo)]} />
            )}
          </section>

          <div className="an-panels">
            {/* ------------------------------------------- sales breakdown */}
            <section className="adm-panel">
              <h2>Where the money comes from</h2>
              <Story>{s.current.totalSales ? <>Customers paid <b>{fmt.money0(s.current.totalSales)}</b>: {fmt.money0(s.current.grossSales)} of goods, {fmt.money0(s.current.discounts)} off in discounts and {fmt.money0(s.current.shipping)} for delivery.</> : null}</Story>
              <Waterfall format={fmt.moneyShort} steps={[
                { label: 'Goods', value: s.current.grossSales, kind: 'start', note: 'before discounts' },
                { label: 'Discounts', value: s.current.discounts, kind: 'minus' },
                { label: 'Delivery', value: s.current.shipping, kind: 'plus' },
                { label: 'Total sales', value: s.current.totalSales, kind: 'total', note: changeShort(s.current.totalSales, s.previous.totalSales) },
              ]} />
              <details className="an-more">
                <summary>Compare with the period before</summary>
                <table className="adm-table an-breakdown">
                  <thead><tr><th>&nbsp;</th><th className="num">This period</th><th className="num">Change</th></tr></thead>
                  <tbody>
                    <tr><td>Gross sales</td><td className="num">{fmt.money(s.current.grossSales)}</td><td className="num"><Delta now={s.current.grossSales} before={s.previous.grossSales} /></td></tr>
                    <tr><td>Discounts</td><td className="num">−{fmt.money(s.current.discounts)}</td><td className="num"><Delta now={s.current.discounts} before={s.previous.discounts} upIsGood={false} /></td></tr>
                    <tr><td>Shipping charges</td><td className="num">{fmt.money(s.current.shipping)}</td><td className="num"><Delta now={s.current.shipping} before={s.previous.shipping} /></td></tr>
                    <tr className="an-breakdown__total"><td>Total sales</td><td className="num">{fmt.money(s.current.totalSales)}</td><td className="num"><Delta now={s.current.totalSales} before={s.previous.totalSales} /></td></tr>
                  </tbody>
                </table>
              </details>
              <p className="adm-muted an-footnote">
                {fmt.count(s.current.units)} items sold in {fmt.count(s.current.orders)} orders.
                {s.current.cancelled > 0 && ` ${fmt.count(s.current.cancelled)} cancelled orders are left out.`}
              </p>
            </section>

            {/* ------------------------------------------------- funnel */}
            <section className="adm-panel">
              <h2>From visit to purchase</h2>
              {ok ? (
                <>
                  <Story>{funnelStory(tr)}</Story>
                  <Funnel
                    steps={[
                      { label: 'Visited', value: tr.funnel.current.session_start || tr.current.sessions },
                      { label: 'Viewed a product', value: tr.funnel.current.view_item },
                      { label: 'Added to basket', value: tr.funnel.current.add_to_cart },
                      { label: 'Reached checkout', value: tr.funnel.current.begin_checkout },
                      { label: 'Bought', value: tr.funnel.current.purchase },
                    ]}
                    previous={['session_start', 'view_item', 'add_to_cart', 'begin_checkout', 'purchase'].map(k => tr.funnel.previous[k] || 0)}
                  />
                </>
              ) : <NeedsGoogle traffic={tr} />}
            </section>

            {/* ------------------------------------------ when people buy */}
            <section className="adm-panel an-wide">
              <h2>When orders come in</h2>
              <Story>{(() => { const b = busiest(s.byHour || []); return b ? <>The busiest hour is <b>{b.text}</b> (New York time). A good time for emails, posts and offers to land.</> : null; })()}</Story>
              <Heatmap grid={s.byHour || []} />
            </section>

            {/* ---------------------------------------------- what sells */}
            <section className="adm-panel">
              <h2>Top products by sales</h2>
              <Story>{s.topProducts[0] ? <>Best seller: <b>{s.topProducts[0].title}</b>, {fmt.money0(s.topProducts[0].sales)} from {fmt.count(s.topProducts[0].units)} sold.</> : null}</Story>
              <BarList rows={s.topProducts.map(p => ({ label: `${p.title} · ${fmt.count(p.units)} sold`, value: p.sales }))} format={fmt.money} total={s.current.grossSales} />
              <p className="adm-muted an-footnote">Before discounts. <Link href="/admin/products">Manage products</Link></p>
            </section>

            <section className="adm-panel">
              <h2>Sales by category</h2>
              <Story>{leader(s.byCategory, 'Most sales come from', fmt.money0)}</Story>
              <SegmentedBar rows={s.byCategory} format={fmt.money0} />
            </section>

            {/* ----------------------------------------------- the customers */}
            <section className="adm-panel">
              <h2>Customers who come back</h2>
              <Story>{s.current.customers ? <><b>{Math.round(s.current.returningRate * 10)} in 10</b> customers had bought from you before.</> : null}</Story>
              {s.current.customers ? (
                <div className="an-ringrow">
                  <Ring value={s.current.returningRate} label="returning" />
                  <ul className="an-keys an-keys--tall">
                    <li><i style={{ background: '#e76624' }} /><span>Came back</span><b>{fmt.count(s.current.returningCustomers)}</b></li>
                    <li><i style={{ background: '#e3d6cc' }} /><span>First order</span><b>{fmt.count(s.current.customers - s.current.returningCustomers)}</b></li>
                    <li><span /><span className="adm-muted">Change</span><Delta now={s.current.returningRate} before={s.previous.returningRate} points /></li>
                  </ul>
                </div>
              ) : <p className="an-empty">No customers for these dates.</p>}
            </section>

            <section className="adm-panel">
              <h2>Orders to fulfil</h2>
              <Story>{(() => { const p = s.byStatus.find(r => r.label === 'pending')?.value || 0; return p ? <><b>{fmt.count(p)}</b> {p === 1 ? 'order is' : 'orders are'} waiting to be packed.</> : 'Nothing is waiting to be packed.'; })()}</Story>
              <Pipeline steps={s.byStatus.map(r => ({ label: r.label, value: r.value, href: '/admin/orders' }))} />
              <p className="adm-muted an-footnote">Orders placed in these dates. <Link href="/admin/orders">Go to orders</Link></p>
            </section>

            {/* ----------------------------------------- where it comes from */}
            <section className="adm-panel an-wide">
              <h2>Sales by state</h2>
              <Story>{s.byState?.[0] ? <><b>{s.byState[0].name}</b> brings the most sales: {fmt.money0(s.byState[0].value)}, {fmt.share(s.byState[0].value / (s.current.totalSales || 1))} of the total.</> : null}</Story>
              <TileMap rows={s.byState || []} format={fmt.money0} total={s.current.totalSales} />
              {(() => { const none = s.byRegion.find(r => r.label === 'Not given'); return none ? <p className="adm-muted an-footnote">{fmt.money0(none.value)} of sales had no state on the order (outside the US, or left blank).</p> : null; })()}
            </section>

            <section className="adm-panel">
              <h2>How visitors find you</h2>
              {ok ? <><Story>{leader(tr.channels.map(r => ({ label: r.label, value: r.sessions })), 'Most visits come from', fmt.count, 'visits')}</Story>
                <BarList rows={topWithOther(tr.channels.map(r => ({ label: r.label, value: r.sessions })))} format={fmt.count} /></> : <NeedsGoogle traffic={tr} />}
            </section>

            <section className="adm-panel">
              <h2>Phone, computer or tablet</h2>
              {ok ? <><Story>{deviceStory(tr.devices)}</Story>
                <Waffle rows={tr.devices.map(r => ({ label: r.label[0].toUpperCase() + r.label.slice(1), value: r.sessions }))} /></> : <NeedsGoogle traffic={tr} />}
            </section>

            <section className="adm-panel">
              <h2>Visitors by country</h2>
              {ok ? <><Story>{leader(tr.countries.map(r => ({ label: r.label, value: r.sessions })), 'Most visitors are in', fmt.count, 'visits')}</Story>
                <BarList rows={topWithOther(tr.countries.map(r => ({ label: r.label, value: r.sessions })))} format={fmt.count} /></> : <NeedsGoogle traffic={tr} />}
            </section>

            <section className="adm-panel">
              <h2>Visitors</h2>
              {ok ? (
                <div className="an-minis">
                  {[['Visitors', tr.current.users, tr.previous.users], ['New visitors', tr.current.newUsers, tr.previous.newUsers], ['Page views', tr.current.pageViews, tr.previous.pageViews]].map(([l, a, b]) => (
                    <div key={l}><span>{l}</span><b>{fmt.count(a)}</b><Delta now={a} before={b} /></div>
                  ))}
                  <div><span>Engaged visits</span><b>{fmt.share(tr.current.sessions ? tr.current.engaged / tr.current.sessions : null)}</b>
                    <Delta now={tr.current.sessions ? tr.current.engaged / tr.current.sessions : null} before={tr.previous.sessions ? tr.previous.engaged / tr.previous.sessions : null} points /></div>
                </div>
              ) : <NeedsGoogle traffic={tr} />}
            </section>

            <section className="adm-panel">
              <h2>Top referrers</h2>
              {ok ? <BarList rows={topWithOther(tr.sources.map(r => ({ label: r.label, value: r.sessions })))} format={fmt.count} /> : <NeedsGoogle traffic={tr} />}
            </section>

            <section className="adm-panel">
              <h2>Top landing pages</h2>
              {ok ? <BarList rows={tr.landingPages.map(r => ({ label: r.label, value: r.sessions }))} format={fmt.count} /> : <NeedsGoogle traffic={tr} />}
            </section>
          </div>
        </>
      )}

      <ClickHeatmap from={range.from} to={range.to} />

      <ClarityInsights clarity={clarity} />

      <h2 className="an-connections">Connections</h2>
      <GoogleConnection onSaved={load} />
      <ClarityConnection clarity={clarity} />
    </>
  );
}

/* --------------------------------------------- each chart's answer, in words */

/** "+12% on before" under a bar */
function changeShort(now, before) {
  if (!before) return now ? 'new' : '';
  const d = (now - before) / Math.abs(before);
  return Math.abs(d) < 0.005 ? 'same as before' : `${d > 0 ? '↑' : '↓'} ${Math.abs(d * 100).toFixed(0)}% on before`;
}

/** "Sales came to $4,210, up 12% on the 30 days before." */
function trendStory(m, rows) {
  if (!rows.length) return null;
  const now = rows.reduce((n, r) => n + (r[m.key] || 0), 0);
  const before = rows.reduce((n, r) => n + (r[m.prev] || 0), 0);
  const best = rows.reduce((b, r) => ((r[m.key] || 0) > (b[m.key] || 0) ? r : b), rows[0]);
  const name = { sales: 'Sales came to', orders: 'Orders came to', sessions: 'Visits came to' }[m.id];
  let change = '';
  if (before) {
    const d = (now - before) / before;
    change = Math.abs(d) < 0.005 ? ', about the same as the period before' : `, ${d > 0 ? 'up' : 'down'} ${Math.abs(d * 100).toFixed(0)}% on the period before`;
  }
  return <>{name} <b>{m.format(now)}</b>{change}.{best[m.key] ? <> The best day was {longDay(best.date)}.</> : null}</>;
}

/** "Most sales come from Jackets: $3,200, 48% of the total." */
function leader(rows, words, format, unit = '') {
  const sum = rows.reduce((n, r) => n + r.value, 0);
  if (!rows.length || !sum) return null;
  const top = [...rows].sort((a, b) => b.value - a.value)[0];
  return <>{words} <b>{top.label}</b>: {format(top.value)}{unit ? ` ${unit}` : ''}, {fmt.share(top.value / sum)} of the total.</>;
}

/** "62 of every 100 visits are on a phone." */
function deviceStory(devices) {
  const sum = devices.reduce((n, r) => n + r.sessions, 0);
  if (!sum) return null;
  const top = [...devices].sort((a, b) => b.sessions - a.sessions)[0];
  const name = { mobile: 'a phone', desktop: 'a computer', tablet: 'a tablet' }[top.label] || top.label;
  return <><b>{Math.round((top.sessions / sum) * 100)} of every 100</b> visits are on {name}{top.label === 'mobile' ? ': check every change on a phone first' : ''}.</>;
}

/** "3 in every 100 visitors buy. Most are lost between X and Y." */
function funnelStory(tr) {
  const f = tr.funnel.current;
  const first = f.session_start || tr.current.sessions;
  if (!first) return null;
  const steps = [['session_start', 'visiting'], ['view_item', 'viewing a product'], ['add_to_cart', 'adding to the basket'], ['begin_checkout', 'checkout'], ['purchase', 'buying']];
  let worst = null;
  for (let i = 1; i < steps.length; i++) {
    const a = i === 1 ? first : f[steps[i - 1][0]] || 0, b = f[steps[i][0]] || 0;
    const lost = a ? 1 - b / a : 0;
    if (a && (!worst || lost > worst.lost)) worst = { lost, from: steps[i - 1][1], to: steps[i][1] };
  }
  const buy = (f.purchase || 0) / first;
  return <><b>{buy * 100 < 1 ? (buy * 100).toFixed(1) : Math.round(buy * 100)} in every 100</b> visits end in a sale.{worst ? <> Most people are lost between {worst.from} and {worst.to}.</> : null}</>;
}

/** What a visitor panel shows while Google is not connected, or not answering. */
function NeedsGoogle({ traffic }) {
  if (traffic?.error) return <p className="an-empty an-empty--error" role="alert">{traffic.error}</p>;
  return <p className="an-empty">Connect Google Analytics below to see visitors here.</p>;
}

/* ------------------------------------------------------- the connection */

function GoogleConnection({ onSaved }) {
  const [s, setS] = useState(null);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [keyText, setKeyText] = useState('');
  const [keyName, setKeyName] = useState('');

  useEffect(() => {
    api.analyticsSettings().then(v => { setS(v); if (!v.measurementId || !v.reporting) setOpen(true); }).catch(() => {});
  }, []);
  if (!s) return null;

  async function save(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSaving(true); setMsg(null);
    try {
      const { settings, check } = await api.saveAnalyticsSettings({
        measurementId: f.get('measurementId'), propertyId: f.get('propertyId'), key: keyText || undefined,
      });
      setS(settings); setKeyText(''); setKeyName('');
      setMsg(check && !check.ok ? { error: check.error } : { ok: settings.reporting ? 'Saved. Google Analytics is connected.' : 'Saved.' });
      onSaved();
    } catch (err) { setMsg({ error: err.message }); }
    finally { setSaving(false); }
  }
  async function removeKey() {
    const { settings } = await api.saveAnalyticsSettings({ removeKey: true });
    setS(settings); setMsg({ ok: 'The service account key was removed.' }); onSaved();
  }
  function readKey(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then(t => { setKeyText(t); setKeyName(file.name); });
  }

  const tagOn = Boolean(s.measurementId);
  return (
    <section className="adm-panel an-connect">
      <button type="button" className="an-connect__toggle" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <span>
          <b>Google Analytics</b>
          <span className="adm-muted">
            {tagOn ? `Tracking with ${s.measurementId}` : 'Not tracking yet'} · {s.reporting ? `reporting via ${s.keyEmail}` : 'visitor figures not connected'}
          </span>
        </span>
        <span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>

      {open && (
        <div className="an-connect__body">
          <ol className="an-steps">
            <li>Go to <a href="https://analytics.google.com" target="_blank" rel="noreferrer">analytics.google.com</a> and sign in with the Google account the business uses. Choose <b>Start measuring</b>, name the account “Tecbro”, then create a property called “Tecbro store” with the time zone <b>United States – New York</b> and currency <b>US dollar</b>.</li>
            <li>Choose <b>Web</b> as the platform, enter the site's address, and create the stream. Copy the <b>Measurement ID</b> (it starts with G-) into the first box below and save. The site starts sending visits straight away.</li>
            <li>In Google Analytics open <b>Admin › Property details</b> and copy the <b>Property ID</b> (a number) into the second box.</li>
            <li>To show visitor figures on this page: go to <a href="https://console.cloud.google.com" target="_blank" rel="noreferrer">console.cloud.google.com</a>, create a project, search for <b>Google Analytics Data API</b> and enable it. Then open <b>IAM & Admin › Service accounts</b>, create a service account, open it, choose <b>Keys › Add key › JSON</b>, and choose that file in the third box below.</li>
            <li>Back in Google Analytics, open <b>Admin › Property access management</b>, add the service account's email address (it ends in iam.gserviceaccount.com) and give it the <b>Viewer</b> role. Save here, and the page checks the connection.</li>
          </ol>

          <form onSubmit={save} className="an-connect__form">
            <label className="adm-field">
              <span className="adm-label">Measurement ID</span>
              <input name="measurementId" className="adm-input" defaultValue={s.measurementId} placeholder="G-XXXXXXXXXX" autoComplete="off" spellCheck="false" />
            </label>
            <label className="adm-field">
              <span className="adm-label">Property ID</span>
              <input name="propertyId" className="adm-input" defaultValue={s.propertyId} placeholder="412345678" inputMode="numeric" autoComplete="off" />
            </label>
            <div className="adm-field">
              <span className="adm-label">Service account key (JSON file)</span>
              {s.keyEmail && !keyName && (
                <p className="an-keyline">Connected: <code>{s.keyEmail}</code> <button type="button" className="an-link" onClick={removeKey}>Remove</button></p>
              )}
              <input type="file" accept="application/json,.json" onChange={readKey} aria-label="Service account key file" />
              {keyName && <p className="adm-muted">{keyName} will be saved. It stays on the server and is never shown again.</p>}
            </div>
            <div className="adm-row">
              <button type="submit" className="adm-btn" disabled={saving}>{saving ? 'Saving and checking…' : 'Save'}</button>
              {msg?.ok && <span className="an-ok" role="status">{msg.ok}</span>}
            </div>
            {msg?.error && <div className="notice notice--error" role="alert" style={{ marginTop: 14 }}>{msg.error}</div>}
          </form>
        </div>
      )}
    </section>
  );
}
