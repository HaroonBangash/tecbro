'use client';

/**
 * "Need help?" -- the helper in the corner of every admin page (Dec 2026).
 * The owner asks in their own words; the answer is short steps with links
 * to the right admin page (server/src/admin-helper.js). For the things in
 * Settings, and for changing some words everywhere, it can make the change:
 * a card shows what will change, from what to what, and nothing happens
 * until the owner clicks Apply -- which then goes through the same admin
 * API as the Settings page.
 *
 * The conversation is kept for the browser tab (sessionStorage), so moving
 * between admin pages while following the steps does not lose it.
 */
import { Fragment, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '../../lib/admin';

const KEY = 'tecbro.adminHelper';
const INTRO = 'Hi! Ask me how to do anything in this admin, in your own words. I can also make simple changes for you, like the phone number, the announcement bar or delivery prices: I show you the change first, and nothing changes until you click **Apply**.';

/* ---------------------------------------------------- a little markdown */

function inline(text, key) {
  const out = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<b key={`${key}-${i++}`}>{m[1]}</b>);
    else if (m[3].startsWith('/admin')) out.push(<Link key={`${key}-${i++}`} href={m[3]}>{m[2]}</Link>);
    else out.push(<a key={`${key}-${i++}`} href={m[3]} target="_blank" rel="noreferrer">{m[2]} ↗</a>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function Rich({ text }) {
  const blocks = [];
  for (const raw of String(text).split('\n')) {
    const line = raw.trim();
    if (!line) { blocks.push({ type: 'gap' }); continue; }
    const num = line.match(/^(\d+)[.)]\s+(.*)$/);
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    const type = num ? 'ol' : bullet ? 'ul' : 'p';
    const body = num ? num[2] : bullet ? bullet[1] : line.replace(/^#+\s*/, '');
    const prev = blocks[blocks.length - 1];
    if ((type === 'ol' || type === 'ul') && prev?.type === type) prev.items.push(body);
    else if (type === 'p' && prev?.type === 'p') prev.items.push(body);
    else blocks.push({ type, items: [body] });
  }
  return blocks.filter(b => b.type !== 'gap').map((b, i) => {
    if (b.type === 'ol') return <ol key={i}>{b.items.map((t, j) => <li key={j}>{inline(t, `${i}-${j}`)}</li>)}</ol>;
    if (b.type === 'ul') return <ul key={i}>{b.items.map((t, j) => <li key={j}>{inline(t, `${i}-${j}`)}</li>)}</ul>;
    return <p key={i}>{b.items.map((t, j) => <Fragment key={j}>{j > 0 && <br />}{inline(t, `${i}-${j}`)}</Fragment>)}</p>;
  });
}

/* -------------------------------------------------------------- cards */

const show = (line, v) => {
  if (line.kind === 'toggle') return v ? 'On' : 'Off';
  if (line.kind === 'money') return v === '' ? '(empty)' : `$${v}`;
  if (line.kind === 'messages') return null;
  return v === '' ? '(empty)' : v;
};

function SettingsCard({ card, onDone }) {
  const [state, setState] = useState(card.state || 'ask');
  const [result, setResult] = useState(card.result || null);
  const [error, setError] = useState('');
  async function apply() {
    setState('busy'); setError('');
    try {
      const r = await api.saveSettings(card.patch);
      setResult(r); setState('done');
      onDone({ state: 'done', result: { places: r.places, suggest: r.suggest } });
      window.dispatchEvent(new Event('tecbro:settings-changed'));
    } catch (err) { setError(err.message); setState('ask'); }
  }
  async function alsoReplace(s) {
    try {
      await api.replaceText(s.find, s.replace, s.places.map(p => p.key));
      const next = { ...result, suggest: result.suggest.map(x => (x.find === s.find ? { ...x, done: true } : x)) };
      setResult(next);
      onDone({ state: 'done', result: next });
    } catch (err) { setError(err.message); }
  }
  return (
    <div className={`hp-card${state === 'done' ? ' is-done' : ''}`}>
      <p className="hp-card__title">{state === 'done' ? '✓ Changed' : 'The change'}</p>
      <ul className="hp-card__lines">
        {card.lines.map(l => (
          <li key={l.id}>
            <b>{l.label}</b>
            {l.kind === 'messages' ? (
              <ol>{l.to.map((m, i) => <li key={i}>{m.text}{m.linkText ? <span className="adm-muted"> · {m.linkText} → {m.href}</span> : null}</li>)}</ol>
            ) : (
              <span><s>{show(l, l.from)}</s> → <ins>{show(l, l.to)}</ins></span>
            )}
          </li>
        ))}
      </ul>
      {state !== 'done' ? (
        <div className="hp-card__btns">
          <button type="button" className="adm-btn" disabled={state === 'busy'} onClick={apply}>{state === 'busy' ? 'Applying…' : 'Apply'}</button>
          <button type="button" className="adm-btn adm-btn--ghost" disabled={state === 'busy'} onClick={() => { setState('no'); onDone({ state: 'no' }); }}>Not now</button>
        </div>
      ) : (
        <>
          <p className="hp-card__note">Done. It changes everywhere it shows on the website within a minute.</p>
          {result?.suggest?.filter(s => !s.skipped).map(s => (s.done ? (
            <p key={s.find} className="hp-card__note">✓ {s.find} changed to {s.replace} on the other pages too.</p>
          ) : (
            <div key={s.find} className="hp-card__more">
              <p>{s.places.length} other {s.places.length === 1 ? 'page part still says' : 'page parts still say'} {s.find}: {s.places.slice(0, 4).map(p => p.name).join(', ')}{s.places.length > 4 ? '…' : ''}</p>
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => alsoReplace(s)}>Change them to {s.replace} too</button>
            </div>
          )))}
        </>
      )}
      {state === 'no' && <p className="hp-card__note">Nothing was changed.</p>}
      {error && <p className="adm-error">{error}</p>}
    </div>
  );
}

function ReplaceCard({ card, onDone }) {
  const [state, setState] = useState(card.state || 'ask');
  const [error, setError] = useState('');
  async function apply() {
    setState('busy'); setError('');
    try {
      await api.replaceText(card.find, card.replace, card.keys);
      setState('done'); onDone({ state: 'done' });
      window.dispatchEvent(new Event('tecbro:settings-changed'));
    } catch (err) { setError(err.message); setState('ask'); }
  }
  return (
    <div className={`hp-card${state === 'done' ? ' is-done' : ''}`}>
      <p className="hp-card__title">{state === 'done' ? '✓ Changed' : 'The change'}</p>
      <p className="hp-card__swap"><s>{card.find}</s> → <ins>{card.replace}</ins></p>
      <p className="adm-muted">In: {card.places.map(p => p.name).join(' · ')}{card.spanish ? ` · Spanish website (${card.spanish})` : ''}</p>
      {state !== 'done' && state !== 'no' && (
        <div className="hp-card__btns">
          <button type="button" className="adm-btn" disabled={state === 'busy'} onClick={apply}>{state === 'busy' ? 'Applying…' : 'Apply'}</button>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => { setState('no'); onDone({ state: 'no' }); }}>Not now</button>
        </div>
      )}
      {state === 'done' && <p className="hp-card__note">Done. The website shows it within a minute.</p>}
      {state === 'no' && <p className="hp-card__note">Nothing was changed.</p>}
      {error && <p className="adm-error">{error}</p>}
    </div>
  );
}

