'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../../../lib/admin';
import { when, stepLabel } from './shared';

const VIEWS = [
  ['draft', 'To approve'],
  ['queued', 'Waiting to send'],
  ['sent', 'Sent'],
  ['failed', 'Failed'],
  ['cancelled', 'Cancelled'],
];
const PER_PAGE = 20;

function AiBadge({ e }) {
  if (e.ai === 'pending') return <span className="adm-pill adm-pill--processing">AI is writing…</span>;
  if (e.ai === 'done') return <span className="adm-pill adm-pill--shipped" title={e.ai_note}>Written by AI</span>;
  if (e.ai === 'failed') return <span className="adm-pill adm-pill--pending" title={e.ai_note}>Template (AI failed)</span>;
  return <span className="adm-pill adm-pill--draft">{e.ai_note === 'Edited by you' ? 'Edited by you' : 'Sales kit template'}</span>;
}

/** one draft: read it, change it, approve it */
function Draft({ e, onChanged, say }) {
  const [subject, setSubject] = useState(e.subject);
  const [body, setBody] = useState(e.body);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setSubject(e.subject); setBody(e.body); }, [e.subject, e.body]);
  const dirty = subject !== e.subject || body !== e.body;

  async function act(fn, msg) {
    setBusy(true);
    try { await fn(); if (msg) say(msg); await onChanged(); }
    catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }
  const save = () => api.outreach.saveEmail(e.id, { subject, body });

  return (
    <article className="or-draft">
      <header>
        <div>
          <Link href={`/admin/outreach/${e.lead_id}`}><b>{e.company}</b></Link>
          <span className="adm-muted"> · {e.contact || 'no contact name'} · {e.email}</span>
        </div>
        <div className="adm-row" style={{ gap: 6 }}>
          <span className="adm-muted">{stepLabel(e.step)}</span>
          <AiBadge e={e} />
        </div>
      </header>
      {e.ai === 'failed' && e.ai_note && <p className="adm-muted" style={{ margin: '0 0 8px' }}>{e.ai_note}</p>}
      <label className="adm-label" htmlFor={`s-${e.id}`}>Subject</label>
      <input id={`s-${e.id}`} className="adm-input" value={subject} onChange={x => setSubject(x.target.value)} disabled={e.ai === 'pending'} />
      <label className="adm-label" htmlFor={`b-${e.id}`} style={{ marginTop: 10 }}>Email</label>
      <textarea id={`b-${e.id}`} className="adm-textarea or-body" value={body} onChange={x => setBody(x.target.value)}
        rows={Math.min(22, body.split('\n').length + 2)} disabled={e.ai === 'pending'} />
      <pre className="or-footer" title="Added to every email automatically">{e.footer}</pre>
      <div className="adm-row">
        <button type="button" className="adm-btn" disabled={busy || e.ai === 'pending'}
          onClick={() => act(async () => { if (dirty) await save(); await api.outreach.approve({ ids: [e.id] }); }, `Approved: ${e.company}`)}>
          {dirty ? 'Save and approve' : 'Approve'}
        </button>
        {dirty && <button type="button" className="adm-btn adm-btn--ghost" disabled={busy} onClick={() => act(save, 'Saved')}>Save</button>}
        {e.step === 1 && e.ai !== 'pending' && (
          <button type="button" className="adm-btn adm-btn--ghost" disabled={busy} onClick={() => act(() => api.outreach.redraft(e.id), 'The AI is rewriting it')}>Rewrite with AI</button>
        )}
        {e.step > 0 && (e.ai === 'done' || e.ai_note === 'Edited by you') && (
          <button type="button" className="adm-btn adm-btn--ghost" disabled={busy} onClick={() => act(() => api.outreach.template(e.id), 'Back to the sales kit text')}>Use the template</button>
        )}
        <button type="button" className="adm-btn adm-btn--danger" disabled={busy}
          onClick={() => window.confirm(`Don't email ${e.company}? Its email sequence stops.`) && act(() => api.outreach.cancelEmail(e.id), 'Cancelled')}>Don&apos;t send</button>
      </div>
    </article>
  );
}

function Row({ e, onChanged, say }) {
  const [open, setOpen] = useState(false);
  const act = async (fn, msg) => { try { await fn(); say(msg); await onChanged(); } catch (err) { say(err.message, true); } };
  return (
    <>
      <tr>
        <td><Link href={`/admin/outreach/${e.lead_id}`}><b>{e.company}</b></Link><div className="adm-muted">{e.email}</div></td>
        <td className="adm-muted">{stepLabel(e.step)}</td>
        <td><button type="button" className="or-link" onClick={() => setOpen(!open)}>{e.subject}</button>
          {e.error && <div className={e.status === 'failed' ? 'adm-error' : 'adm-muted'}>{e.error}</div>}</td>
        <td className="adm-muted">{when(e.sent_at || e.approved_at || e.created_at)}</td>
        <td>
          {e.status === 'queued' && <button type="button" className="adm-btn adm-btn--ghost" onClick={() => act(() => api.outreach.cancelEmail(e.id), 'Cancelled')}>Don&apos;t send</button>}
          {e.status === 'failed' && <button type="button" className="adm-btn adm-btn--ghost" onClick={() => act(() => api.outreach.retry(e.id), 'It will be tried again')}>Try again</button>}
        </td>
      </tr>
      {open && <tr><td colSpan={5}><pre className="or-pre">{e.body}</pre></td></tr>}
    </>
  );
}

