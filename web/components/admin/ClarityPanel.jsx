'use client';

/**
 * Microsoft Clarity on the admin's Analytics page: what visitors do on the
 * pages -- frustration signals, scroll depth, time on page, the pages with
 * the most trouble -- with the way into Clarity's recordings and heatmaps,
 * and the panel that connects it (server/src/clarity.js).
 *
 * Clarity's API gives only the last three days and ten requests a day, so
 * this part does not follow the page's date range; it says so, and when its
 * figures were fetched.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/admin';
import { Stat, BarList, fmt } from './Charts';

const duration = s => {
  if (s == null) return '–';
  const m = Math.floor(s / 60), r = Math.round(s % 60);
  return m ? `${m}m ${String(r).padStart(2, '0')}s` : `${r}s`;
};
const ago = iso => {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60e3);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} hour${h > 1 ? 's' : ''} ago` : new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
};
const link = (id, view) => `https://clarity.microsoft.com/projects/view/${encodeURIComponent(id)}/${view}`;

/** The page's Clarity state, shared by the figures and the connection panel. */
export function useClarity() {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback((refresh = false) => {
    setBusy(true);
    return api.clarity(refresh).then(setState).catch(err => setState({ failed: err.message })).finally(() => setBusy(false));
  }, []);
  useEffect(() => { load(); }, [load]);
  return { state, busy, load };
}