/* ------------------------------------------------------------- the chat */

export default function AdminHelper() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const end = useRef(null);
  const input = useRef(null);

  useEffect(() => {
    try { const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (saved) { setMsgs(saved.msgs || []); setOpen(!!saved.open); } } catch { /* fresh */ }
  }, []);
  useEffect(() => {
    try { sessionStorage.setItem(KEY, JSON.stringify({ msgs: msgs.slice(-40), open })); } catch { /* full or private */ }
  }, [msgs, open]);
  useEffect(() => {
    if (open && !status) api.helperStatus().then(setStatus).catch(() => setStatus({ ai: false, suggestions: [] }));
    if (open) setTimeout(() => input.current?.focus(), 60);
  }, [open, status]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs, busy, open]);
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function ask(q) {
    const question = String(q ?? text).trim();
    if (!question || busy) return;
    const next = [...msgs, { role: 'user', text: question }];
    setMsgs(next); setText(''); setBusy(true);
    try {
      const r = await api.askHelper(next.map(m => ({ role: m.role, text: m.text })));
      setMsgs(m => [...m, { role: 'model', text: r.text, cards: r.cards || [], ai: r.ai }]);
    } catch (err) {
      setMsgs(m => [...m, { role: 'model', text: err.status === 401 ? 'You have been signed out. Sign in again and ask once more.' : `Sorry, that did not work (${err.message}). Try again in a minute.`, cards: [] }]);
    }
    setBusy(false);
  }

  const cardDone = (mi, ci) => patch => setMsgs(all => all.map((m, i) => (i !== mi ? m : { ...m, cards: m.cards.map((c, j) => (j === ci ? { ...c, ...patch } : c)) })));

  return (
    <>
      <button type="button" className={`hp-fab${open ? ' is-open' : ''}`} onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls="admin-helper">
        <span className="hp-fab__icon" aria-hidden="true">{open ? '×' : '?'}</span>
        <span>{open ? 'Close help' : 'Need help?'}</span>
      </button>

      {open && (
        <section className="hp" id="admin-helper" aria-label="Admin help">
          <header className="hp__head">
            <div>
              <p className="hp__title">Help</p>
              <p className="hp__sub">How to do anything in this admin</p>
            </div>
            <div className="adm-row">
              {msgs.length > 0 && <button type="button" className="hp__clear" onClick={() => setMsgs([])}>New chat</button>}
              <button type="button" className="hp__close" onClick={() => setOpen(false)} aria-label="Close help">×</button>
            </div>
          </header>

          <div className="hp__body" aria-live="polite">
            <div className="hp-msg hp-msg--model"><Rich text={INTRO} /></div>
            {!msgs.length && (
              <div className="hp-chips">
                {(status?.suggestions || []).map(s => <button type="button" key={s} onClick={() => ask(s)}>{s}</button>)}
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`hp-msg hp-msg--${m.role}`}>
                {m.role === 'user' ? <p>{m.text}</p> : <Rich text={m.text} />}
                {(m.cards || []).map((c, j) => (c.type === 'replace'
                  ? <ReplaceCard key={j} card={c} onDone={cardDone(i, j)} />
                  : <SettingsCard key={j} card={c} onDone={cardDone(i, j)} />))}
              </div>
            ))}
            {busy && <div className="hp-msg hp-msg--model hp-typing" aria-label="Writing an answer"><span /><span /><span /></div>}
            <div ref={end} />
          </div>

          <form className="hp__form" onSubmit={e => { e.preventDefault(); ask(); }}>
            <textarea ref={input} rows={2} value={text} maxLength={1500} placeholder="Ask in your own words, e.g. how do I change a price?"
                      onChange={e => setText(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } }} aria-label="Your question" />
            <button type="submit" className="adm-btn" disabled={busy || !text.trim()}>Ask</button>
          </form>
          <p className="hp__foot">{status?.ai === false ? 'Answers come from the built-in guides.' : 'Answers are written by AI and can be wrong.'} Never type passwords or keys here.</p>
        </section>
      )}
    </>
  );
}
