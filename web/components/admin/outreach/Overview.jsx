'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../../../lib/admin';
import { price } from '../../../lib/format';
import { STATUS, Pill, when, day, EVENT_ICON } from './shared';

const pct = v => (v == null ? '–' : `${Math.round(v * 100)}%`);

/** what to do first, until it is done */
function Setup({ setup, sending, go }) {
  const steps = [
    [setup.mailbox, 'Connect the mailbox the emails go from', 'settings', 'Settings'],
    [setup.sender && setup.address, 'Add your name for the signature, and the postal address (the law requires it in every email)', 'settings', 'Settings'],
    [setup.pricing, 'Fill in your volume discounts (until then emails say "volume pricing on request")', 'kit', 'Sales kit'],
    [setup.leads, 'Add the businesses: import a spreadsheet or add them one by one', 'leads', 'Businesses'],
    [sending.on, 'Start emails for some businesses, approve them, and switch sending on', 'emails', 'Emails'],
  ];
  if (steps.every(s => s[0])) return null;
  return (
    <div className="adm-panel">
      <h2>Getting started</h2>
      <ol className="or-steps">
        {steps.map(([done, text, tab, label]) => (
          <li key={text} className={done ? 'is-done' : ''}>
            <span aria-hidden="true">{done ? '✓' : ''}</span>
            <p>{text}</p>
            {!done && <button type="button" className="adm-btn adm-btn--ghost" onClick={() => go(tab)}>{label}</button>}
          </li>
        ))}
      </ol>
      {!setup.ai && (
        <p className="adm-muted" style={{ marginTop: 12 }}>
          The AI that personalises the first emails is off (no Gemini key is set up), so the sales kit&apos;s templates are used as they are.
        </p>
      )}
    </div>
  );
}

function SendingLine({ s, ai, inSequence, go }) {
  let text;
  if (!s.ready) text = 'Sending is not set up yet: connect the mailbox in Settings.';
  else if (!s.on) text = `Sending is switched off. ${s.queued ? `${s.queued} approved email${s.queued === 1 ? ' is' : 's are'} waiting.` : ''}`;
  else if (!s.windowOpen) text = `Sending is on, outside the sending hours: ${s.queued} email${s.queued === 1 ? '' : 's'} will go when they start.`;
  else if (s.sentToday >= s.cap) text = `Today's limit is reached (${s.sentToday} of ${s.cap}). The rest go tomorrow.`;
  else text = `Sending now: ${s.sentToday} of today's ${s.cap} sent, ${s.queued} waiting${s.nextSendAt ? `, next about ${when(s.nextSendAt)}` : ''}.`;
  return (
    <div className={`adm-panel or-sendline${s.on && s.ready ? ' is-on' : ''}`}>
      <div>
        <b>{s.on && s.ready ? '● Sending is on' : '○ Sending is off'}</b>
        <p>{text}</p>
        {s.lastError && <p className="adm-error">Last problem: {s.lastError}</p>}
        {ai.pending > 0 && <p className="adm-muted">The AI is writing {ai.pending} first email{ai.pending === 1 ? '' : 's'} ({ai.usedToday} of {ai.perDay} today).</p>}
        {s.inbox?.error && <p className="adm-error">Reading replies failed: {s.inbox.error}</p>}
        {s.inbox?.checkedAt && !s.inbox.error && <p className="adm-muted">Replies last checked {when(s.inbox.checkedAt)}. {inSequence} business{inSequence === 1 ? ' is' : 'es are'} in the email sequence.</p>}
      </div>
      <div className="adm-row">
        {s.drafts > 0 && <button type="button" className="adm-btn" onClick={() => go('emails')}>Approve {s.drafts} email{s.drafts === 1 ? '' : 's'}</button>}
        <button type="button" className="adm-btn adm-btn--ghost" onClick={() => go('settings')}>Sending settings</button>
      </div>
    </div>
  );
}

