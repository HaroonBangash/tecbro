'use client';

/**
 * admin › Settings (Dec 2026): what changes most often, in plain words, on
 * one page -- contact details, social links, the announcement bar, delivery
 * prices, the sale popup, the chat, the copyright line -- plus "find and
 * change words anywhere on the website" and the admin password.
 *
 * The fields come from the server (server/src/settings.js), which also does
 * the work of changing a value everywhere it is repeated; this page only
 * shows them and says, after each save, where else it changed and which
 * pages still mention an old price.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '../../../lib/admin';
import { useFlash } from '../../../components/admin/Flash';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function Messages({ value, onChange }) {
  const set = (i, patch) => onChange(value.map((m, n) => (n === i ? { ...m, ...patch } : m)));
  const move = (i, d) => {
    const next = [...value];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <div className="st-msgs">
      {value.map((m, i) => (
        <div className="st-msg" key={i}>
          <span className="st-msg__n" aria-hidden="true">{i + 1}</span>
          <div className="st-msg__fields">
            <label className="adm-field">
              <span className="adm-label">Message</span>
              <input className="adm-input" value={m.text} maxLength={160} onChange={e => set(i, { text: e.target.value })}
                     placeholder="e.g. Free shipping on orders over $50" />
            </label>
            <div className="st-two">
              <label className="adm-field">
                <span className="adm-label">Link words <span className="adm-muted">(optional)</span></span>
                <input className="adm-input" value={m.linkText} maxLength={40} onChange={e => set(i, { linkText: e.target.value })} placeholder="e.g. shop now" />
              </label>
              <label className="adm-field">
                <span className="adm-label">Link goes to</span>
                <input className="adm-input" value={m.href} onChange={e => set(i, { href: e.target.value })} placeholder="e.g. /shop" />
              </label>
            </div>
          </div>
          <div className="st-msg__tools">
            <button type="button" className="adm-btn adm-btn--ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move message ${i + 1} up`}>▲</button>
            <button type="button" className="adm-btn adm-btn--ghost" disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label={`Move message ${i + 1} down`}>▼</button>
            <button type="button" className="adm-btn adm-btn--danger" onClick={() => onChange(value.filter((_, n) => n !== i))}>Remove</button>
          </div>
        </div>
      ))}
      {value.length < 8 && (
        <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onChange([...value, { text: '', linkText: '', href: '' }])}>+ Add a message</button>
      )}
      <p className="adm-muted st-note">Link goes to: a page of this website starts with / (for example /shop, /contact, /shop?sale=1); another website starts with https://</p>
    </div>
  );
}

function Field({ f, value, onChange }) {
  if (f.kind === 'toggle') {
    return (
      <label className="st-toggle">
        <input type="checkbox" checked={!!value} onChange={e => onChange(e.target.checked)} />
        <span><b>{f.label}</b>{f.help && <span className="adm-muted"> {f.help}</span>}</span>
      </label>
    );
  }
  if (f.kind === 'messages') return <Messages value={value || []} onChange={onChange} />;
  const id = `st-${f.id}`;
  return (
    <div className="adm-field">
      <label className="adm-label" htmlFor={id}>{f.label}</label>
      {f.kind === 'longtext' ? (
        <textarea id={id} className="adm-textarea" rows={3} value={value} onChange={e => onChange(e.target.value)} />
      ) : f.kind === 'money' ? (
        <span className="st-money">
          <span aria-hidden="true">$</span>
          <input id={id} className="adm-input" type="number" min={0} step="0.01" inputMode="decimal" value={value}
                 onChange={e => onChange(e.target.value === '' ? '' : Number(e.target.value))} />
        </span>
      ) : (
        <input id={id} className="adm-input" value={value} onChange={e => onChange(e.target.value)}
               type={f.kind === 'email' ? 'email' : f.kind === 'url' ? 'url' : f.kind === 'phone' ? 'tel' : 'text'}
               placeholder={f.kind === 'url' ? 'https://' : undefined} />
      )}
      {f.help && <p className="adm-muted st-help">{f.help}</p>}
    </div>
  );
}

/** the Spanish said it in its own words, so the new English shows there until someone translates it */
function SpanishWaiting({ places = [] }) {
  const p = places.find(x => x.key === 'spanish-waiting');
  if (!p) return null;
  return <p className="st-spanish">{p.name.replace(/^Spanish website: /, 'On the Spanish website, ')}: <Link href="/admin/translations">translate them in Spanish</Link>.</p>;
}

