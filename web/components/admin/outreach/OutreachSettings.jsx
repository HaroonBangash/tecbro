'use client';

import { useEffect, useState } from 'react';
import { api } from '../../../lib/admin';
import { when } from './shared';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hour = h => (h === 24 ? 'midnight' : h === 0 ? '12 am' : h === 12 ? '12 pm' : h < 12 ? `${h} am` : `${h - 12} pm`);
const dayList = days => (days.join() === '1,2,3,4,5' ? 'Monday to Friday' : days.map(d => DAYS[d]).join(', '));

/** one of the shop's mailboxes: connect it with its password, choose whether it sends the outreach */
function Mailbox({ m, onSaved, say }) {
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [testTo, setTestTo] = useState(null);

  async function run(fn, msg) {
    setBusy(true);
    try { onSaved(await fn()); if (msg) say(msg); return true; }
    catch (err) { say(err.message, true); return false; }
    finally { setBusy(false); }
  }

  return (
    <li className={`or-mbox${m.connected ? ' is-on' : ''}`}>
      <div className="or-mbox__who">
        <b>{m.address}</b>
        <span className={m.connected ? 'or-ok' : 'adm-muted'}>{m.connected ? '● Connected' : '○ Not connected'}</span>
      </div>

      {!m.connected ? (
        <form className="adm-row" onSubmit={async e => { e.preventDefault(); if (await run(() => api.outreach.connectMailbox(m.address, pass), `${m.address} connected`)) setPass(''); }}>
          <input className="adm-input" type="password" value={pass} onChange={e => setPass(e.target.value)} autoComplete="new-password"
            placeholder="Its password (from Hostinger)" aria-label={`Password for ${m.address}`} style={{ maxWidth: 260 }} />
          <button type="submit" className="adm-btn" disabled={!pass || busy}>{busy ? 'Checking…' : 'Connect'}</button>
        </form>
      ) : (
        <div className="or-mbox__on">
          <label className="adm-row" style={{ gap: 8 }}>
            <input type="checkbox" checked={m.outreach} disabled={busy}
              onChange={e => run(() => api.outreach.updateMailbox(m.address, { outreach: e.target.checked }), e.target.checked ? `${m.address} will send outreach emails` : `${m.address} will not send outreach emails`)} />
            Sends the outreach emails
          </label>
          {m.outreach && <span className="adm-muted">{m.sentToday} of {m.capToday} sent today</span>}
          {testTo === null
            ? <button type="button" className="or-link" onClick={() => setTestTo('')}>Send a test</button>
            : (
              <span className="adm-row" style={{ gap: 6 }}>
                <input className="adm-input" type="email" value={testTo} onChange={e => setTestTo(e.target.value)} placeholder="Your own email" style={{ maxWidth: 200 }} aria-label="Send the test to" />
                <button type="button" className="adm-btn adm-btn--ghost" disabled={!testTo || busy}
                  onClick={() => run(async () => { await api.outreach.testEmail(m.address, testTo); setTestTo(null); return null; }, `Test sent from ${m.address}: check ${testTo}`)}>Send</button>
              </span>
            )}
          <button type="button" className="or-link or-link--quiet" disabled={busy}
            onClick={() => window.confirm(`Disconnect ${m.address}? The website forgets its password. The mailbox itself is not touched.`) && run(() => api.outreach.updateMailbox(m.address, { disconnect: true }), 'Disconnected')}>Disconnect</button>
        </div>
      )}
      {(m.error || m.inbox?.error) && <p className="adm-error" style={{ gridColumn: '1 / -1', margin: 0 }}>{m.error || `Reading its inbox failed: ${m.inbox.error}`}</p>}
    </li>
  );
}

