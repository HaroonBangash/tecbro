'use client';

import { useEffect, useState } from 'react';
import { api } from '../../../lib/admin';
import { useFlash } from '../../../components/admin/Flash';

/**
 * Customer sign-in (Dec 2026): the keys for "Continue with Google / Facebook /
 * Apple" on the log-in and sign-up pages. Each provider's button appears on
 * the site only once its keys are here and the provider has accepted them
 * (server/src/signin.js checks them before keeping them). Secrets are never
 * shown again, only their last four characters.
 */
const SITE = 'https://tecbro.co';

const PROVIDERS = [
  {
    id: 'google', name: 'Google', cost: 'Free',
    fields: [
      ['clientId', 'Client ID', 'xxxxxxxx.apps.googleusercontent.com'],
      ['clientSecret', 'Client secret', 'GOCSPX-…', true],
    ],
    steps: s => [
      <>Go to <a href="https://console.cloud.google.com/" target="_blank" rel="noreferrer">console.cloud.google.com</a> with the business Google account and make a project called <b>Tecbro</b> (top bar, project picker, <b>New project</b>).</>,
      <>Open <b>APIs &amp; Services › OAuth consent screen</b> (also called <b>Google Auth Platform › Branding</b>). App name <b>Tecbro</b>, support email, logo if you like, the home page <code>{SITE}</code>, privacy policy <code>{SITE}/privacy-policy</code>, terms <code>{SITE}/terms-conditions</code>. User type <b>External</b>.</>,
      <>Under <b>Audience</b>, press <b>Publish app</b> so it is <b>In production</b>. (In &ldquo;Testing&rdquo; only the people you list can sign in.) Asking only for name and email needs no review from Google.</>,
      <>Open <b>Credentials › Create credentials › OAuth client ID</b> (or <b>Clients › Create client</b>). Type <b>Web application</b>, name <b>Tecbro website</b>.</>,
      <>Under <b>Authorised JavaScript origins</b> add <Copy text={SITE} />, and under <b>Authorised redirect URIs</b> add <Copy text={s.callback} /></>,
      <>Press <b>Create</b>, then copy the <b>Client ID</b> and <b>Client secret</b> into the boxes below and press <b>Save and check</b>.</>,
    ],
  },
  {
    id: 'facebook', name: 'Facebook', cost: 'Free',
    fields: [
      ['appId', 'App ID', '1234567890123456'],
      ['appSecret', 'App secret', '32 letters and numbers', true],
    ],
    steps: s => [
      <>Go to <a href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">developers.facebook.com/apps</a> with the business Facebook account (register as a developer if asked) and press <b>Create app</b>.</>,
      <>Choose the use case <b>Authenticate and request data from users with Facebook Login</b>, name the app <b>Tecbro</b>, and connect it to the business portfolio if it asks.</>,
      <>In <b>Use cases › Facebook Login › Customise</b>, make sure <b>email</b> is added next to public_profile (both need no review). Under <b>Settings</b>, in <b>Valid OAuth redirect URIs</b>, add <Copy text={s.callback} /></>,
      <>In <b>App settings › Basic</b>: app domain <code>tecbro.co</code>, privacy policy <Copy text={`${SITE}/privacy-policy`} />, user data deletion (instructions URL) <Copy text={`${SITE}/privacy-policy#your-rights`} />, a category and an app icon. Save.</>,
      <>Switch the app from <b>Development</b> to <b>Live</b> (top of the page, or <b>Publish</b>). In Development only you and testers can sign in.</>,
      <>From <b>App settings › Basic</b>, copy the <b>App ID</b> and the <b>App secret</b> (press Show) into the boxes below and press <b>Save and check</b>.</>,
    ],
  },
  {
    id: 'apple', name: 'Apple', cost: 'Needs the Apple Developer Program: $99 a year',
    fields: [
      ['clientId', 'Services ID', 'co.tecbro.signin'],
      ['teamId', 'Team ID', '10 letters and numbers'],
      ['keyId', 'Key ID', '10 letters and numbers'],
      ['privateKey', 'Key file (.p8)', '', true, 'file'],
    ],
    steps: s => [
      <>Enrol in the <a href="https://developer.apple.com/programs/enroll/" target="_blank" rel="noreferrer">Apple Developer Program</a> as an <b>organisation</b> ($99 a year). Apple asks for the company&rsquo;s <b>D-U-N-S number</b> (free from Dun &amp; Bradstreet; it can take a few days) and checks the company by phone. This is the only slow part.</>,
      <>In <b>Certificates, Identifiers &amp; Profiles › Identifiers</b>, make an <b>App ID</b> (e.g. <code>co.tecbro.web</code>) with <b>Sign in with Apple</b> ticked.</>,
      <>Make a <b>Services ID</b> (e.g. <code>co.tecbro.signin</code>, description &ldquo;Tecbro&rdquo;: shoppers see it). Tick <b>Sign in with Apple › Configure</b>: primary App ID the one above, domain <Copy text="tecbro.co" />, return URL <Copy text={s.callback} /></>,
      <>In <b>Keys</b>, make a key with <b>Sign in with Apple</b> ticked (configured with the App ID above). <b>Download the .p8 file</b>: Apple lets you download it only once. Note its <b>Key ID</b>.</>,
      <>So order emails reach shoppers who hide their address: in <b>Services › Sign in with Apple for Email Communication</b>, add <code>tecbro.co</code> and the address the shop sends from (e.g. <code>info@tecbro.co</code>).</>,
      <>Fill in the boxes below: the Services ID, the <b>Team ID</b> (top right of the developer account), the Key ID and the .p8 file, then press <b>Save and check</b>.</>,
    ],
  },
];

