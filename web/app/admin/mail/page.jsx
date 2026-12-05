'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../lib/admin';
import { useFlash } from '../../../components/admin/Flash';
import Inbox from '../../../components/admin/outreach/Inbox';

/**
 * Mail (Dec 2026): the shop's mailboxes in one place. A card for each
 * (sales@, info@, support@, orders@) says what it is for; pick one to see its
 * Inbox and Sent, and "Write an email" sends a plain email from any of them
 * to any address -- no business to set up first. The emails the shop sends
 * customers about their orders are in orders@'s Sent.
 * Server: routes/outreach.js (/mail/boxes, /mail/send) and outreach/inbox.js.
 */
function Compose({ boxes, from: start, onClose, say }) {
  const [from, setFrom] = useState(start || boxes[0]?.address || '');
  const sigOf = a => boxes.find(b => b.address === a)?.signature || '';
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState(`Hi,\n\n\n\n${sigOf(from)}`);
  const [busy, setBusy] = useState(false);

  /* a different mailbox: its own signature, the rest of the message kept */
  function pick(a) {
    const old = sigOf(from);
    setBody(b => (old && b.endsWith(old) ? b.slice(0, -old.length) + sigOf(a) : b));
    setFrom(a);
  }
  async function send(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.outreach.sendMail({ from, to: to.trim(), subject, body });
      say(`Email sent to ${to.trim()} from ${from}`);
      onClose(true);
    } catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }

  return (
    <form className="adm-panel ml-compose" onSubmit={send}>
      <div className="adm-row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>New email</h2>
        <button type="button" className="or-link" onClick={() => onClose(false)}>Cancel</button>
      </div>
      <div className="ml-fields">
        <label className="adm-label" htmlFor="ml-from">From</label>
        <select id="ml-from" className="adm-select" value={from} onChange={e => pick(e.target.value)}>
          {boxes.map(b => <option key={b.address} value={b.address}>{b.address} ({b.label})</option>)}
        </select>
        <label className="adm-label" htmlFor="ml-to">To</label>
        <input id="ml-to" className="adm-input" type="email" required placeholder="name@example.com" value={to}
               onChange={e => setTo(e.target.value)} autoFocus autoComplete="off" />
        <label className="adm-label" htmlFor="ml-subject">Subject</label>
        <input id="ml-subject" className="adm-input" required value={subject} onChange={e => setSubject(e.target.value)} />
      </div>
      <textarea className="adm-textarea" rows={12} value={body} onChange={e => setBody(e.target.value)} aria-label="Message"
                onFocus={e => { if (e.target.selectionStart === e.target.value.length) e.target.setSelectionRange(4, 4); }} />
      <div className="adm-row" style={{ marginTop: 12 }}>
        <button type="submit" className="adm-btn" disabled={busy || !to.trim() || !subject.trim()}>{busy ? 'Sending…' : 'Send'}</button>
        <span className="adm-muted">A copy goes in {from}&rsquo;s Sent.</span>
      </div>
    </form>
  );
}

export default function AdminMail() {
  const [flashNode, say] = useFlash();
  const [boxes, setBoxes] = useState(null);
  const [error, setError] = useState('');
  const [box, setBox] = useState('');          // '' = every mailbox
  const [folder, setFolder] = useState('inbox');
  const [unread, setUnread] = useState({});
  const [writing, setWriting] = useState(false);
  const [round, setRound] = useState(0);       // a new key after sending, so the list reloads

  useEffect(() => { api.outreach.mailBoxes().then(r => setBoxes(r.boxes)).catch(err => setError(err.message)); }, []);
  useEffect(() => { api.outreach.inboxUnread().then(r => setUnread(Object.fromEntries(r.boxes.map(b => [b.address, b.unread])))).catch(() => {}); }, [round]);
  const onUnread = useCallback((total, list) => { if (list) setUnread(Object.fromEntries(list.map(b => [b.address, b.unread]))); }, []);

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!boxes) return <p className="adm-muted">Loading…</p>;

  const total = Object.values(unread).reduce((a, n) => a + n, 0);
  const chosen = boxes.find(b => b.address === box);

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Mail</h1>
          <p className="adm-muted">The shop&rsquo;s mailboxes. Pick one to read it, or write to anyone from any of them.</p>
        </div>
        <button type="button" className="adm-btn" onClick={() => setWriting(true)}>✎ Write an email</button>
      </div>

      {!boxes.length ? (
        <div className="adm-panel">
          <p className="adm-empty">
            No mailbox is connected yet. In <a href="/admin/outreach#settings">Outreach › Settings</a>, type each
            mailbox&rsquo;s password (the one set in Hostinger) and click <b>Connect</b>.
          </p>
        </div>
      ) : (
        <>
          <div className="ml-boxes" role="tablist" aria-label="Mailbox">
            <button type="button" role="tab" aria-selected={box === ''} className={`ml-box${box === '' ? ' is-on' : ''}`}
                    onClick={() => { setBox(''); setFolder('inbox'); }}>
              <span className="ml-box__top"><b>All mailboxes</b>{total > 0 && <span className="ib-count">{total}</span>}</span>
              <span className="ml-box__about">Everything that came in, newest first.</span>
            </button>
            {boxes.map(b => (
              <button key={b.address} type="button" role="tab" aria-selected={box === b.address}
                      className={`ml-box${box === b.address ? ' is-on' : ''}`} onClick={() => { setBox(b.address); setFolder('inbox'); }}>
                <span className="ml-box__top"><b>{b.label}</b>{unread[b.address] > 0 && <span className="ib-count">{unread[b.address]}</span>}</span>
                <span className="ml-box__addr">{b.address}</span>
                <span className="ml-box__about">{b.about}</span>
              </button>
            ))}
          </div>

          {writing && (
            <Compose boxes={boxes} from={box || (boxes.find(b => b.address.startsWith('sales@')) || boxes[0]).address} say={say}
                     onClose={sent => { setWriting(false); if (sent) { setFolder('sent'); setRound(r => r + 1); } }} />
          )}

          {chosen && /^orders@/.test(chosen.address) && (
            <p className="ml-hint">The emails customers get about their orders (confirmation, on its way, delivered) are under <b>Sent</b>.</p>
          )}

          <Inbox key={`${box}-${folder}-${round}`} box={box} folder={folder} say={say} onUnread={onUnread}
                 go={() => { window.location.href = '/admin/outreach#settings'; }} />
        </>
      )}
    </>
  );
}