/** after a save: where else it changed, and old prices still written somewhere */
function SaveResult({ result, onReplace, busy }) {
  if (!result) return null;
  const others = result.places.filter(p => !['site', 'announcements', 'shipping', 'chat', 'theme', 'home.salePopup', 'shop.sale', 'footer.legal', 'spanish-waiting'].includes(p.key));
  return (
    <div className="st-result" role="status">
      <p><b>✓ Saved.</b> The website shows it within a minute.
        {others.length > 0 && <> Also changed in: {others.map(p => p.name).join(' · ')}.</>}</p>
      <SpanishWaiting places={result.places} />
      {result.suggest?.map(s => (
        <div className="st-suggest" key={s.find}>
          {s.done ? (
            <p><b>✓ Changed {s.find} to {s.replace}</b> on those pages too.</p>
          ) : s.skipped ? null : (
            <>
              <p><b>These pages still say {s.find}.</b> Should they say {s.replace} now?</p>
              <ul>
                {s.places.map(p => (
                  <li key={p.key}><Link href={p.link}>{p.name}</Link> <span className="adm-muted">“{p.snippet}”</span></li>
                ))}
              </ul>
              <div className="adm-row">
                <button type="button" className="adm-btn" disabled={busy} onClick={() => onReplace(s)}>Change them to {s.replace} too</button>
                <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onReplace(s, true)}>Leave them</button>
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function FindAndChange({ say }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  async function find(e) {
    e?.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true); setDone(null);
    try { setFound({ ...(await api.findText(q.trim())), q: q.trim() }); } catch (err) { say(err.message, true); }
    setBusy(false);
  }
  async function change() {
    if (!window.confirm(`Change "${found.q}" to "${to.trim()}" in ${found.places.length} ${found.places.length === 1 ? 'place' : 'places'}${found.spanish ? ' and the Spanish website' : ''}?`)) return;
    setBusy(true);
    try {
      const r = await api.replaceText(found.q, to.trim());
      setDone(r.places);
      setFound(null); setQ(''); setTo('');
      say('Changed. The website shows it within a minute.');
    } catch (err) { say(err.message, true); }
    setBusy(false);
  }

  return (
    <div className="adm-panel st-group" id="find">
      <h2>Find and change words anywhere on the website</h2>
      <p className="st-blurb">For a word, a number or a sentence that appears on several pages: a price, a number of days, a product line&apos;s name, a spelling mistake. Find shows every page that has it; then type the new words and click Change everywhere. (Product names and descriptions are changed in Products.)</p>
      <form className="adm-row st-find" onSubmit={find}>
        <input className="adm-input" value={q} onChange={e => setQ(e.target.value)} placeholder="Type the words to find, e.g. 30-day returns" aria-label="Words to find" />
        <button type="submit" className="adm-btn" disabled={busy || q.trim().length < 2}>{busy && !found ? 'Looking…' : 'Find'}</button>
      </form>
      {found && (
        found.places.length === 0 && !found.spanish ? (
          <p className="adm-muted st-note">“{found.q}” is not on any page. Check the spelling, or try fewer words.</p>
        ) : (
          <div className="st-found">
            <p><b>“{found.q}” is on {found.places.length} {found.places.length === 1 ? 'page part' : 'page parts'}</b>
              {found.spanish ? <span className="adm-muted"> (and {found.spanish} Spanish {found.spanish === 1 ? 'translation' : 'translations'})</span> : null}:</p>
            <ul>
              {found.places.map(p => (
                <li key={p.key}><Link href={p.link}>{p.name}</Link>{p.count > 1 ? <span className="adm-muted"> ×{p.count}</span> : null} <span className="adm-muted">“{p.snippet}”</span></li>
              ))}
            </ul>
            <div className="adm-row st-find">
              <input className="adm-input" value={to} onChange={e => setTo(e.target.value)} placeholder="The new words" aria-label="New words" />
              <button type="button" className="adm-btn" disabled={busy || !to.trim() || to.trim() === found.q} onClick={change}>Change everywhere</button>
            </div>
          </div>
        )
      )}
      {done && (
        <div className="st-result" role="status">
          <p><b>✓ Changed in:</b> {done.filter(p => p.key !== 'spanish-waiting').map(p => p.name).join(' · ') || 'nowhere'}.</p>
          <SpanishWaiting places={done} />
        </div>
      )}
    </div>
  );
}

function Password({ say }) {
  const [v, setV] = useState({ current: '', next: '', again: '' });
  const [busy, setBusy] = useState(false);
  const short = v.next && v.next.length < 8;
  const mismatch = v.again && v.next !== v.again;
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.changePassword(v.current, v.next);
      setV({ current: '', next: '', again: '' });
      say('Password changed. Use the new one next time you sign in.');
    } catch (err) { say(err.message, true); }
    setBusy(false);
  }
  return (
    <form className="adm-panel st-group" id="password" onSubmit={save}>
      <h2>Your admin password</h2>
      <p className="st-blurb">The password for signing in to this admin. Use at least 8 characters, ideally a short sentence only you would know. Other computers signed in to the admin are signed out when it changes.</p>
      <div className="st-three">
        <label className="adm-field"><span className="adm-label">Current password</span>
          <input className="adm-input" type="password" autoComplete="current-password" value={v.current} onChange={e => setV({ ...v, current: e.target.value })} /></label>
        <label className="adm-field"><span className="adm-label">New password</span>
          <input className="adm-input" type="password" autoComplete="new-password" value={v.next} onChange={e => setV({ ...v, next: e.target.value })} /></label>
        <label className="adm-field"><span className="adm-label">New password again</span>
          <input className="adm-input" type="password" autoComplete="new-password" value={v.again} onChange={e => setV({ ...v, again: e.target.value })} /></label>
      </div>
      {(short || mismatch) && <p className="adm-error">{short ? 'The new password needs at least 8 characters.' : 'The two new passwords are not the same.'}</p>}
      <div className="st-actions">
        <button type="submit" className="adm-btn" disabled={busy || !v.current || !v.next || short || v.next !== v.again}>{busy ? 'Changing…' : 'Change password'}</button>
      </div>
    </form>
  );
}

export default function AdminSettings() {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState('');
  const [results, setResults] = useState({});
  const [flashNode, say] = useFlash();
  const saved = useRef(null);   // the values as saved, for the listener below
  useEffect(() => { saved.current = data?.values || null; }, [data]);

  useEffect(() => {
    api.settings().then(d => { setData(d); setDraft(d.values); }).catch(err => setError(err.message));
    /* the Need help? chat applied a change: show the new values (keeping anything typed and not saved) */
    const fresh = () => api.settings().then(d => {
      const old = saved.current;
      setDraft(dr => Object.fromEntries(Object.entries(d.values).map(([k, v]) => [k, old && !same(dr[k], old[k]) ? dr[k] : v])));
      setData(d);
    }).catch(() => {});
    window.addEventListener('tecbro:settings-changed', fresh);
    return () => window.removeEventListener('tecbro:settings-changed', fresh);
  }, []);

  /* #contact etc. from the helper's links: scroll there once the page is drawn */
  useEffect(() => {
    if (!data || !window.location.hash) return;
    setTimeout(() => document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  }, [data]);

  const byGroup = useMemo(() => {
    const m = {};
    (data?.fields || []).forEach(f => { (m[f.group] ||= []).push(f); });
    return m;
  }, [data]);

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!data) return <p className="adm-muted">Loading…</p>;

  const dirtyIn = g => (byGroup[g.id] || []).filter(f => !same(draft[f.id], data.values[f.id]));

  async function save(g) {
    const patch = Object.fromEntries(dirtyIn(g).map(f => [f.id, draft[f.id]]));
    setSaving(g.id);
    try {
      const r = await api.saveSettings(patch);
      setData(d => ({ ...d, values: r.settings }));
      setDraft(d => ({ ...d, ...Object.fromEntries((byGroup[g.id] || []).map(f => [f.id, r.settings[f.id]])) }));
      setResults(x => ({ ...x, [g.id]: r }));
      say('Saved');
    } catch (err) {
      say(err.message, true);
    } finally {
      setSaving('');
    }
  }

  async function replaceOld(g, s, skip = false) {
    const mark = patch => setResults(x => ({ ...x, [g.id]: { ...x[g.id], suggest: x[g.id].suggest.map(y => (y.find === s.find ? { ...y, ...patch } : y)) } }));
    if (skip) return mark({ skipped: true });
    setSaving(g.id);
    try {
      await api.replaceText(s.find, s.replace, s.places.map(p => p.key));
      mark({ done: true });
      say(`Changed ${s.find} to ${s.replace}`);
    } catch (err) { say(err.message, true); }
    setSaving('');
  }

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Settings</h1>
          <p className="adm-muted st-intro">
            The things that change most often, in one place. Change one, click its Save button, and it changes
            everywhere it shows on the website (English and Spanish) within a minute. Not sure how to do something?
            Click <b>Need help?</b> at the bottom right of any admin page.
          </p>
        </div>
      </div>

      <nav className="st-jump" aria-label="Jump to">
        {data.groups.map(g => <a key={g.id} href={`#${g.id}`}>{g.title}</a>)}
        <a href="#find">Find and change words</a>
        <a href="#password">Admin password</a>
      </nav>

      {data.groups.map(g => {
        const dirty = dirtyIn(g);
        return (
          <section className="adm-panel st-group" id={g.id} key={g.id}>
            <div className="st-group__head">
              <h2>{g.title}</h2>
              <a className="st-see" href={g.see} target="_blank" rel="noreferrer">See it on the website ↗</a>
            </div>
            <p className="st-blurb">{g.blurb}</p>
            <div className={`st-fields st-fields--${g.id}`}>
              {(byGroup[g.id] || []).map(f => (
                <Field key={f.id} f={f} value={draft[f.id]} onChange={v => setDraft(d => ({ ...d, [f.id]: v }))} />
              ))}
            </div>
            <div className="st-actions">
              <button type="button" className="adm-btn" disabled={!dirty.length || saving === g.id} onClick={() => save(g)}>
                {saving === g.id ? 'Saving…' : `Save ${g.title.toLowerCase()}`}
              </button>
              {dirty.length > 0 && (
                <>
                  <button type="button" className="adm-btn adm-btn--ghost"
                          onClick={() => setDraft(d => ({ ...d, ...Object.fromEntries(dirty.map(f => [f.id, data.values[f.id]])) }))}>Undo changes</button>
                  <span className="adm-pill adm-pill--pending">not saved yet</span>
                </>
              )}
            </div>
            <SaveResult result={results[g.id]} busy={saving === g.id} onReplace={(s, skip) => replaceOld(g, s, skip)} />
          </section>
        );
      })}

      <FindAndChange say={say} />
      <Password say={say} />
    </>
  );
}
