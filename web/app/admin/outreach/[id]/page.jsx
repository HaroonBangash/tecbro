'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '../../../../lib/admin';
import { price } from '../../../../lib/format';
import { useFlash } from '../../../../components/admin/Flash';
import LeadForm from '../../../../components/admin/outreach/LeadForm';
import { STATUS, STATUS_KEYS, Pill, when, day, stepLabel, EVENT_ICON, today } from '../../../../components/admin/outreach/shared';

const OUTCOMES = [
  ['talked', 'Talked'], ['voicemail', 'Left a voicemail'], ['no-answer', 'No answer'], ['call-back', 'Asked me to call back'],
  ['interested', 'Interested'], ['not-interested', 'Not interested'], ['wrong-number', 'Wrong number'],
];
const plusDays = n => { const d = new Date(`${today()}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const ms = v => (v ? new Date(/T/.test(v) ? v : `${v.replace(' ', 'T')}Z`).getTime() : 0);
const firstLine = t => String(t || '').split('\n').map(x => x.trim()).find(Boolean) || '';

/** the emails between the shop and the business, oldest first, as one conversation */
function conversation(d) {
  const mine = d.emails.filter(e => e.status === 'sent').map(e => ({
    key: `e${e.id}`, mine: true, at: e.sent_at, subject: e.subject, body: e.body, from: e.mailbox, step: e.step,
  }));
  const theirs = d.events.filter(e => ['reply', 'autoreply', 'bounce', 'unsubscribe'].includes(e.kind)).map(e => ({
    key: `v${e.id}`, mine: false, kind: e.kind, at: e.at, body: e.body, summary: e.summary,
  }));
  return [...mine, ...theirs].sort((a, b) => ms(a.at) - ms(b.at));
}

function Bubble({ m, name, open, onToggle }) {
  const label = m.mine ? 'You' : m.kind === 'autoreply' ? `${name} (automatic reply)` : m.kind === 'bounce' ? 'Email bounced' : m.kind === 'unsubscribe' ? `${name} asked to stop` : name;
  return (
    <li className={`cv-msg${m.mine ? ' is-mine' : ''} cv-msg--${m.kind || 'sent'}`}>
      <button type="button" className="cv-head" onClick={onToggle} aria-expanded={open}>
        <span className="ib-avatar" aria-hidden="true">{m.mine ? 'T' : (m.kind === 'bounce' ? '!' : name.charAt(0).toUpperCase())}</span>
        <span className="cv-who">
          <b>{label}</b>
          {m.mine && <span className="adm-muted"> · {m.from || 'sent'}{m.step > 0 ? ` · ${stepLabel(m.step).toLowerCase()}` : ''}</span>}
          {!open && <span className="cv-peek">{m.mine ? m.subject : firstLine(m.body) || m.summary}</span>}
        </span>
        <time className="adm-muted">{when(m.at)}</time>
      </button>
      {open && (
        <div className="cv-body">
          {m.mine && <p className="cv-subject">{m.subject}</p>}
          <div className="ib-text">{m.body || m.summary}</div>
        </div>
      )}
    </li>
  );
}

/** the box under the conversation: write to the business, sent at once from its mailbox */
function Composer({ l, onSent, say }) {
  const [c, setC] = useState(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const first = (l.contact || '').split(/\s+/)[0];
  const fresh = sig => `Hi ${first || 'there'},\n\n\n\n${sig}`;

  const load = useCallback(() => api.outreach.compose(l.id).then(r => { setC(r); setSubject(r.subject); setBody(fresh(r.signature)); }).catch(() => {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [l.id]);
  useEffect(() => { load(); }, [load]);
  if (!c) return null;
  if (!c.from) return <p className="adm-muted cv-compose">To write to them from here, connect a mailbox in <Link href="/admin/outreach#settings">Outreach › Settings</Link>.</p>;

  async function send() {
    setBusy(true);
    try { await onSent(subject, body); say(`Sent to ${l.email}`); await load(); }
    catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }
  return (
    <div className="cv-compose">
      <p className="adm-muted">From <b>{c.from}</b> to <b>{l.email}</b>{c.reply ? '. Their last email is quoted under yours.' : '. An unsubscribe line is added under it, as on every pitch.'}</p>
      <input className="adm-input" value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject" aria-label="Subject" />
      <textarea className="adm-textarea" rows={8} value={body} onChange={e => setBody(e.target.value)} aria-label="Your email" style={{ marginTop: 8 }} />
      <button type="button" className="adm-btn" style={{ marginTop: 10 }} disabled={busy || !subject.trim() || body.trim() === fresh(c.signature).trim()} onClick={send}>
        {busy ? 'Sending…' : c.reply ? 'Send reply' : 'Send'}
      </button>
    </div>
  );
}

/** a business: the emails with it, and a short card about it */
export default function OutreachLead({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const [d, setD] = useState(null);
  const [industries, setIndustries] = useState([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [panel, setPanel] = useState('');     // call | note
  const [call, setCall] = useState({ outcome: 'talked', note: '', followUpOn: '' });
  const [note, setNote] = useState('');
  const [opened, setOpened] = useState({});
  const [flashNode, say] = useFlash();

  const load = useCallback(() => api.outreach.lead(id).then(r => { setD(r); if (r.industries) setIndustries(r.industries); }).catch(err => setError(err.message)), [id]);
  useEffect(() => { load(); }, [load]);

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!d) return <p className="adm-muted">Loading…</p>;
  const l = d.lead;

  async function act(fn, msg) {
    try { const r = await fn(); if (r?.lead) setD(x => ({ ...x, ...r })); else await load(); if (msg) say(msg); return true; }
    catch (err) { say(err.message, true); return false; }
  }

  const pending = d.emails.find(e => ['draft', 'queued'].includes(e.status));
  const trade = industries.find(i => i.key === l.industry)?.label || l.industry;
  const canEmail = l.email && !['unsubscribed', 'bounced'].includes(l.status);
  const convo = conversation(d);
  const name = l.contact?.split(/\s+/)[0] || l.company;
  // the newest message and every reply start open; your own earlier emails start folded
  const isOpen = (m, i) => opened[m.key] ?? (i === convo.length - 1 || !m.mine);
  const callsNotes = d.events.filter(e => ['call', 'note'].includes(e.kind));

  return (
    <>
      {flashNode}
      <p style={{ marginBottom: 10 }}><Link href="/admin/outreach#leads" className="adm-muted">← All businesses</Link></p>
      <div className="adm-head">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>{l.company} <Pill status={l.status} /></h1>
          <p className="adm-muted">{[l.contact, l.email, l.phone].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="adm-row">
          <select className="adm-select or-narrow" value={l.status} aria-label="Status"
            onChange={e => act(() => api.outreach.saveLead(l.id, { status: e.target.value }), `Status: ${STATUS[e.target.value][0]}`)}>
            {STATUS_KEYS.map(k => <option key={k} value={k}>{STATUS[k][0]}</option>)}
          </select>
          {l.inSequence
            ? <button type="button" className="adm-btn adm-btn--ghost" onClick={() => act(() => api.outreach.bulk([l.id], 'stop'), 'Automatic emails stopped')}>Stop automatic emails</button>
            : canEmail && ['new', 'contacted'].includes(l.status) && (
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => act(async () => {
                const r = await api.outreach.bulk([l.id], 'start');
                if (!r.started) throw new Error(`Not started: ${r.skipped[0]?.why || 'unknown'}`);
              }, 'First email made: approve it below')}>Start automatic emails</button>
            )}
        </div>
      </div>

      <div className="or-detail">
        <div>
          {pending && (
            <div className="adm-panel or-pending">
              <h2>{pending.status === 'draft' ? 'Waiting for your approval' : 'Approved, going out soon'}</h2>
              <p><b>{pending.subject}</b> <span className="adm-muted">· {stepLabel(pending.step)}{pending.ai === 'pending' ? ' · the AI is writing it' : ''}</span></p>
              <div className="ib-text cv-draft">{pending.body}</div>
              <div className="adm-row" style={{ marginTop: 12 }}>
                {pending.status === 'draft' && pending.ai !== 'pending' && (
                  <button type="button" className="adm-btn" onClick={() => act(() => api.outreach.approve({ ids: [pending.id] }), 'Approved')}>Approve</button>
                )}
                <Link className="adm-btn adm-btn--ghost" href="/admin/outreach#emails">Edit it</Link>
                <button type="button" className="adm-btn adm-btn--danger" onClick={() => act(() => api.outreach.cancelEmail(pending.id), 'Cancelled')}>Don&apos;t send</button>
              </div>
            </div>
          )}

          <div className="adm-panel">
            <h2>Emails</h2>
            {convo.length ? (
              <ul className="cv">
                {convo.map((m, i) => (
                  <Bubble key={m.key} m={m} name={name} open={isOpen(m, i)} onToggle={() => setOpened(o => ({ ...o, [m.key]: !isOpen(m, i) }))} />
                ))}
              </ul>
            ) : <p className="adm-muted" style={{ marginBottom: 14 }}>No emails yet.</p>}
            {canEmail
              ? <Composer l={l} say={say} onSent={(subject, body) => api.outreach.email(l.id, subject, body).then(r => setD(x => ({ ...x, ...r })))} />
              : <p className="adm-muted cv-compose">{l.email ? `This business is marked ${STATUS[l.status][0].toLowerCase()}: it is never emailed again.` : 'No email address: add one with Edit.'}</p>}
          </div>
        </div>

        <div>
          <div className="adm-panel">
            <div className="adm-row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0 }}>About</h2>
              {!editing && <button type="button" className="or-link" onClick={() => setEditing(true)}>Edit</button>}
            </div>
            {editing ? (
              <div style={{ marginTop: 14 }}>
                <LeadForm initial={l} industries={industries} onCancel={() => setEditing(false)}
                  onSave={async f => { const r = await api.outreach.saveLead(l.id, f); setD(x => ({ ...x, ...r })); setEditing(false); say('Saved'); }} />
              </div>
            ) : (
              <dl className="or-dl">
                {(l.contact || l.title) && <><dt>Contact</dt><dd>{[l.contact, l.title].filter(Boolean).join(', ')}</dd></>}
                <dt>Email</dt><dd>{l.email ? <a href={`mailto:${l.email}`}>{l.email}</a> : '–'}
                  {l.mailOk === 'none' && <span className="adm-error"> (cannot receive email)</span>}</dd>
                {l.phone && <><dt>Phone</dt><dd><a href={`tel:${l.phone}`}>{l.phone}</a></dd></>}
                {l.website && <><dt>Website</dt><dd><a href={/^https?:/.test(l.website) ? l.website : `https://${l.website}`} target="_blank" rel="noreferrer noopener">{l.website.replace(/^https?:\/\//, '')}</a></dd></>}
                <dt>Trade</dt><dd>{[trade, [l.city, l.state].filter(Boolean).join(', '), l.crewSize && `crew of ${l.crewSize}`].filter(Boolean).join(' · ')}</dd>
                {l.notes && <><dt>Notes</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{l.notes}</dd></>}
                {l.inSequence && <><dt>Automatic</dt><dd>{l.nextAt ? `${stepLabel(l.step + 1)} on ${when(l.nextAt)}` : 'Next email waiting for approval'}</dd></>}
              </dl>
            )}
            <div className="cv-side-row">
              <label className="adm-label" htmlFor="ld-fu">Remind me on</label>
              <input id="ld-fu" type="date" className="adm-input" value={l.followUpOn}
                onChange={e => act(() => api.outreach.saveLead(l.id, { followUpOn: e.target.value }), e.target.value ? `Reminder set for ${day(e.target.value)}` : 'Reminder cleared')} />
              {(['won', 'quoted', 'interested'].includes(l.status) || l.wonValue) && (
                <>
                  <label className="adm-label" htmlFor="ld-won">Won so far (US$)</label>
                  <input id="ld-won" type="number" min="0" step="0.01" className="adm-input" defaultValue={l.wonValue ?? ''}
                    onBlur={e => String(l.wonValue ?? '') !== e.target.value && act(() => api.outreach.saveLead(l.id, { wonValue: e.target.value }), 'Saved')} />
                </>
              )}
            </div>
          </div>

          <div className="adm-panel">
            <div className="adm-row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0 }}>Calls and notes</h2>
              <div className="adm-row" style={{ gap: 12 }}>
                <button type="button" className="or-link" onClick={() => setPanel(panel === 'call' ? '' : 'call')}>+ Call</button>
                <button type="button" className="or-link" onClick={() => setPanel(panel === 'note' ? '' : 'note')}>+ Note</button>
              </div>
            </div>
            {panel === 'call' && (
              <div style={{ marginTop: 14 }}>
                <select className="adm-select" value={call.outcome} onChange={e => setCall({ ...call, outcome: e.target.value })} aria-label="How the call went">
                  {OUTCOMES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select>
                <textarea className="adm-textarea" style={{ marginTop: 8 }} placeholder="What was said" value={call.note}
                  onChange={e => setCall({ ...call, note: e.target.value })} aria-label="Call notes" />
                <div className="adm-row" style={{ gap: 10, marginTop: 8 }}>
                  <span className="adm-muted">Call again:</span>
                  {[[2, 'in 2 days'], [7, 'in a week'], [30, 'in a month']].map(([n, t]) => (
                    <button key={n} type="button" className={`or-link${call.followUpOn === plusDays(n) ? '' : ' or-link--quiet'}`} onClick={() => setCall({ ...call, followUpOn: call.followUpOn === plusDays(n) ? '' : plusDays(n) })}>{t}</button>
                  ))}
                </div>
                <button type="button" className="adm-btn" style={{ marginTop: 10 }}
                  onClick={async () => { if (await act(() => api.outreach.call(l.id, call), 'Call saved')) { setCall({ outcome: 'talked', note: '', followUpOn: '' }); setPanel(''); } }}>Save the call</button>
              </div>
            )}
            {panel === 'note' && (
              <div style={{ marginTop: 14 }}>
                <textarea className="adm-textarea" value={note} onChange={e => setNote(e.target.value)} aria-label="Note" autoFocus />
                <button type="button" className="adm-btn" style={{ marginTop: 10 }} disabled={!note.trim()}
                  onClick={async () => { if (await act(() => api.outreach.note(l.id, note), 'Note added')) { setNote(''); setPanel(''); } }}>Save the note</button>
              </div>
            )}
            {callsNotes.length > 0 ? (
              <ul className="cv-notes">
                {callsNotes.map(e => (
                  <li key={e.id}>
                    <span aria-hidden="true">{EVENT_ICON[e.kind]}</span>
                    <div><b>{e.kind === 'call' ? e.summary.replace(/^Call: /, 'Call · ') : 'Note'}</b>{e.body && <div className="ib-text">{e.body}</div>}</div>
                    <time className="adm-muted">{when(e.at)}</time>
                  </li>
                ))}
              </ul>
            ) : !panel && <p className="adm-muted" style={{ marginTop: 10 }}>None yet.</p>}
          </div>

          {(d.orders.length > 0 || d.enquiries.length > 0) && (
            <div className="adm-panel">
              <h2>On the shop</h2>
              {d.orders.map(o => (
                <p key={o.reference}><code>{o.reference}</code> {price(o.total)} · {o.status} · {when(o.created_at)}</p>
              ))}
              {d.enquiries.map(m => (
                <details key={m.id}><summary>Message: {m.subject || '(no subject)'} · {when(m.created_at)}</summary><pre className="or-pre">{m.body}</pre></details>
              ))}
            </div>
          )}

          <details className="adm-panel cv-log">
            <summary>Everything that happened ({d.events.length})</summary>
            <ul className="or-timeline" style={{ marginTop: 10 }}>
              {d.events.map(e => (
                <li key={e.id} className="or-ev">
                  <span aria-hidden="true">{EVENT_ICON[e.kind] || '•'}</span>
                  <p>{e.summary}</p>
                  <time className="adm-muted">{when(e.at)}</time>
                </li>
              ))}
            </ul>
          </details>

          <p style={{ textAlign: 'right' }}>
            <button type="button" className="or-link or-link--quiet" onClick={async () => {
              if (!window.confirm(`Delete ${l.company} and its history?`)) return;
              try { await api.outreach.deleteLead(l.id); router.push('/admin/outreach#leads'); } catch (err) { say(err.message, true); }
            }}>Delete this business</button>
          </p>
        </div>
      </div>
    </>
  );
}