function Copy({ text }) {
  const [done, setDone] = useState(false);
  return (
    <span className="si-copy">
      <code>{text}</code>
      <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm"
              onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}>
        {done ? 'Copied' : 'Copy'}
      </button>
    </span>
  );
}

function Provider({ p, s, onChange, say }) {
  const [vals, setVals] = useState({});
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(!s.on);
  const [editing, setEditing] = useState(!s.on);
  useEffect(() => { if (!s.on) { setEditing(true); setOpen(true); } }, [s.on]);
  const set = (k, v) => setVals(o => ({ ...o, [k]: v }));
  const ready = p.fields.every(([k]) => String(vals[k] || '').trim());

  async function readFile(k, file) {
    if (!file) return set(k, '');
    if (file.size > 10000) return say('That is not a .p8 key file (too big).', true);
    set(k, await file.text());
  }
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      onChange(await api.saveSignin(p.id, vals));
      setVals({}); e.target.reset(); setOpen(false); setEditing(false);
      say(`${p.name} accepted the keys: the “Continue with ${p.name}” button is now on the log-in page`);
    } catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }
  async function forget() {
    if (!window.confirm(`Remove the ${p.name} keys? The “Continue with ${p.name}” button disappears from the log-in page. Shoppers who signed up with ${p.name} keep their accounts and orders.`)) return;
    setBusy(true);
    try { onChange(await api.forgetSignin(p.id)); say(`${p.name} sign-in removed`); }
    catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }

  return (
    <section className="adm-panel si-card">
      <div className="si-head">
        <div>
          <h2>{p.name}</h2>
          <p className="adm-muted" style={{ margin: 0 }}>{p.cost}</p>
        </div>
        {s.on
          ? <span className="adm-pill adm-pill--completed">On</span>
          : <span className="adm-pill adm-pill--draft">Not set up</span>}
      </div>

      {s.on && (
        <p style={{ margin: '0 0 12px' }}>
          Shoppers see <b>Continue with {p.name}</b> on the log-in and sign-up pages.
          {s.app ? <> App: <b>{s.app}</b>.</> : null}{' '}
          <span className="adm-muted">
            {p.fields.filter(f => !f[3]).map(([k, label]) => `${label} ${s[k]}`).join(' · ')}
            {p.id !== 'apple' ? ` · secret ${s[p.fields.find(f => f[3])[0]]}` : ''}
            {s.source === 'env' ? ' · from the server settings' : ''}
          </span>
        </p>
      )}

      <details className="si-steps" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
        <summary>{s.on ? 'How it was set up' : `How to set up ${p.name} sign-in`}</summary>
        <ol>{p.steps(s).map((step, i) => <li key={i}>{step}</li>)}</ol>
      </details>

      {!editing ? (
        <div className="adm-row">
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setEditing(true)}>Replace the keys</button>
          {s.source === 'admin' && (
            <button type="button" className="adm-btn adm-btn--danger" disabled={busy} onClick={forget}>Remove</button>
          )}
        </div>
      ) : (
      <form onSubmit={save} className="si-form">
        <div className="adm-grid">
          {p.fields.map(([k, label, ph, secret, kind]) => (
            <div className="adm-field" key={k}>
              <label className="adm-label" htmlFor={`${p.id}-${k}`}>{label}</label>
              {kind === 'file'
                ? <input id={`${p.id}-${k}`} className="adm-input" type="file" accept=".p8,text/plain"
                         onChange={e => readFile(k, e.target.files?.[0])} />
                : <input id={`${p.id}-${k}`} className="adm-input" type={secret ? 'password' : 'text'} autoComplete="off"
                         spellCheck={false} placeholder={ph} value={vals[k] || ''} onChange={e => set(k, e.target.value)} />}
            </div>
          ))}
        </div>
        <div className="adm-row">
          <button type="submit" className="adm-btn" disabled={busy || !ready}>
            {busy ? `Checking with ${p.name}…` : 'Save and check'}
          </button>
          {s.on && <button type="button" className="adm-btn adm-btn--ghost" disabled={busy} onClick={() => { setVals({}); setEditing(false); }}>Cancel</button>}
        </div>
      </form>
      )}
    </section>
  );
}

export default function AdminSignin() {
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  const [flashNode, say] = useFlash();

  useEffect(() => { api.signin().then(setS).catch(err => setError(err.message)); }, []);

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!s) return <p className="adm-muted">Loading…</p>;

  const on = PROVIDERS.filter(p => s[p.id].on).map(p => p.name);
  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Customer sign-in</h1>
          <p className="adm-muted">
            Let shoppers make an account with one tap, without typing a password. Each button appears on the
            log-in page once its keys are saved here and the provider has accepted them.
          </p>
        </div>
      </div>

      <div className="adm-panel">
        <h2>On the log-in page now</h2>
        <p style={{ margin: 0 }}>
          {on.length
            ? <>Email and password, and <b>{on.join(', ').replace(/, ([^,]*)$/, ' and $1')}</b>.</>
            : <>Email and password only. Start with <b>Google</b>: it is free and takes about ten minutes.</>}
        </p>
      </div>

      {PROVIDERS.map(p => (
        <Provider key={p.id} p={p} s={s[p.id]} onChange={setS} say={say} />
      ))}
    </>
  );
}