export default function OutreachSettings({ say }) {
  const [s, setS] = useState(null);
  const [name, setName] = useState('');
  const [adding, setAdding] = useState(null);
  const [busy, setBusy] = useState(false);

  const take = d => { if (d) { setS(d); setName(d.sender.name); } };
  useEffect(() => { api.outreach.settings().then(take).catch(err => say(err.message, true)); }, [say]);
  if (!s) return <p className="adm-muted">Loading…</p>;

  async function save(body, msg = 'Saved') {
    setBusy(true);
    try { take(await api.outreach.saveSettings(body)); say(msg); }
    catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }
  const g = s.sending;
  const setG = patch => setS(x => ({ ...x, sending: { ...x.sending, ...patch } }));
  const sending = s.mailboxes.filter(m => m.connected && m.outreach);

  return (
    <>
      <div className="adm-panel">
        <h2>1. Your mailboxes</h2>
        <p className="adm-muted" style={{ marginBottom: 14 }}>
          Type each mailbox&apos;s password (the one you set in Hostinger) and click <b>Connect</b>. Tick the ones that
          send the outreach emails; <b>sales@tecbro.co</b> is best, so your other addresses are never affected. Replies
          that arrive in any connected mailbox are picked up.
        </p>
        <ul className="or-mboxes">
          {s.mailboxes.map(m => <Mailbox key={m.address} m={m} onSaved={take} say={say} />)}
        </ul>
        {adding === null
          ? <button type="button" className="or-link" style={{ marginTop: 12 }} onClick={() => setAdding('')}>+ Add another mailbox</button>
          : (
            <div className="adm-row" style={{ marginTop: 12 }}>
              <input className="adm-input" type="email" value={adding} onChange={e => setAdding(e.target.value)} placeholder="name@tecbro.co" style={{ maxWidth: 260 }} aria-label="Mailbox address" />
              <button type="button" className="adm-btn adm-btn--ghost" disabled={!adding}
                onClick={async () => { try { take(await api.outreach.updateMailbox(adding, {})); setAdding(null); } catch (err) { say(err.message, true); } }}>Add</button>
              <button type="button" className="or-link" onClick={() => setAdding(null)}>Cancel</button>
            </div>
          )}
      </div>

      <div className="adm-panel">
        <h2>2. Your name</h2>
        <p className="adm-muted" style={{ marginBottom: 10 }}>Emails come from &ldquo;{name || 'Your name'} at Tecbro&rdquo; and are signed with it.</p>
        <div className="adm-row">
          <input className="adm-input" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Sam Ahmed" style={{ maxWidth: 300 }} aria-label="Your name" />
          <button type="button" className="adm-btn" disabled={busy || name === s.sender.name} onClick={() => save({ sender: { ...s.sender, name } }, 'Name saved')}>Save</button>
        </div>
      </div>

      <div className="adm-panel">
        <h2>3. Sending</h2>
        <label className={`or-switch${g.on ? ' is-on' : ''}`}>
          <input type="checkbox" checked={g.on} disabled={busy || (!g.on && !sending.length)}
            onChange={e => save({ sending: { ...g, on: e.target.checked } }, e.target.checked ? 'Sending is on' : 'Sending is off')} />
          <span>
            <b>{g.on ? 'Sending is ON' : 'Sending is OFF'}</b><br />
            {sending.length
              ? <>Approved emails go from {sending.map(m => m.address).join(' and ')}, {dayList(g.days)}, {hour(g.startHour)} to {hour(g.endHour)} New York time. Today up to {s.cap} in all.</>
              : 'Connect a mailbox and tick "Sends the outreach emails" first.'}
          </span>
        </label>
        <p className="adm-muted" style={{ marginTop: 10 }}>
          A new mailbox starts at {g.startPerDay} emails a day and adds {g.stepPerDay} each day, up to {g.maxPerDay} a day, so it is never taken for a spammer.
        </p>
      </div>

      <details className="adm-panel or-more">
        <summary>More options</summary>
        <p className="adm-muted" style={{ margin: '10px 0 16px' }}>These are already set sensibly; change them only if you need to.</p>

        <div className="adm-grid">
          <div className="adm-field">
            <span className="adm-label">Days</span>
            <div className="adm-row" style={{ gap: 10 }}>
              {DAYS.map((d, i) => (
                <label key={d} className="adm-row" style={{ gap: 4 }}>
                  <input type="checkbox" checked={g.days.includes(i)} onChange={e => setG({ days: e.target.checked ? [...g.days, i].sort() : g.days.filter(x => x !== i) })} />{d}
                </label>
              ))}
            </div>
          </div>
          <div className="adm-field">
            <span className="adm-label">Hours (New York)</span>
            <div className="adm-row">
              <select className="adm-select or-narrow" value={g.startHour} onChange={e => setG({ startHour: Number(e.target.value) })} aria-label="From">
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hour(h)}</option>)}
              </select>
              to
              <select className="adm-select or-narrow" value={g.endHour} onChange={e => setG({ endHour: Number(e.target.value) })} aria-label="Until">
                {Array.from({ length: 24 }, (_, h) => <option key={h + 1} value={h + 1}>{hour(h + 1)}</option>)}
              </select>
            </div>
          </div>
          <div className="adm-field"><label className="adm-label" htmlFor="g-m">Most emails a day, per mailbox</label>
            <input id="g-m" className="adm-input" type="number" min="1" value={g.maxPerDay} onChange={e => setG({ maxPerDay: e.target.value })} /></div>
        </div>
        <label className="adm-row" style={{ gap: 8, marginBottom: 10 }}>
          <input type="checkbox" checked={g.autoFollowups} onChange={e => setG({ autoFollowups: e.target.checked })} />
          Send follow-ups without asking me
        </label>
        <label className="adm-row" style={{ gap: 8, marginBottom: 16 }}>
          <input type="checkbox" checked={g.useAi} disabled={!s.ai} onChange={e => setG({ useAi: e.target.checked })} />
          Let the AI write each first email for the business {s.ai ? '' : '(no AI key is set up)'}
        </label>

        <div className="adm-grid">
          <div className="adm-field"><label className="adm-label" htmlFor="sg-t">Your job title</label>
            <input id="sg-t" className="adm-input" value={s.sender.title} onChange={e => setS({ ...s, sender: { ...s.sender, title: e.target.value } })} placeholder="e.g. Sales manager" /></div>
          <div className="adm-field"><label className="adm-label" htmlFor="sg-p">Phone in the signature</label>
            <input id="sg-p" className="adm-input" value={s.sender.phone} onChange={e => setS({ ...s, sender: { ...s.sender, phone: e.target.value } })} /></div>
          <div className="adm-field"><label className="adm-label" htmlFor="sg-a">Postal address (the law requires it)</label>
            <input id="sg-a" className="adm-input" value={s.address} onChange={e => setS({ ...s, address: e.target.value })} /></div>
        </div>

        <button type="button" className="adm-btn" disabled={busy}
          onClick={() => save({ sending: g, sender: { ...s.sender, name }, address: s.address }, 'Options saved')}>Save options</button>

        <details className="or-fields" style={{ marginTop: 18 }}>
          <summary>Mail servers (only for a mailbox that is not Hostinger&apos;s)</summary>
          <div className="adm-grid" style={{ marginTop: 12 }}>
            {[['smtpHost', 'Sending server'], ['smtpPort', 'Port'], ['imapHost', 'Reading server'], ['imapPort', 'Port']].map(([k, l]) => (
              <div className="adm-field" key={k}><label className="adm-label" htmlFor={`sv-${k}`}>{l}</label>
                <input id={`sv-${k}`} className="adm-input" value={s.servers[k]} onChange={e => setS({ ...s, servers: { ...s.servers, [k]: e.target.value } })} /></div>
            ))}
          </div>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => save({ servers: s.servers }, 'Servers saved')}>Save servers</button>
        </details>
        {s.mailboxes.some(m => m.inbox?.checkedAt) && (
          <p className="adm-muted" style={{ marginTop: 14 }}>Inboxes last read {when(s.mailboxes.map(m => m.inbox?.checkedAt).filter(Boolean).sort().at(-1))}.</p>
        )}
      </details>
    </>
  );
}
