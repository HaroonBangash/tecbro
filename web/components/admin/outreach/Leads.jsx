'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../../../lib/admin';
import { STATUS, STATUS_KEYS, Pill, when, day, stepLabel } from './shared';
import ImportLeads from './ImportLeads';
import LeadForm from './LeadForm';

const PER_PAGE = 50;

/** what the email sequence is doing for a business, in a few words */
function sequenceText(l) {
  if (l.inSequence) {
    if (l.nextAt) return `${stepLabel(l.step + 1)} on ${when(l.nextAt).split(',')[0]}`;
    return l.step ? `${stepLabel(l.step + 1)} waiting` : 'First email waiting';
  }
  if (l.step) return `${l.step} email${l.step === 1 ? '' : 's'} sent`;
  return '';
}

export default function Leads({ go, say }) {
  const router = useRouter();
  const [q, setQ] = useState({ status: '', industry: '', tag: '', search: '', sort: 'recent', page: 1 });
  const [data, setData] = useState(null);
  const [picked, setPicked] = useState(new Set());
  const [panel, setPanel] = useState(null);   // 'import' | 'add'
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [more, setMore] = useState(false);

  const load = useCallback(() => {
    const params = Object.fromEntries(Object.entries({ ...q, limit: PER_PAGE }).filter(([, v]) => v !== '' && v != null));
    return api.outreach.leads(params).then(setData).catch(err => say(err.message, true));
  }, [q, say]);
  useEffect(() => { load(); }, [load]);

  // typing searches after a short pause
  useEffect(() => {
    const t = setTimeout(() => setQ(x => (x.search === search ? x : { ...x, search, page: 1 })), 350);
    return () => clearTimeout(t);
  }, [search]);

  const setFilter = (k, v) => { setQ(x => ({ ...x, [k]: v, page: 1 })); setPicked(new Set()); };
  const toggle = id => setPicked(p => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allOnPage = data?.items.length > 0 && data.items.every(l => picked.has(l.id));

  async function pickAllMatching() {
    const params = Object.fromEntries(Object.entries(q).filter(([k, v]) => v !== '' && !['page', 'sort'].includes(k)));
    setPicked(new Set(await api.outreach.leadIds(params)));
  }

  async function bulk(action, value) {
    const ids = [...picked];
    if (!ids.length) return;
    if (action === 'delete' && !window.confirm(`Delete ${ids.length} business${ids.length === 1 ? '' : 'es'} and their history? Unsubscribed and bounced addresses stay blocked.`)) return;
    if (action === 'start' && !window.confirm(`Start the email sequence for ${ids.length} business${ids.length === 1 ? '' : 'es'}? Each first email waits in Emails for your approval; nothing is sent before that.`)) return;
    setBusy(true);
    try {
      const r = await api.outreach.bulk(ids, action, value);
      if (action === 'start') {
        const why = r.skipped.length ? ` ${r.skipped.length} skipped (${[...new Set(r.skipped.map(s => s.why))].slice(0, 3).join('; ')}).` : '';
        say(`${r.started} first email${r.started === 1 ? '' : 's'} made: approve them in Emails.${why}`, !r.started);
      } else say(`Done: ${r.done}`);
      setPicked(new Set());
      await load();
    } catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }

  if (!data) return <p className="adm-muted">Loading…</p>;
  const c = data.counts;
  const tabs = [['', `All (${c.all})`], ...STATUS_KEYS.map(k => [k, `${STATUS[k][0]} (${c[k]})`]), ['sequence', `In sequence (${c.sequence})`], ['followup', `Follow-up due (${c.followup})`]];

  return (
    <>
      {panel === 'import' && <ImportLeads say={say} onDone={load} onClose={() => setPanel(null)} />}
      {panel === 'add' && (
        <div className="adm-panel">
          <h2>Add a business</h2>
          <LeadForm industries={data.industries} saveLabel="Add business" onCancel={() => setPanel(null)}
            onSave={async f => { const d = await api.outreach.createLead(f); say(`${d.lead.company} added`); setPanel(null); load(); }} />
        </div>
      )}

      <div className="adm-panel">
        <div className="adm-row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
          <div className="adm-row">
            <input className="adm-input adm-search" type="search" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search name, email, city, phone" aria-label="Search businesses" />
            <select className="adm-select or-narrow" value={q.status} onChange={e => setFilter('status', e.target.value)} aria-label="Status">
              {tabs.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <button type="button" className="or-link" onClick={() => setMore(!more)}>{more ? 'Fewer filters' : 'More filters'}</button>
          </div>
          <div className="adm-row">
            <button type="button" className="adm-btn" onClick={() => setPanel(panel === 'import' ? null : 'import')}>Import</button>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setPanel(panel === 'add' ? null : 'add')}>Add one</button>
          </div>
        </div>

        {more && (
          <div className="adm-row" style={{ marginBottom: 14 }}>
            <select className="adm-select or-narrow" value={q.industry} onChange={e => setFilter('industry', e.target.value)} aria-label="Trade">
                <option value="">Every trade</option>
                {data.industries.map(i => <option key={i.key} value={i.key}>{i.label}</option>)}
              </select>
              {data.tags.length > 0 && (
                <select className="adm-select or-narrow" value={q.tag} onChange={e => setFilter('tag', e.target.value)} aria-label="Tag">
                  <option value="">Every tag</option>
                  {data.tags.map(t => <option key={t.tag} value={t.tag}>{t.tag} ({t.n})</option>)}
                </select>
              )}
              <select className="adm-select or-narrow" value={q.sort} onChange={e => setFilter('sort', e.target.value)} aria-label="Order">
                <option value="recent">Recently changed</option>
                <option value="added">Recently added</option>
                <option value="company">Name A–Z</option>
                <option value="next">Follow-up date</option>
              </select>
            <a className="or-link" href="/api/admin/outreach/leads/export.csv">Download the list (CSV)</a>
          </div>
        )}

        {picked.size > 0 && (
          <div className="or-bulk">
            <b>{picked.size} selected</b>
            {data.total > picked.size && allOnPage && (
              <button type="button" className="or-link" onClick={pickAllMatching}>Select all {data.total} that match</button>
            )}
            <button type="button" className="adm-btn" disabled={busy} onClick={() => bulk('start')}>Start emails</button>
            <button type="button" className="adm-btn adm-btn--ghost" disabled={busy} onClick={() => bulk('stop')}>Stop emails</button>
            <select className="adm-select or-narrow" value="" disabled={busy} aria-label="Set status"
              onChange={e => e.target.value && bulk('status', e.target.value)}>
              <option value="">Set status…</option>
              {STATUS_KEYS.map(k => <option key={k} value={k}>{STATUS[k][0]}</option>)}
            </select>
            <select className="adm-select or-narrow" value="" disabled={busy} aria-label="Set trade"
              onChange={e => e.target.value && bulk('industry', e.target.value)}>
              <option value="">Set trade…</option>
              {data.industries.map(i => <option key={i.key} value={i.key}>{i.label}</option>)}
            </select>
            <button type="button" className="adm-btn adm-btn--ghost" disabled={busy}
              onClick={() => { const t = window.prompt('Tag to add (comma separate several)'); if (t) bulk('tag', t); }}>Add tag</button>
            <button type="button" className="adm-btn adm-btn--ghost" disabled={busy}
              onClick={() => { const t = window.prompt('Tag to remove'); if (t) bulk('untag', t); }}>Remove tag</button>
            <button type="button" className="adm-btn adm-btn--danger" disabled={busy} onClick={() => bulk('delete')}>Delete</button>
            <button type="button" className="or-link" onClick={() => setPicked(new Set())}>Clear</button>
          </div>
        )}

        {!data.items.length ? (
          <p className="adm-empty">
            {c.all ? 'No business matches.' : <>No businesses yet. Click <b>Import</b> to bring in a spreadsheet, or <b>Add one</b>.</>}
          </p>
        ) : (
          <div className="adm-scroll">
            <table className="adm-table or-leads">
              <thead>
                <tr>
                  <th><input type="checkbox" aria-label="Select all on this page" checked={allOnPage}
                    onChange={() => setPicked(p => { const n = new Set(p); data.items.forEach(l => (allOnPage ? n.delete(l.id) : n.add(l.id))); return n; })} /></th>
                  <th>Business</th><th>Trade</th><th>Where</th><th>Status</th><th>Emails</th><th>Last contact</th><th>Follow up</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map(l => (
                  <tr key={l.id} className="or-click" onClick={e => { if (!e.target.closest('input,a,button')) router.push(`/admin/outreach/${l.id}`); }}>
                    <td><input type="checkbox" checked={picked.has(l.id)} onChange={() => toggle(l.id)} aria-label={`Select ${l.company}`} /></td>
                    <td>
                      <a href={`/admin/outreach/${l.id}`} onClick={e => { e.preventDefault(); router.push(`/admin/outreach/${l.id}`); }}><b>{l.company}</b></a>
                      <div className="adm-muted">
                        {[l.contact, l.email || 'no email'].filter(Boolean).join(' · ')}
                        {l.mailOk === 'none' && <span className="adm-error"> · address cannot receive mail</span>}
                      </div>
                    </td>
                    <td className="adm-muted">{data.industries.find(i => i.key === l.industry)?.label || l.industry}</td>
                    <td className="adm-muted">{[l.city, l.state].filter(Boolean).join(', ')}</td>
                    <td><Pill status={l.status} /></td>
                    <td className="adm-muted">{sequenceText(l)}</td>
                    <td className="adm-muted">{when(l.lastContactAt)}</td>
                    <td className="adm-muted">{day(l.followUpOn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data.pages > 1 && (
          <div className="adm-row" style={{ marginTop: 14, justifyContent: 'center' }}>
            <button type="button" className="adm-btn adm-btn--ghost" disabled={q.page <= 1} onClick={() => setQ(x => ({ ...x, page: x.page - 1 }))}>← Previous</button>
            <span className="adm-muted">Page {data.page} of {data.pages} · {data.total} businesses</span>
            <button type="button" className="adm-btn adm-btn--ghost" disabled={q.page >= data.pages} onClick={() => setQ(x => ({ ...x, page: x.page + 1 }))}>Next →</button>
          </div>
        )}
      </div>

      <p className="adm-muted">
        Tick businesses and click <b>Start emails</b>: each gets a first email written for its trade, which waits in
        {' '}<button type="button" className="or-link" onClick={() => go('emails')}>Emails</button> for your approval. After that
        the follow-ups go by themselves until the business replies.
      </p>
    </>
  );
}