export default function Emails({ go, say }) {
  const [view, setView] = useState('draft');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.outreach.emails({ status: view, page, limit: PER_PAGE }).then(setData).catch(err => say(err.message, true)), [view, page, say]);
  useEffect(() => { load(); }, [load]);
  // while the AI is writing, look again every few seconds
  useEffect(() => {
    if (!data?.ai?.pending || view !== 'draft') return;
    const t = setTimeout(load, 5000);
    return () => clearTimeout(t);
  }, [data, view, load]);

  async function approveAll() {
    const n = (data.counts.draft || 0) - (data.ai.pending || 0);
    if (!window.confirm(`Approve all ${n} drafts? They go out a few at a time, inside the sending hours and the daily limit.`)) return;
    setBusy(true);
    try {
      const r = await api.outreach.approve({ all: true });
      say(`${r.approved} approved${r.stillWriting ? `; ${r.stillWriting} still being written by the AI` : ''}${r.sending.on ? '' : '. Sending is switched off: turn it on in Settings.'}`);
      await load();
    } catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }

  async function cancelAll() {
    if (!window.confirm(`Cancel all ${data.counts[view]} ${view === 'draft' ? 'drafts' : 'waiting emails'}? Those businesses come out of the email sequence.`)) return;
    try { await api.outreach.cancelAll(view); say('Cancelled'); await load(); } catch (err) { say(err.message, true); }
  }

  const counts = data?.counts || {};
  return (
    <>
      <div className="adm-row adm-tabs" role="tablist" aria-label="Which emails">
        {VIEWS.filter(([k]) => !['failed', 'cancelled'].includes(k) || counts[k] || view === k).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={view === k}
            className={`adm-btn ${view === k ? '' : 'adm-btn--ghost'}`} onClick={() => { setView(k); setPage(1); }}>
            {l} ({counts[k] || 0})
          </button>
        ))}
      </div>

      {!data ? <p className="adm-muted">Loading…</p> : (
        <div className="adm-panel">
          {view === 'draft' && data.items.length > 0 && (
            <div className="or-bulk" style={{ marginBottom: 16 }}>
              <span>Read them through, change anything, then approve. Approved emails go a few at a time, inside the sending hours.</span>
              <button type="button" className="adm-btn" disabled={busy} onClick={approveAll}>Approve all {(counts.draft || 0) - (data.ai.pending || 0)}</button>
              <button type="button" className="adm-btn adm-btn--danger" onClick={cancelAll}>Cancel all</button>
            </div>
          )}
          {view === 'draft' && data.ai.pending > 0 && (
            <p className="adm-muted" style={{ marginBottom: 12 }}>
              The AI is writing {data.ai.pending} first email{data.ai.pending === 1 ? '' : 's'}, about one every 5 seconds
              ({data.ai.usedToday} of today&apos;s {data.ai.perDay}). Approve the finished ones any time.
            </p>
          )}
          {view === 'queued' && data.items.length > 0 && (
            <div className="or-bulk" style={{ marginBottom: 16 }}>
              <span>Approved, going out a few at a time. Follow-ups go first so they keep their days.</span>
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => go('settings')}>Sending settings</button>
              <button type="button" className="adm-btn adm-btn--danger" onClick={cancelAll}>Cancel all</button>
            </div>
          )}

          {!data.items.length ? (
            <p className="adm-empty">
              {view === 'draft' ? <>Nothing to approve. Pick businesses in <button type="button" className="or-link" onClick={() => go('leads')}>Businesses</button> and click <b>Start emails</b>.</>
                : view === 'queued' ? 'Nothing waiting to go.' : 'None.'}
            </p>
          ) : view === 'draft' ? (
            <div className="or-drafts">{data.items.map(e => <Draft key={e.id} e={e} onChanged={load} say={say} />)}</div>
          ) : (
            <div className="adm-scroll">
              <table className="adm-table">
                <thead><tr><th>Business</th><th>Email</th><th>Subject</th><th>{view === 'sent' ? 'Sent' : 'Since'}</th><th></th></tr></thead>
                <tbody>{data.items.map(e => <Row key={e.id} e={e} onChanged={load} say={say} />)}</tbody>
              </table>
            </div>
          )}

          {data.pages > 1 && (
            <div className="adm-row" style={{ marginTop: 14, justifyContent: 'center' }}>
              <button type="button" className="adm-btn adm-btn--ghost" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← Previous</button>
              <span className="adm-muted">Page {data.page} of {data.pages}</span>
              <button type="button" className="adm-btn adm-btn--ghost" disabled={page >= data.pages} onClick={() => setPage(p => p + 1)}>Next →</button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
