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

/** a business: its details, where it stands, everything said to it, and its orders on the shop */
export default function OutreachLead({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const [d, setD] = useState(null);
  const [industries, setIndustries] = useState([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [panel, setPanel] = useState('');     // call | note | email
  const [call, setCall] = useState({ outcome: 'talked', note: '', followUpOn: '' });
  const [note, setNote] = useState('');
  const [mail, setMail] = useState({ subject: '', body: '' });
  const [openEmail, setOpenEmail] = useState(null);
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

  return (
    <>
      {flashNode}
      <p style={{ marginBottom: 10 }}><Link href="/admin/outreach#leads" className="adm-muted">← All businesses</Link></p>
      <div className="adm-head">
        <div>
          <h1>{l.company}</h1>
          <p className="adm-muted">
            {[trade, [l.city, l.state].filter(Boolean).join(', '), l.crewSize && `crew of ${l.crewSize}`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="adm-row">
          <select className="adm-select or-narrow" value={l.status} aria-label="Status"
            onChange={e => act(() => api.outreach.saveLead(l.id, { status: e.target.value }), `Status: ${STATUS[e.target.value][0]}`)}>
            {STATUS_KEYS.map(k => <option key={k} value={k}>{STATUS[k][0]}</option>)}
          </select>
          {l.inSequence
            ? <button type="button" className="adm-btn adm-btn--ghost" onClick={() => act(() => api.outreach.bulk([l.id], 'stop'), 'Emails stopped')}>Stop emails</button>
            : canEmail && ['new', 'contacted'].includes(l.status) && (
              <button type="button" className="adm-btn" onClick={() => act(async () => {
                const r = await api.outreach.bulk([l.id], 'start');
                if (!r.started) throw new Error(`Not started: ${r.skipped[0]?.why || 'unknown'}`);
              }, 'First email made: approve it below or in Emails')}>Start emails</button>
            )}
          <button type="button" className="adm-btn adm-btn--danger" onClick={async () => {
            if (!window.confirm(`Delete ${l.company} and its history?`)) return;
            try { await api.outreach.deleteLead(l.id); router.push('/admin/outreach#leads'); } catch (err) { say(err.message, true); }
          }}>Delete</button>
        </div>
      </div>

      <div className="or-detail">
        <div>
          <div className="adm-panel">
            <div className="adm-row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0 }}>Details</h2>
              {!editing && <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setEditing(true)}>Edit</button>}
            </div>
            {editing ? (
              <div style={{ marginTop: 14 }}>
                <LeadForm initial={l} industries={industries} onCancel={() => setEditing(false)}
                  onSave={async f => { const r = await api.outreach.saveLead(l.id, f); setD(x => ({ ...x, ...r })); setEditing(false); say('Saved'); }} />
              </div>
            ) : (
              <dl className="or-dl">
                <dt>Status</dt><dd><Pill status={l.status} /></dd>
                <dt>Contact</dt><dd>{[l.contact, l.title].filter(Boolean).join(', ') || '–'}</dd>
                <dt>Email</dt><dd>{l.email ? <a href={`mailto:${l.email}`}>{l.email}</a> : '–'}
                  {l.mailOk === 'none' && <span className="adm-error"> (this domain cannot receive email)</span>}</dd>
                <dt>Phone</dt><dd>{l.phone ? <a href={`tel:${l.phone}`}>{l.phone}</a> : '–'}</dd>
                <dt>Website</dt><dd>{l.website ? <a href={l.website} target="_blank" rel="noreferrer noopener">{l.website.replace(/^https?:\/\//, '')}</a> : '–'}</dd>
                <dt>Trade</dt><dd>{trade}</dd>
                <dt>Tags</dt><dd>{l.tags.length ? l.tags.join(', ') : '–'}</dd>
                <dt>Source</dt><dd>{l.source || '–'}</dd>
                <dt>Emails</dt><dd>{l.step} sent{l.inSequence ? (l.nextAt ? `, ${stepLabel(l.step + 1).toLowerCase()} due ${when(l.nextAt)}` : ', next one waiting') : ''}</dd>
                <dt>Last contact</dt><dd>{when(l.lastContactAt) || '–'}</dd>
                {l.notes && <><dt>Notes</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{l.notes}</dd></>}
              </dl>
            )}
          </div>

          <div className="adm-panel">
            <h2>Reminder and value</h2>
            <div className="adm-grid">
              <div className="adm-field">
                <label className="adm-label" htmlFor="ld-fu">Follow up on</label>
                <input id="ld-fu" type="date" className="adm-input" value={l.followUpOn}
                  onChange={e => act(() => api.outreach.saveLead(l.id, { followUpOn: e.target.value }), e.target.value ? `Reminder set for ${day(e.target.value)}` : 'Reminder cleared')} />
                <p className="adm-muted" style={{ marginTop: 5 }}>It shows in Overview › Follow-ups due on the day.</p>
              </div>
              <div className="adm-field">
                <label className="adm-label" htmlFor="ld-won">Won so far (US$)</label>
                <input id="ld-won" type="number" min="0" step="0.01" className="adm-input" defaultValue={l.wonValue ?? ''}
                  onBlur={e => String(l.wonValue ?? '') !== e.target.value && act(() => api.outreach.saveLead(l.id, { wonValue: e.target.value }), 'Saved')} />
              </div>
            </div>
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
        </div>

        <div>
          <div className="adm-panel">
            <div className="adm-row">
              <button type="button" className={`adm-btn ${panel === 'call' ? '' : 'adm-btn--ghost'}`} onClick={() => setPanel(panel === 'call' ? '' : 'call')}>Log a call</button>
              <button type="button" className={`adm-btn ${panel === 'note' ? '' : 'adm-btn--ghost'}`} onClick={() => setPanel(panel === 'note' ? '' : 'note')}>Add a note</button>
              {canEmail && <button type="button" className={`adm-btn ${panel === 'email' ? '' : 'adm-btn--ghost'}`} onClick={() => setPanel(panel === 'email' ? '' : 'email')}>Write an email</button>}
            </div>

            {panel === 'call' && (
              <div style={{ marginTop: 14 }}>
                <div className="adm-grid">
                  <div className="adm-field"><label className="adm-label" htmlFor="c-o">How it went</label>
                    <select id="c-o" className="adm-select" value={call.outcome} onChange={e => setCall({ ...call, outcome: e.target.value })}>
                      {OUTCOMES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                    </select></div>
                  <div className="adm-field"><label className="adm-label" htmlFor="c-f">Follow up on</label>
                    <input id="c-f" type="date" className="adm-input" value={call.followUpOn} onChange={e => setCall({ ...call, followUpOn: e.target.value })} />
                    <div className="adm-row" style={{ gap: 6, marginTop: 6 }}>
                      {[[2, 'In 2 days'], [7, 'A week'], [30, 'A month']].map(([n, t]) => (
                        <button key={n} type="button" className="or-link" onClick={() => setCall({ ...call, followUpOn: plusDays(n) })}>{t}</button>
                      ))}
                    </div></div>
                </div>
                <textarea className="adm-textarea" placeholder="What was said: crew size, what they wear now, when they buy…" value={call.note}
                  onChange={e => setCall({ ...call, note: e.target.value })} aria-label="Call notes" />
                <button type="button" className="adm-btn" style={{ marginTop: 10 }}
                  onClick={async () => { if (await act(() => api.outreach.call(l.id, call), 'Call logged')) { setCall({ outcome: 'talked', note: '', followUpOn: '' }); setPanel(''); } }}>Save the call</button>
              </div>
            )}
            {panel === 'note' && (
              <div style={{ marginTop: 14 }}>
                <textarea className="adm-textarea" value={note} onChange={e => setNote(e.target.value)} aria-label="Note" />
                <button type="button" className="adm-btn" style={{ marginTop: 10 }} disabled={!note.trim()}
                  onClick={async () => { if (await act(() => api.outreach.note(l.id, note), 'Note added')) { setNote(''); setPanel(''); } }}>Add the note</button>
              </div>
            )}
            {panel === 'email' && (
              <div style={{ marginTop: 14 }}>
                <p className="adm-muted" style={{ marginBottom: 10 }}>A one-off email (a quote, an answer). It goes with the next send, inside the sending hours, with your address and an unsubscribe link under it.</p>
                <input className="adm-input" placeholder="Subject" value={mail.subject} onChange={e => setMail({ ...mail, subject: e.target.value })} aria-label="Subject" />
                <textarea className="adm-textarea" rows={8} style={{ marginTop: 8 }} value={mail.body} onChange={e => setMail({ ...mail, body: e.target.value })} aria-label="Email"
                  placeholder={`Hi ${l.contact?.split(' ')[0] || 'there'},\n\n`} />
                <button type="button" className="adm-btn" style={{ marginTop: 10 }} disabled={!mail.subject.trim() || !mail.body.trim()}
                  onClick={async () => { if (await act(() => api.outreach.email(l.id, mail.subject, mail.body), 'Queued: it goes with the next send')) { setMail({ subject: '', body: '' }); setPanel(''); } }}>Send</button>
              </div>
            )}
          </div>

          {pending && (
            <div className="adm-panel or-pending">
              <h2>{pending.status === 'draft' ? 'Waiting for your approval' : 'Approved, waiting to go'}</h2>
              <p><b>{pending.subject}</b> <span className="adm-muted">· {stepLabel(pending.step)}{pending.ai === 'pending' ? ' · the AI is writing it' : ''}</span></p>
              <pre className="or-pre">{pending.body}</pre>
              <div className="adm-row">
                {pending.status === 'draft' && pending.ai !== 'pending' && (
                  <button type="button" className="adm-btn" onClick={() => act(() => api.outreach.approve({ ids: [pending.id] }), 'Approved')}>Approve</button>
                )}
                <Link className="adm-btn adm-btn--ghost" href="/admin/outreach#emails">Edit in Emails</Link>
                <button type="button" className="adm-btn adm-btn--danger" onClick={() => act(() => api.outreach.cancelEmail(pending.id), 'Cancelled')}>Don&apos;t send</button>
              </div>
            </div>
          )}

          <div className="adm-panel">
            <h2>History</h2>
            <ul className="or-timeline">
              {d.events.map(e => {
                return (
                  <li key={e.id} className={`or-ev or-ev--${e.kind}`}>
                    <span aria-hidden="true">{EVENT_ICON[e.kind] || '•'}</span>
                    <div>
                      <p>{e.summary}</p>
                      {e.body && e.kind !== 'sent' && <pre className="or-pre">{e.body}</pre>}
                      {e.kind === 'sent' && e.body && (
                        <>
                          <button type="button" className="or-link" onClick={() => setOpenEmail(openEmail === e.id ? null : e.id)}>{openEmail === e.id ? 'Hide the email' : 'Show the email'}</button>
                          {openEmail === e.id && <pre className="or-pre">{e.body}</pre>}
                        </>
                      )}
                    </div>
                    <time className="adm-muted">{when(e.at)}</time>
                  </li>
                );
              })}
            </ul>
            {['unsubscribed', 'bounced'].includes(l.status) && (
              <p className="adm-muted" style={{ marginTop: 10 }}>This address is blocked: it will never be emailed again, even if it is imported again.</p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
