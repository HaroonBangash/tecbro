'use client';

import { useEffect, useState } from 'react';
import { api } from '../../../lib/admin';
import { when } from './shared';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hour = h => (h === 24 ? 'midnight' : h === 0 ? '12 am' : h === 12 ? '12 pm' : h < 12 ? `${h} am` : `${h - 12} pm`);

export default function OutreachSettings({ say }) {
  const [s, setS] = useState(null);
  const [mb, setMb] = useState(null);
  const [pass, setPass] = useState('');
  const [testTo, setTestTo] = useState('');
  const [busy, setBusy] = useState('');

  const load = () => api.outreach.settings().then(d => { setS(d); setMb(d.mailbox); }).catch(err => say(err.message, true));
  useEffect(() => { load(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!s) return <p className="adm-muted">Loading…</p>;

  async function save(body, msg = 'Saved') {
    setBusy('save');
    try { const d = await api.outreach.saveSettings(body); setS(d); setMb(d.mailbox); say(msg); return true; }
    catch (err) { say(err.message, true); return false; }
    finally { setBusy(''); }
  }
  const g = s.sending;
  const setG = patch => setS(x => ({ ...x, sending: { ...x.sending, ...patch } }));

  async function test() {
    setBusy('test');
    try { await api.outreach.testEmail(testTo); say(`Test email sent to ${testTo}. Check that inbox (and its spam folder).`); }
    catch (err) { say(err.message, true); }
    finally { setBusy(''); }
  }
  async function inbox() {
    setBusy('inbox');
    try {
      const r = await api.outreach.checkInbox();
      const f = Object.entries(r.found || {}).map(([k, n]) => `${n} ${k}`).join(', ');
      say(`Inbox read: ${r.checked} new message${r.checked === 1 ? '' : 's'}${f ? ` (${f})` : ''}`);
      load();
    } catch (err) { say(err.message, true); }
    finally { setBusy(''); }
  }

  return (
    <>
      <div className="adm-panel">
        <h2>The mailbox the emails go from</h2>
        <p className="adm-muted" style={{ marginBottom: 16 }}>
          The address businesses see and reply to. Replies arrive in that mailbox as usual, and this page reads them
          every 5 minutes to stop the follow-ups to anyone who has answered. For a Hostinger mailbox, the server
          names below are already right: only the address and its password are needed.
        </p>
        <div className="adm-grid">
          <div className="adm-field">
            <label className="adm-label" htmlFor="m-user">Email address</label>
            <input id="m-user" className="adm-input" type="email" value={mb.user} onChange={e => setMb({ ...mb, user: e.target.value })} placeholder="sales@tecbro.co" autoComplete="off" />
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor="m-pass">Its password</label>
            <input id="m-pass" className="adm-input" type="password" value={pass} onChange={e => setPass(e.target.value)} autoComplete="new-password"
              placeholder={mb.hasPassword ? 'Saved. Type a new one to change it' : 'The mailbox password'} />
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor="m-name">Sender name</label>
            <input id="m-name" className="adm-input" value={mb.fromName} onChange={e => setMb({ ...mb, fromName: e.target.value })} placeholder="e.g. Sam at Tecbro" />
          </div>
        </div>
        <details className="or-fields" style={{ marginBottom: 14 }}>
          <summary>Mail servers (only change these for a mailbox that is not Hostinger&apos;s)</summary>
          <div className="adm-grid" style={{ marginTop: 12 }}>
            <div className="adm-field"><label className="adm-label" htmlFor="m-sh">Sending server (SMTP)</label>
              <input id="m-sh" className="adm-input" value={mb.smtpHost} onChange={e => setMb({ ...mb, smtpHost: e.target.value })} /></div>
            <div className="adm-field"><label className="adm-label" htmlFor="m-sp">Port</label>
              <input id="m-sp" className="adm-input" type="number" value={mb.smtpPort} onChange={e => setMb({ ...mb, smtpPort: e.target.value })} /></div>
            <div className="adm-field"><label className="adm-label" htmlFor="m-ih">Reading server (IMAP)</label>
              <input id="m-ih" className="adm-input" value={mb.imapHost} onChange={e => setMb({ ...mb, imapHost: e.target.value })} /></div>
            <div className="adm-field"><label className="adm-label" htmlFor="m-ip">Port</label>
              <input id="m-ip" className="adm-input" type="number" value={mb.imapPort} onChange={e => setMb({ ...mb, imapPort: e.target.value })} /></div>
          </div>
        </details>
        <div className="adm-row">
          <button type="button" className="adm-btn" disabled={busy === 'save'}
            onClick={async () => { if (await save({ mailbox: { ...mb, pass } }, 'Mailbox saved')) setPass(''); }}>Save mailbox</button>
          {mb.hasPassword && (
            <button type="button" className="adm-btn adm-btn--danger"
              onClick={() => window.confirm('Remove the saved password? Sending stops until a password is saved again.') && save({ mailbox: { removePassword: true }, sending: { on: false } }, 'Password removed')}>Remove password</button>
          )}
        </div>

        {mb.hasPassword && (
          <div className="or-tests">
            <div className="adm-row">
              <input className="adm-input" style={{ maxWidth: 300 }} type="email" value={testTo} onChange={e => setTestTo(e.target.value)} placeholder="Your own email address" aria-label="Send a test email to" />
              <button type="button" className="adm-btn adm-btn--ghost" disabled={!testTo || busy === 'test'} onClick={test}>{busy === 'test' ? 'Sending…' : 'Send a test email'}</button>
              <button type="button" className="adm-btn adm-btn--ghost" disabled={busy === 'inbox'} onClick={inbox}>{busy === 'inbox' ? 'Reading…' : 'Check the inbox now'}</button>
            </div>
            {s.inbox?.checkedAt && !s.inbox.error && <p className="adm-muted">Inbox last read {when(s.inbox.checkedAt)}.</p>}
            {s.inbox?.error && <p className="adm-error">Reading the inbox failed {when(s.inbox.errorAt)}: {s.inbox.error}</p>}
          </div>
        )}
      </div>

      <div className="adm-panel">
        <h2>Your signature and address</h2>
        <div className="adm-grid">
          <div className="adm-field"><label className="adm-label" htmlFor="sg-n">Your name</label>
            <input id="sg-n" className="adm-input" value={s.sender.name} onChange={e => setS({ ...s, sender: { ...s.sender, name: e.target.value } })} /></div>
          <div className="adm-field"><label className="adm-label" htmlFor="sg-t">Your title</label>
            <input id="sg-t" className="adm-input" value={s.sender.title} onChange={e => setS({ ...s, sender: { ...s.sender, title: e.target.value } })} placeholder="e.g. Sales manager" /></div>
          <div className="adm-field"><label className="adm-label" htmlFor="sg-p">Phone</label>
            <input id="sg-p" className="adm-input" value={s.sender.phone} onChange={e => setS({ ...s, sender: { ...s.sender, phone: e.target.value } })} /></div>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="sg-a">Postal address (under every email)</label>
          <input id="sg-a" className="adm-input" value={s.address} onChange={e => setS({ ...s, address: e.target.value })} />
          <p className="adm-muted" style={{ marginTop: 5 }}>US law (CAN-SPAM) requires a real postal address and a way to unsubscribe in every sales email; both are added automatically.</p>
        </div>
        <button type="button" className="adm-btn" onClick={() => save({ sender: s.sender, address: s.address }, 'Signature saved')}>Save signature</button>
      </div>

      <div className="adm-panel">
        <h2>Sending</h2>
        <label className={`or-switch${g.on ? ' is-on' : ''}`}>
          <input type="checkbox" checked={g.on} disabled={!mb.hasPassword}
            onChange={e => save({ sending: { ...g, on: e.target.checked } }, e.target.checked ? 'Sending is on' : 'Sending is off')} />
          <span><b>{g.on ? 'Sending is on' : 'Sending is off'}</b>
            {mb.hasPassword ? ' Approved emails go out within the hours and limits below. Switch off to pause everything at once.' : ' Connect the mailbox first.'}</span>
        </label>

        <div className="adm-grid" style={{ marginTop: 18 }}>
          <div className="adm-field">
            <span className="adm-label">Days (New York time)</span>
            <div className="adm-row" style={{ gap: 12 }}>
              {DAYS.map((d, i) => (
                <label key={d} className="adm-row" style={{ gap: 4 }}>
                  <input type="checkbox" checked={g.days.includes(i)} onChange={e => setG({ days: e.target.checked ? [...g.days, i].sort() : g.days.filter(x => x !== i) })} />{d}
                </label>
              ))}
            </div>
          </div>
          <div className="adm-field">
            <span className="adm-label">Hours (New York time)</span>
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
        </div>

        <h3 className="or-h3">Daily limit</h3>
        <p className="adm-muted" style={{ marginBottom: 12 }}>
          A new mailbox that suddenly sends hundreds of emails is blocked as a spammer. So it starts low and adds a few
          more each day. Today&apos;s limit: <b>{s.cap}</b>. Most mailbox providers allow a few hundred a day in all; keep
          the top limit well under that.
        </p>
        <div className="adm-grid">
          <div className="adm-field"><label className="adm-label" htmlFor="g-s">First day</label>
            <input id="g-s" className="adm-input" type="number" min="1" value={g.startPerDay} onChange={e => setG({ startPerDay: e.target.value })} /></div>
          <div className="adm-field"><label className="adm-label" htmlFor="g-st">More each day</label>
            <input id="g-st" className="adm-input" type="number" min="0" value={g.stepPerDay} onChange={e => setG({ stepPerDay: e.target.value })} /></div>
          <div className="adm-field"><label className="adm-label" htmlFor="g-m">Most a day</label>
            <input id="g-m" className="adm-input" type="number" min="1" value={g.maxPerDay} onChange={e => setG({ maxPerDay: e.target.value })} /></div>
          <div className="adm-field"><label className="adm-label" htmlFor="g-g">Seconds between emails (at least)</label>
            <input id="g-g" className="adm-input" type="number" min="30" value={g.gapSeconds} onChange={e => setG({ gapSeconds: e.target.value })} /></div>
        </div>

        <h3 className="or-h3">Automation</h3>
        <label className="adm-row" style={{ gap: 8, marginBottom: 10 }}>
          <input type="checkbox" checked={g.autoFollowups} onChange={e => setG({ autoFollowups: e.target.checked })} />
          Send follow-ups without asking (off: each follow-up waits in Emails for your approval, like a first email)
        </label>
        <label className="adm-row" style={{ gap: 8, marginBottom: 10 }}>
          <input type="checkbox" checked={g.useAi} disabled={!s.ai} onChange={e => setG({ useAi: e.target.checked })} />
          Let the AI write each first email for the business&apos;s trade and city {s.ai ? '' : '(no Gemini key is set up)'}
        </label>
        <div className="adm-field" style={{ maxWidth: 260 }}>
          <label className="adm-label" htmlFor="g-ai">AI emails a day, at most</label>
          <input id="g-ai" className="adm-input" type="number" min="0" value={g.aiPerDay} onChange={e => setG({ aiPerDay: e.target.value })} />
          <p className="adm-muted" style={{ marginTop: 5 }}>The shop&apos;s chat assistant uses the same free AI allowance; this leaves it room.</p>
        </div>
        <button type="button" className="adm-btn" onClick={() => save({ sending: g }, 'Sending settings saved')}>Save sending settings</button>
      </div>
    </>
  );
}
