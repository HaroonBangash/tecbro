'use client';

/**
 * Veeqo shipping (Dec 2026): connecting the Veeqo account the shop buys its
 * shipping labels in (server/src/veeqo.js). The owner pastes the API key;
 * it is checked with Veeqo, kept on the server and never shown again (only
 * its last four characters). Then the Direct store the website's orders go
 * into and the warehouse that ships them, from the account's own lists.
 *
 * Sending orders to Veeqo and bringing the tracking numbers back is switched
 * on once it has been tested with this account; until then this page says so.
 */
import { useEffect, useState } from 'react';
import { api } from '../../../lib/admin';
import { useFlash } from '../../../components/admin/Flash';

const when = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(+d) ? '' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

function Step({ done, children }) {
  return (
    <li className={`vq-step${done ? ' is-done' : ''}`}>
      <span className="vq-step__tick" aria-hidden="true">{done ? '✓' : ''}</span>
      <span>{children}</span>
    </li>
  );
}

export default function AdminVeeqo() {
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState('');
  const [flashNode, say] = useFlash();

  useEffect(() => { api.veeqo().then(setS).catch(err => setError(err.message)); }, []);

  async function run(what, body, done) {
    setBusy(what);
    try { setS(await api.saveVeeqo(body)); if (done) say(done); return true; }
    catch (err) { say(err.message, true); return false; }
    finally { setBusy(''); }
  }
  async function connect(e) {
    e.preventDefault();
    if (!key.trim()) return;
    if (await run('connect', { apiKey: key.trim() }, 'Veeqo connected')) setKey('');
  }
  async function disconnect() {
    if (!window.confirm('Disconnect Veeqo? The key is removed from the website. Nothing in your Veeqo account changes.')) return;
    setBusy('disconnect');
    try { setS(await api.disconnectVeeqo()); say('Veeqo disconnected'); }
    catch (err) { say(err.message, true); }
    finally { setBusy(''); }
  }

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!s) return <p className="adm-muted">Loading…</p>;

  const direct = s.stores.filter(x => x.direct);
  const store = s.store;

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Veeqo shipping</h1>
          <p className="adm-muted adm-justify">
            Veeqo is the free shipping software where you buy and print the USPS, UPS, FedEx and DHL labels.
            Connected here, the website will send each paid order to Veeqo and bring the tracking number back to the
            customer by itself, so nobody has to type it.
          </p>
        </div>
      </div>

      {/* --------------------------------------------------------- status */}
      <div className="adm-panel">
        <h2>Status</h2>
        <ul className="vq-steps">
          <Step done={s.connected}>
            {s.connected
              ? <>Connected to <b>{s.company?.name}</b> with the key ending <code>{s.keyEnd}</code>{s.connectedAt && <span className="adm-muted"> · since {when(s.connectedAt)}</span>}</>
              : <>Connect your Veeqo account: paste the API key below.</>}
          </Step>
          <Step done={!!store}>
            {store ? <>Orders will go into the Veeqo store <b>{store.name}</b>{store.currency ? ` (${store.currency})` : ''}.</> : <>Choose the Veeqo store the website&apos;s orders go into.</>}
          </Step>
          <Step done={!!s.warehouseId}>
            {s.warehouseId ? <>Shipped from <b>{s.warehouses.find(w => w.id === s.warehouseId)?.name}</b>.</> : <>Choose the warehouse the orders ship from.</>}
          </Step>
          <Step done={!!store && !store.emailsCustomers}>
            {store && store.emailsCustomers
              ? <><b>Turn off Veeqo&apos;s own emails to customers</b> for this store (Veeqo: Settings › Stores › {store.name} › customer notification emails), so customers get only the website&apos;s shipping emails, not two. Then click &ldquo;Check again&rdquo;.</>
              : <>Customers get only the website&apos;s own shipping emails{store ? ' (Veeqo does not email them)' : ''}.</>}
          </Step>
        </ul>
        <p className="notice notice--warn vq-next adm-justify">
          {s.ready
            ? <><b>Ready.</b> The website does not send orders to Veeqo yet: that part is switched on next, after it has been tested with this account. Until then, keep entering the carrier and tracking number in Orders › Details › Shipment as now.</>
            : <><b>Not sending orders to Veeqo yet.</b> Finish the steps above first. Until the connection is switched on, keep entering the carrier and tracking number in Orders › Details › Shipment as now.</>}
        </p>
      </div>

      {/* --------------------------------------------------------- the key */}
      <form className="adm-panel" onSubmit={connect}>
        <h2>{s.connected ? 'Change the API key' : 'Connect Veeqo'}</h2>
        <ol className="vq-how adm-justify">
          <li>Sign in at <a href="https://app.veeqo.com" target="_blank" rel="noopener noreferrer">app.veeqo.com</a> (or create the free account at veeqo.com).</li>
          <li>Go to <b>Settings › API key</b> (in some accounts: <b>Settings › Users</b>, your own user, <b>API key</b>) and copy the key.</li>
          <li>Paste it here and click <b>Connect</b>. The website checks it with Veeqo before keeping it.</li>
        </ol>
        <div className="adm-row" style={{ flexWrap: 'nowrap', maxWidth: 680 }}>
          <input className="adm-input" type="password" autoComplete="off" spellCheck={false} placeholder="Paste the Veeqo API key"
                 value={key} onChange={e => setKey(e.target.value)} aria-label="Veeqo API key" />
          <button type="submit" className="adm-btn" disabled={!!busy || !key.trim()}>{busy === 'connect' ? 'Checking with Veeqo…' : 'Connect'}</button>
        </div>
        <p className="adm-muted adm-justify" style={{ margin: '12px 0 0' }}>
          The key is like a password to your Veeqo account: it is kept on the website&apos;s server only, and never shown
          again here (only its last four characters). Never send it by email or chat.
        </p>
      </form>

      {/* ------------------------------------------------ store and warehouse */}
      {s.connected && (
        <div className="adm-panel">
          <h2>Where the orders go</h2>
          <div className="adm-grid vq-pick">
            <label className="adm-field">
              <span className="adm-label">Veeqo store for website orders</span>
              <select className="adm-select" value={s.channelId || ''} disabled={!!busy}
                      onChange={e => run('store', { channelId: e.target.value }, 'Store saved')}>
                <option value="">{direct.length ? 'Choose a store…' : 'No Direct store yet'}</option>
                {direct.map(x => <option key={x.id} value={x.id}>{x.name}{x.currency ? ` (${x.currency})` : ''}{x.active ? '' : ' · inactive'}</option>)}
              </select>
            </label>
            <label className="adm-field">
              <span className="adm-label">Ships from</span>
              <select className="adm-select" value={s.warehouseId || ''} disabled={!!busy}
                      onChange={e => run('warehouse', { warehouseId: e.target.value }, 'Warehouse saved')}>
                <option value="">{s.warehouses.length ? 'Choose a warehouse…' : 'No warehouse yet'}</option>
                {s.warehouses.map(w => <option key={w.id} value={w.id}>{w.name}{w.place ? ` · ${w.place}` : ''}</option>)}
              </select>
            </label>
          </div>
          {!direct.length && (
            <p className="notice notice--warn adm-justify" style={{ marginTop: 4 }}>
              Veeqo takes orders from a website only into a <b>Direct</b> store. In Veeqo: <b>Settings › Stores › Add store</b>,
              choose <b>Direct</b>, name it <b>tecbro.co</b>, currency <b>USD</b>. Then click &ldquo;Check again&rdquo;.
            </p>
          )}
          {!s.warehouses.length && (
            <p className="notice notice--warn adm-justify" style={{ marginTop: 4 }}>
              Add the address you ship from in Veeqo (<b>Settings › Warehouses</b>), then click &ldquo;Check again&rdquo;.
            </p>
          )}
          {store && store.currency && store.currency !== 'USD' && (
            <p className="notice notice--warn" style={{ marginTop: 4 }}>This store is in {store.currency}; the website sells in USD. Choose a USD store.</p>
          )}
          <div className="adm-row" style={{ marginTop: 12 }}>
            <button type="button" className="adm-btn adm-btn--ghost" disabled={!!busy} onClick={() => run('refresh', { refresh: true }, 'Checked with Veeqo')}>
              {busy === 'refresh' ? 'Checking…' : 'Check again'}
            </button>
            <button type="button" className="adm-btn adm-btn--danger" disabled={!!busy} onClick={disconnect}>Disconnect</button>
            {s.checkedAt && <span className="adm-muted">Last checked with Veeqo {when(s.checkedAt)}</span>}
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- how it will work */}
      <div className="adm-panel">
        <h2>How it will work</h2>
        <ol className="vq-how adm-justify">
          <li>A customer pays on tecbro.co. The order appears in Veeqo by itself, with the address, every item, size and SKU.</li>
          <li>In Veeqo you compare the carriers&apos; prices, buy the label and print it.</li>
          <li>Within minutes the website picks up the carrier and tracking number, marks the order Shipped and sends the customer the &ldquo;on its way&rdquo; email with the tracking button.</li>
          <li>The order tracking page shows the parcel&apos;s progress, and the order turns Delivered by itself when the carrier delivers it.</li>
        </ol>
        <p className="adm-muted adm-justify" style={{ margin: 0 }}>
          Veeqo itself is free; you pay only for the labels. Parcels sent without Veeqo can still be entered by hand in
          Orders › Details › Shipment.
        </p>
      </div>
    </>
  );
}
