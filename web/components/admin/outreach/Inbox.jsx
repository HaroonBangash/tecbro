'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '../../../lib/admin';

/**
 * The shop's connected mailboxes, read live, like webmail (Admin › Mail).
 * A list of emails (unread in bold); click one to read it and reply.
 * `box` set by the page shows that mailbox only ('' = all) and hides the picker.
 */
const PAGE = 50;
const sameDay = (a, b) => a.toDateString() === b.toDateString();
const tf = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const mf = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const yf = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const ff = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
function shortDate(iso) {
  const d = new Date(iso), now = new Date();
  return sameDay(d, now) ? tf.format(d) : d.getFullYear() === now.getFullYear() ? mf.format(d) : yf.format(d);
}
const who = a => a?.name || a?.address || '(unknown)';
const size = n => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const FREE_MAIL = /^(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|mac|proton|protonmail|gmx|mail|zoho)\./i;

/** a business name from an email: "Urbanlane" from info@urbanlane.uk, or the person's name for a gmail address */
function guessCompany(a) {
  const domain = (a.address.split('@')[1] || '');
  if (FREE_MAIL.test(domain)) return a.name || a.address.split('@')[0];
  const base = domain.split('.').slice(0, -1).filter(p => !/^(co|com|org|net|ac)$/.test(p)).pop() || domain;
  return base.split(/[-_]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

/** an HTML email, shown as sent but harmless: no scripts, no forms; links open in a new tab */
function HtmlBody({ html }) {
  const ref = useRef(null);
  const doc = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http: data:; style-src 'unsafe-inline' https:; font-src https: data:">
<base target="_blank"><style>body{margin:0;font:14px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1d2125;word-break:break-word}img{max-width:100%;height:auto}</style>
</head><body>${String(html).replace(/<meta[^>]*http-equiv[^>]*>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '')}</body></html>`;
  const fit = () => {
    const f = ref.current;
    try {
      const b = f?.contentDocument?.body;
      if (b) f.style.height = `${Math.max(80, Math.min(6000, b.getBoundingClientRect().height + 24))}px`;
    } catch { /* leave the default height */ }
  };
  useEffect(() => { const t = setTimeout(fit, 400); return () => clearTimeout(t); });
  return <iframe ref={ref} title="The email" className="ib-html" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={doc} onLoad={fit} />;
}

/** one email, opened: read it, reply to it */
function Message({ at, onBack, onChanged, say }) {
  const [m, setM] = useState(null);
  const [error, setError] = useState('');
  const [reply, setReply] = useState(null);   // null = closed
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    api.outreach.message({ box: at.mailbox, folder: at.folder, uid: at.uid })
      .then(r => { if (live) { setM(r); onChanged(); } })
      .catch(err => live && setError(err.message));
    return () => { live = false; };
  }, [at.mailbox, at.folder, at.uid, onChanged]);

  if (error) return <div className="adm-panel"><button type="button" className="or-link" onClick={onBack}>← Back</button><p className="adm-error" style={{ marginTop: 12 }}>{error}</p></div>;
  if (!m) return <div className="adm-panel"><p className="adm-muted">Opening…</p></div>;

  const fresh = `\n\n${m.signature || ''}`;
  const inbox = m.folder === 'inbox';
  async function send() {
    setBusy(true);
    try {
      await api.outreach.reply({ box: m.mailbox, folder: m.folder, uid: m.uid, body: reply });
      say(`Reply sent to ${m.replyTo.address || m.from.address}`);
      setReply(null);
      onChanged();
    } catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }
  async function addBusiness() {
    try {
      const r = await api.outreach.createLead({ company: guessCompany(m.from), contact: m.from.name, email: m.from.address, source: 'inbox' });
      setM({ ...m, lead: { id: r.lead.id, company: r.lead.company } });
      say(`${r.lead.company} added to Businesses`);
    } catch (err) { say(err.message, true); }
  }

  return (
    <div className="adm-panel ib-read">
      <div className="adm-row" style={{ justifyContent: 'space-between' }}>
        <button type="button" className="or-link" onClick={onBack}>← Back to {inbox ? 'Inbox' : 'Sent'}</button>
        {inbox && (
          <button type="button" className="or-link or-link--quiet" onClick={async () => {
            try { await api.outreach.markUnread({ box: m.mailbox, folder: m.folder, uid: m.uid }); onChanged(); onBack(); } catch (err) { say(err.message, true); }
          }}>Mark as unread</button>
        )}
      </div>

      <h2 className="ib-subject">{m.subject || '(no subject)'}</h2>
      <div className="ib-head">
        <span className="ib-avatar" aria-hidden="true">{who(m.from).charAt(0).toUpperCase()}</span>
        <div>
          <b>{who(m.from)}</b> {m.from.name && <span className="adm-muted">&lt;{m.from.address}&gt;</span>}
          <div className="adm-muted">to {m.to.map(t => t.address).join(', ') || m.mailbox}{m.cc.length ? `, cc ${m.cc.map(t => t.address).join(', ')}` : ''}</div>
        </div>
        <time className="adm-muted">{ff.format(new Date(m.date))}</time>
      </div>

      {inbox && (
        <p className="ib-lead">
          {m.lead
            ? <>On your list: <Link href={`/admin/outreach/${m.lead.id}`}><b>{m.lead.company}</b></Link></>
            : <button type="button" className="or-link" onClick={addBusiness}>+ Add {guessCompany(m.from)} to Businesses</button>}
        </p>
      )}

      <div className="ib-body">
        {m.html ? <HtmlBody html={m.html} /> : <div className="ib-text">{m.text || '(this email has no text)'}</div>}
      </div>

      {m.files.length > 0 && (
        <ul className="ib-files">
          {m.files.map(f => (
            <li key={f.part}>
              <a href={`/api/admin/outreach/inbox/file?${new URLSearchParams({ box: m.mailbox, folder: m.folder, uid: m.uid, part: f.part })}`}>📎 {f.name}</a>
              <span className="adm-muted"> {size(f.size)}</span>
            </li>
          ))}
        </ul>
      )}

      {inbox && (reply === null ? (
        <button type="button" className="adm-btn" style={{ marginTop: 18 }} onClick={() => setReply(fresh)}>↩ Reply</button>
      ) : (
        <div className="ib-reply">
          <p className="adm-muted">From <b>{m.mailbox}</b> to <b>{m.replyTo.address || m.from.address}</b>. Their email is quoted under your reply.</p>
          <textarea className="adm-textarea" rows={10} value={reply} onChange={e => setReply(e.target.value)} autoFocus aria-label="Your reply"
            onFocus={e => { if (reply === fresh) e.target.setSelectionRange(0, 0); }} />
          <div className="adm-row" style={{ marginTop: 10 }}>
            <button type="button" className="adm-btn" disabled={busy || reply.trim() === fresh.trim()} onClick={send}>{busy ? 'Sending…' : 'Send'}</button>
            <button type="button" className="or-link" onClick={() => setReply(null)}>Cancel</button>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Inbox({ go, say, onUnread, box: fixedBox, folder: startFolder = 'inbox' }) {
  const [folder, setFolder] = useState(startFolder);
  const [ownBox, setBox] = useState('');
  const box = fixedBox ?? ownBox;
  useEffect(() => { setFolder(startFolder); setLimit(PAGE); }, [fixedBox, startFolder]);
  const [limit, setLimit] = useState(PAGE);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(null);
  const [boxes, setBoxes] = useState([]);   // every connected mailbox, for the picker

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.outreach.inbox({ box, folder, limit, q });
      setData(r);
      if (!box) { setBoxes(r.boxes); onUnread?.(r.boxes.reduce((a, b) => a + b.unread, 0), r.boxes); }
    } catch (err) { say(err.message, true); }
    finally { setLoading(false); }
  }, [box, folder, limit, q, say, onUnread]);

  useEffect(() => { if (!open) load(); }, [load, open]);
  // new mail shows up by itself while the list is open
  useEffect(() => {
    if (open) return;
    const t = setInterval(load, 60e3);
    return () => clearInterval(t);
  }, [load, open]);
  useEffect(() => {
    const t = setTimeout(() => setQ(x => (x === search.trim() ? x : search.trim())), 400);
    return () => clearTimeout(t);
  }, [search]);

  const refreshCount = useCallback(() => { api.outreach.inboxUnread().then(r => onUnread?.(r.total)).catch(() => {}); }, [onUnread]);

  if (open) return <Message at={open} onBack={() => setOpen(null)} onChanged={refreshCount} say={say} />;

  if (data?.none) {
    return (
      <div className="adm-panel">
        <p className="adm-empty">
          No mailbox is connected yet. Go to <button type="button" className="or-link" onClick={() => go('settings')}>Settings</button>,
          type each mailbox&apos;s password and click <b>Connect</b>; its emails then show here.
        </p>
      </div>
    );
  }

  const unread = (data?.boxes || []).filter(b => !box || b.address === box).reduce((a, b) => a + b.unread, 0);
  const errors = (data?.boxes || []).filter(b => b.error);
  return (
    <div className="adm-panel ib">
      <div className="ib-bar">
        <div className="adm-row" style={{ gap: 6 }} role="tablist" aria-label="Folder">
          {[['inbox', `Inbox${unread ? ` (${unread})` : ''}`], ['sent', 'Sent']].map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={folder === k} className={`adm-btn ${folder === k ? '' : 'adm-btn--ghost'}`}
              onClick={() => { setFolder(k); setLimit(PAGE); }}>{l}</button>
          ))}
        </div>
        {fixedBox === undefined && <select className="adm-select or-narrow" value={box} onChange={e => { setBox(e.target.value); setLimit(PAGE); }} aria-label="Mailbox">
          <option value="">All mailboxes</option>
          {boxes.map(b => <option key={b.address} value={b.address}>{b.address}{b.unread ? ` (${b.unread} unread)` : ''}</option>)}
        </select>}
        <input className="adm-input adm-search" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, address, subject" aria-label="Search emails" />
        <button type="button" className="adm-btn adm-btn--ghost" disabled={loading} onClick={load}>{loading ? 'Loading…' : '↻ Refresh'}</button>
      </div>

      {errors.map(b => <p key={b.address} className="adm-error" style={{ margin: '0 0 10px' }}>{b.address}: {b.error}</p>)}

      {!data ? <p className="adm-muted">Opening the mailboxes…</p> : !data.items.length ? (
        <p className="adm-empty">{q ? 'No email matches.' : folder === 'inbox' ? 'The inbox is empty.' : 'Nothing sent yet.'}</p>
      ) : (
        <ul className="ib-list">
          {data.items.map(i => {
            const other = folder === 'sent' ? `To: ${i.to.map(who).join(', ')}` : who(i.from);
            return (
              <li key={`${i.mailbox}-${i.uid}`}>
                <button type="button" className={`ib-row${i.unread ? ' is-unread' : ''}`} onClick={() => setOpen(i)}>
                  <span className="ib-dot" aria-label={i.unread ? 'Unread' : undefined}>{i.unread ? '●' : ''}</span>
                  <span className="ib-who">{other}</span>
                  <span className="ib-what">
                    {i.lead && <span className="ib-tag">{i.lead.company}</span>}
                    {i.answered && <span className="adm-muted" title="You replied">↩ </span>}
                    {i.subject || '(no subject)'}
                    {i.files && <span aria-label="Has files"> 📎</span>}
                  </span>
                  {!box && boxes.length > 1 && <span className="ib-box">{i.mailbox.split('@')[0]}@</span>}
                  <time className="ib-date">{shortDate(i.date)}</time>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {data?.more && (
        <div style={{ textAlign: 'center', marginTop: 14 }}>
          <button type="button" className="adm-btn adm-btn--ghost" disabled={loading} onClick={() => setLimit(l => l + PAGE)}>Show older emails</button>
        </div>
      )}
    </div>
  );
}