export function ClarityInsights({ clarity }) {
  const { state, busy, load } = clarity;
  if (!state) return null;
  if (state.failed) return <div className="notice notice--error" role="alert">{state.failed}</div>;
  const d = state.insights;
  const id = state.settings.projectId;

  return (
    <section className="an-section" aria-labelledby="clarity-heading">
      <div className="an-section__head">
        <div>
          <h2 id="clarity-heading">Visitor behaviour <span>Microsoft Clarity</span></h2>
          <p className="adm-muted">
            {d?.fetchedAt
              ? <>The last {d.days} days — Clarity shares no more than that, whatever the dates above · fetched {ago(d.fetchedAt)}</>
              : id ? 'Tracking. Figures appear here once the API token is added below.' : 'Not connected yet — see the Microsoft Clarity panel at the bottom.'}
          </p>
        </div>
        {id && (
          <div className="adm-row">
            <a className="adm-btn" href={link(id, 'impressions')} target="_blank" rel="noreferrer">Watch recordings ↗</a>
            <a className="adm-btn adm-btn--ghost" href={link(id, 'heatmaps')} target="_blank" rel="noreferrer">Heatmaps ↗</a>
            <a className="adm-btn adm-btn--ghost" href={link(id, 'dashboard')} target="_blank" rel="noreferrer">Clarity dashboard ↗</a>
          </div>
        )}
      </div>

      {d?.error && <div className="notice notice--error" role="alert" style={{ marginBottom: 16 }}>{d.error}</div>}
      {d?.notice && <p className="adm-muted" style={{ marginBottom: 12 }}>{d.notice}</p>}

      {d?.totals && (
        <>
          <div className="an-stats an-stats--five">
            <Stat label="Sessions recorded" value={fmt.count(d.totals.sessions)} note={`${fmt.count(d.totals.users)} visitors`} />
            <Stat label="Pages per session" value={d.totals.pagesPerSession != null ? d.totals.pagesPerSession.toFixed(1) : '–'} />
            <Stat label="Average scroll depth" value={d.totals.scrollDepth != null ? `${Math.round(d.totals.scrollDepth)}%` : '–'} note="of each page" />
            <Stat label="Active time per session" value={duration(d.totals.activeTime)} note={d.totals.totalTime != null ? `${duration(d.totals.totalTime)} on the page in all` : null} />
            <Stat label="Bot sessions left out" value={fmt.count(d.totals.bots)} />
          </div>

          <div className="an-panels">
            <section className="adm-panel">
              <h2>Frustration signals</h2>
              <p className="adm-muted an-lede">Share of sessions where each happened. Each links to those recordings in Clarity.</p>
              <ol className="an-bars">
                {d.totals.signals.map(s => (
                  <li key={s.id} title={s.help}>
                    <span className="an-bars__label">
                      <a href={`${link(id, 'impressions')}`} target="_blank" rel="noreferrer">{s.label}</a>
                      <small className="an-help">{s.help}</small>
                    </span>
                    <span className="an-bars__value">{fmt.percent(s.share)}<small>{fmt.count(s.count)} times</small></span>
                    <span className="an-bars__track" aria-hidden="true"><span style={{ width: s.share > 0 ? `${Math.max(1.5, Math.min(100, s.share * 100 * 2))}%` : 0 }} /></span>
                  </li>
                ))}
              </ol>
              <p className="adm-muted an-footnote">The bars are drawn at twice their share, so small problems still show.</p>
            </section>

            <section className="adm-panel">
              <h2>Sessions by device</h2>
              <BarList rows={d.devices} format={fmt.count} />
              <h2 className="an-subhead">Most visited pages</h2>
              <BarList rows={d.popular} format={fmt.count} total={d.totals.sessions} />
            </section>
          </div>

          <section className="adm-panel">
            <h2>Pages with the most trouble</h2>
            {d.pages.length ? (
              <div className="adm-scroll">
                <table className="adm-table an-pages">
                  <thead>
                    <tr>
                      <th>Page</th><th className="num">Sessions</th><th className="num">Rage clicks</th><th className="num">Dead clicks</th>
                      <th className="num">Quick backs</th><th className="num">Excessive scrolling</th><th className="num">Errors</th><th className="num">Scroll depth</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.pages.map(p => (
                      <tr key={p.url}>
                        <td><a href={`${link(id, 'heatmaps')}`} target="_blank" rel="noreferrer" title="Open the heatmaps in Clarity">{p.url}</a></td>
                        <td className="num">{fmt.count(p.sessions)}</td>
                        {[p.rage, p.dead, p.quickback, p.excessive, p.errors].map((v, i) => <td key={i} className={`num${v ? ' an-hot' : ''}`}>{fmt.count(v)}</td>)}
                        <td className="num">{p.scrollDepth != null ? `${Math.round(p.scrollDepth)}%` : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="an-empty">No visits recorded in the last three days.</p>}
          </section>

          <p className="adm-muted an-refresh">
            {state.insights.requestsLeftToday} of Clarity’s 10 requests left today. The figures refresh by themselves every 6 hours.{' '}
            <button type="button" className="an-link" disabled={busy || state.insights.requestsLeftToday < 2} onClick={() => load(true)}>
              {busy ? 'Refreshing…' : 'Refresh now'}
            </button>
          </p>
        </>
      )}
    </section>
  );
}

export function ClarityConnection({ clarity }) {
  const { state, load } = clarity;
  const s = state?.settings;
  const [open, setOpen] = useState(null);
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  if (!s) return null;
  const isOpen = open ?? !s.reporting;

  async function save(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSaving(true); setMsg(null);
    try {
      const { check } = await api.saveClaritySettings({ projectId: f.get('projectId'), token: f.get('token') || undefined });
      e.currentTarget?.reset?.();
      setMsg(check && !check.ok ? { error: check.error } : { ok: check?.ok ? 'Saved. Clarity is connected.' : 'Saved.' });
      await load();
    } catch (err) { setMsg({ error: err.message }); }
    finally { setSaving(false); }
  }
  async function removeToken() {
    await api.saveClaritySettings({ removeToken: true });
    setMsg({ ok: 'The API token was removed.' }); load();
  }

  return (
    <section className="adm-panel an-connect">
      <button type="button" className="an-connect__toggle" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
        <span>
          <b>Microsoft Clarity</b>
          <span className="adm-muted">
            {s.projectId ? `Recording with project ${s.projectId}` : 'Not recording yet'} · {s.reporting ? `figures via the token ${s.tokenHint}` : 'figures not connected'}
          </span>
        </span>
        <span aria-hidden="true">{isOpen ? '−' : '+'}</span>
      </button>

      {isOpen && (
        <div className="an-connect__body">
          <ol className="an-steps">
            <li>Go to <a href="https://clarity.microsoft.com" target="_blank" rel="noreferrer">clarity.microsoft.com</a> and sign in with a Microsoft, Google or Facebook account. Choose <b>New project</b>, name it “Tecbro store”, enter the site's address and choose <b>Retail</b> as the category.</li>
            <li>Skip the install options. Open <b>Settings › Overview</b> and copy the <b>Project ID</b> (a short code of letters and numbers) into the first box below. Recordings start with the next visit.</li>
            <li>For the figures on this page: in Clarity open <b>Settings › Data Export</b>, choose <b>Generate new API token</b>, name it “tecbro-admin”, and paste the token into the second box. It is shown only once in Clarity, and it stays on the server here.</li>
            <li>Optional, in Clarity: <b>Settings › Setup › Google Analytics integration</b> links the two, so each Clarity recording can be found from Google Analytics too.</li>
            <li>Personal details at checkout, on the order confirmation, in the account and in the shop assistant are already hidden from recordings.</li>
          </ol>

          <form onSubmit={save} className="an-connect__form">
            <label className="adm-field">
              <span className="adm-label">Project ID</span>
              <input name="projectId" className="adm-input" defaultValue={s.projectId} placeholder="k2m9x7ab3c" autoComplete="off" spellCheck="false" />
            </label>
            <label className="adm-field">
              <span className="adm-label">API token</span>
              {s.tokenHint && <p className="an-keyline">Connected: <code>{s.tokenHint}</code> <button type="button" className="an-link" onClick={removeToken}>Remove</button></p>}
              <input name="token" type="password" className="adm-input" placeholder={s.tokenHint ? 'Paste a new token to replace it' : 'Paste the token from Data Export'} autoComplete="off" spellCheck="false" />
            </label>
            <div className="adm-row">
              <button type="submit" className="adm-btn" disabled={saving}>{saving ? 'Saving and checking…' : 'Save'}</button>
              {msg?.ok && <span className="an-ok" role="status">{msg.ok}</span>}
            </div>
            {msg?.error && <div className="notice notice--error" role="alert" style={{ marginTop: 14 }}>{msg.error}</div>}
          </form>
        </div>
      )}
    </section>
  );
}