export default function Overview({ go, say }) {
  const [o, setO] = useState(null);

  useEffect(() => {
    let live = true;
    const load = () => api.outreach.overview().then(d => live && setO(d)).catch(err => say(err.message, true));
    load();
    const t = setInterval(load, 30000);
    return () => { live = false; clearInterval(t); };
  }, [say]);

  if (!o) return <p className="adm-muted">Loading…</p>;
  const c = o.counts;
  const max = Math.max(1, ...o.perDay.map(d => d.sent));
  const funnel = ['new', 'contacted', 'replied', 'interested', 'quoted', 'won'];
  const fmax = Math.max(1, ...funnel.map(k => c[k]));

  return (
    <>
      <Setup setup={o.setup} sending={o.sending} go={go} />
      <SendingLine s={o.sending} ai={o.ai} inSequence={o.inSequence} go={go} />

      <div className="adm-cards">
        <div className="adm-card"><b>{c.all}</b><span>Businesses</span></div>
        <div className="adm-card"><b>{o.contactedLeads}</b><span>Emailed</span></div>
        <div className="adm-card"><b>{o.replied}</b><span>Replied · {pct(o.replyRate)}</span></div>
        <div className="adm-card"><b>{c.interested + c.quoted}</b><span>Interested / quoted</span></div>
        <div className="adm-card"><b>{c.won}</b><span>Customers{o.won.value ? ` · ${price(o.won.value)}` : ''}</span></div>
        <div className="adm-card"><b>{o.sent}</b><span>Emails sent</span></div>
      </div>

      <div className="or-two">
        <div className="adm-panel">
          <h2>Where the businesses stand</h2>
          <ul className="or-funnel">
            {funnel.map(k => (
              <li key={k}>
                <span>{STATUS[k][0]}</span>
                <i style={{ width: `${(c[k] / fmax) * 100}%` }} />
                <b>{c[k]}</b>
              </li>
            ))}
          </ul>
          <p className="adm-muted" style={{ marginTop: 12 }}>
            Also: {c.lost} not interested, {c.unsubscribed} unsubscribed, {c.bounced} bad addresses.
          </p>
        </div>

        <div className="adm-panel">
          <h2>Emails sent, last 14 days</h2>
          <div className="or-bars" role="img" aria-label="Emails sent per day over the last 14 days">
            {o.perDay.map(d => (
              <div key={d.day} title={`${day(d.day)}: ${d.sent} sent, ${d.replies} repl${d.replies === 1 ? 'y' : 'ies'}`}>
                <i style={{ height: `${(d.sent / max) * 100}%` }} />
                <span>{new Date(`${d.day}T12:00:00`).getDate()}</span>
              </div>
            ))}
          </div>
          <p className="adm-muted" style={{ marginTop: 10 }}>
            {o.perDay.reduce((a, d) => a + d.sent, 0)} sent and {o.perDay.reduce((a, d) => a + d.replies, 0)} replies in the last 14 days.
            Hover a day for its numbers.
          </p>
        </div>
      </div>

      <div className="or-two">
        <div className="adm-panel">
          <h2>Latest replies and problems</h2>
          {!o.recent.length ? <p className="adm-empty">Nothing yet. Replies, bounces and unsubscribes appear here.</p> : (
            <ul className="or-feed">
              {o.recent.map(e => (
                <li key={e.id}>
                  <span aria-hidden="true">{EVENT_ICON[e.kind] || '•'}</span>
                  <div>
                    <Link href={`/admin/outreach/${e.lead_id}`}><b>{e.company}</b></Link>
                    <p>{e.summary}</p>
                  </div>
                  <time className="adm-muted">{when(e.at)}</time>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="adm-panel">
          <h2>Follow-ups due</h2>
          {!o.followups.length ? <p className="adm-empty">No reminders due. Set a follow-up date on a business (after a call, say) and it appears here on the day.</p> : (
            <ul className="or-feed">
              {o.followups.map(l => (
                <li key={l.id}>
                  <span aria-hidden="true">☎</span>
                  <div>
                    <Link href={`/admin/outreach/${l.id}`}><b>{l.company}</b></Link>
                    <p>{[l.contact, l.phone].filter(Boolean).join(' · ') || 'No contact details'}</p>
                  </div>
                  <div style={{ textAlign: 'right' }}><Pill status={l.status} /><p className="adm-muted">{day(l.follow_up_on)}</p></div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {o.byIndustry.length > 0 && (
        <div className="adm-panel">
          <h2>By trade</h2>
          <div className="adm-scroll">
            <table className="adm-table">
              <thead><tr><th>Trade</th><th>Businesses</th><th>Replied</th><th>Reply rate</th><th>Customers</th></tr></thead>
              <tbody>
                {o.byIndustry.map(r => (
                  <tr key={r.industry}>
                    <td>{r.label}</td><td>{r.n}</td><td>{r.replied}</td><td>{pct(r.n ? r.replied / r.n : null)}</td><td>{r.won}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="adm-muted" style={{ marginTop: 10 }}>The trades that reply most are the ones to find more of.</p>
        </div>
      )}
    </>
  );
}
