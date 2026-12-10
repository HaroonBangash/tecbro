'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../../lib/admin';
import { imageUrl } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';

/**
 * Email campaigns: the designed emails the shop sends its customers and
 * subscribers (server/src/campaigns.js has the whole story).
 *
 * Two screens in one page: the list of campaigns with the "start from"
 * choices, and the editor -- the email's blocks on the left, the email as it
 * will arrive on the right, then who it goes to and the send buttons. A
 * campaign that has been sent is shown as sent, with its progress; to send it
 * again it is copied.
 */
const STARTS = [
  ['sale', 'Sale / seasonal deal', 'A dark, bold email: big discount banner, a few words, products in the sale. Black Friday, Christmas, clearance.'],
  ['arrivals', 'New arrivals', 'A clean, light email that shows your newest products with photos, prices and links.'],
  ['announcement', 'Poster + message', 'Your own poster across the top, then a headline, your message and a button.'],
  ['blank', 'Blank', 'Start with an empty email and add the blocks you want.'],
];
const BLOCKS = [
  ['poster', 'Poster / image'],
  ['deal', 'Deal banner'],
  ['heading', 'Headline'],
  ['text', 'Text'],
  ['products', 'Products'],
  ['button', 'Button'],
  ['divider', 'Line'],
];
const LABEL = Object.fromEntries(BLOCKS);
const STATUS = { draft: 'Draft', sending: 'Sending', paused: 'Paused', sent: 'Sent' };
const newId = () => Math.random().toString(36).slice(2, 10);
const fresh = type => ({
  poster: { type, image: '', link: '/shop', alt: '' },
  deal: { type, eyebrow: 'Limited time', big: '20% OFF', line: 'Everything in the shop', code: '', ends: '', buttonText: 'Shop now', link: '/shop' },
  heading: { type, eyebrow: '', text: 'Your headline', align: 'center' },
  text: { type, text: '', align: 'justify' },
  products: { type, heading: '', slugs: [], images: {}, buttonText: 'Shop now' },
  button: { type, text: 'Shop now', link: '/shop' },
  divider: { type },
}[type]);
const when = s => (s ? new Date(`${s.replace(' ', 'T')}Z`).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');

export default function AdminCampaigns() {
  const [data, setData] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [flashNode, say] = useFlash();

  const load = useCallback(() => api.campaigns.list().then(setData).catch(err => setError(err.message)), []);
  useEffect(() => {
    load();
    const id = Number(new URLSearchParams(window.location.search).get('id'));
    if (id) setOpenId(id);
  }, [load]);
  /* the list keeps itself up to date while something is going out */
  useEffect(() => {
    if (openId || !data?.campaigns.some(c => c.status === 'sending')) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [data, openId, load]);

  const open = id => {
    setOpenId(id);
    window.history.replaceState(null, '', id ? `?id=${id}` : window.location.pathname);
    if (!id) load();
  };

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!data) return <p className="adm-muted">Loading…</p>;
  if (openId) return <>{flashNode}<Editor id={openId} meta={data} say={say} onBack={() => open(null)} onOpen={open} /></>;

  const start = async kind => {
    setBusy(true);
    try { const c = await api.campaigns.create(kind); open(c.id); } catch (err) { say(err.message, true); }
    setBusy(false);
  };
  const copy = async c => {
    try { const n = await api.campaigns.copy(c.id); open(n.id); } catch (err) { say(err.message, true); }
  };
  const remove = async c => {
    if (!window.confirm(`Delete "${c.name}"? This cannot be undone.`)) return;
    try { await api.campaigns.remove(c.id); say('Deleted.'); load(); } catch (err) { say(err.message, true); }
  };

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Email campaigns</h1>
          <p className="adm-muted">Designed emails for your customers and subscribers: a sale, new products, an announcement.</p>
        </div>
      </div>

      {!data.mailboxes.length && (
        <div className="notice">
          No mailbox is connected yet, so emails cannot go out. Connect one in <a href="/admin/outreach">Outreach › Settings</a>. You can still design a campaign now.
        </div>
      )}

      <div className="adm-panel">
        <h2>Start a new campaign</h2>
        <div className="camp-starts">
          {STARTS.map(([kind, title, text]) => (
            <button key={kind} type="button" className="camp-start" data-kind={kind} onClick={() => start(kind)} disabled={busy}>
              <span className={`camp-start__art camp-start__art--${kind}`} aria-hidden="true"><i /><i /><i /><i /></span>
              <strong>{title}</strong>
              <span>{text}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="adm-panel">
        <h2>Your campaigns</h2>
        {!data.campaigns.length ? <p className="adm-empty">No campaigns yet. Pick a starting point above.</p> : (
          <table className="adm-table camp-table">
            <thead><tr><th>Campaign</th><th>Status</th><th>Sent to</th><th>Last change</th><th /></tr></thead>
            <tbody>
              {data.campaigns.map(c => (
                <tr key={c.id}>
                  <td><button type="button" className="camp-link" onClick={() => open(c.id)}>{c.name}</button><br /><span className="adm-muted">{c.subject || 'No subject yet'}</span></td>
                  <td><span className={`camp-status camp-status--${c.status}`}>{STATUS[c.status]}</span></td>
                  <td>{c.status === 'draft' ? '–' : `${c.progress.sent} of ${c.progress.total}${c.progress.failed ? ` · ${c.progress.failed} not delivered` : ''}`}</td>
                  <td>{when(c.sentAt || c.updatedAt)}</td>
                  <td>
                    <div className="adm-row" style={{ justifyContent: 'flex-end' }}>
                      <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => open(c.id)}>{c.status === 'draft' ? 'Edit' : 'Open'}</button>
                      <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => copy(c)}>Copy</button>
                      <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" onClick={() => remove(c)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="adm-muted" style={{ marginTop: 14 }}>
          Emails go out a few at a time, up to {data.dailyCap} a day ({data.sentToday} sent in the last 24 hours), so mail services keep trusting your mailbox.
          {data.counts.optedOut ? ` ${data.counts.optedOut} people have unsubscribed and are always left out.` : ''}
        </p>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ editor */

function Editor({ id, meta, say, onBack, onOpen }) {
  const [c, setC] = useState(null);
  const [products, setProducts] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [html, setHtml] = useState('');
  const [device, setDevice] = useState('desktop');
  const [reach, setReach] = useState(null);
  const [testTo, setTestTo] = useState('');
  const [openBlock, setOpenBlock] = useState(null);

  useEffect(() => {
    setC(null);
    Promise.all([api.campaigns.get(id), api.products()])
      .then(([camp, prods]) => { setC(camp); setProducts(prods); setOpenBlock(camp.blocks[0]?.id || null); })
      .catch(err => { say(err.message, true); onBack(); });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const draft = c?.status === 'draft';
  const change = patch => { setC(old => ({ ...old, ...patch })); setDirty(true); };
  const setBlock = (bid, patch) => change({ blocks: c.blocks.map(b => (b.id === bid ? { ...b, ...patch } : b)) });

  /* the email as it will arrive, a moment after the last change */
  const look = c && JSON.stringify([c.subject, c.preheader, c.theme, c.blocks]);
  useEffect(() => {
    if (!c) return;
    const t = setTimeout(() => {
      api.campaigns.preview({ subject: c.subject, preheader: c.preheader, theme: c.theme, blocks: c.blocks }, window.location.origin)
        .then(r => setHtml(r.html)).catch(() => {});
    }, 350);
    return () => clearTimeout(t);
  }, [look]); // eslint-disable-line react-hooks/exhaustive-deps

  /* how many people it goes to */
  const who = c && JSON.stringify(c.audience);
  useEffect(() => {
    if (!c || !draft) return;
    const t = setTimeout(() => api.campaigns.audience(c.audience).then(setReach).catch(() => {}), 400);
    return () => clearTimeout(t);
  }, [who, draft]); // eslint-disable-line react-hooks/exhaustive-deps

  /* progress while it is going out */
  useEffect(() => {
    if (c?.status !== 'sending') return;
    const t = setInterval(() => api.campaigns.get(id).then(setC).catch(() => {}), 4000);
    return () => clearInterval(t);
  }, [c?.status, id]);

  if (!c) return <p className="adm-muted">Loading…</p>;

  const save = async (quiet = false) => {
    const saved = await api.campaigns.save(c.id, c);
    setC(saved); setDirty(false);
    if (!quiet) say('Draft saved.');
    return saved;
  };
  const run = (what, fn) => async () => {
    setBusy(what);
    try { await fn(); } catch (err) { say(err.message, true); }
    setBusy('');
  };
  const sendTest = run('test', async () => {
    if (dirty) await save(true);
    const r = await api.campaigns.test(c.id, testTo);
    say(`Test sent to ${testTo} from ${r.from}.`);
  });
  const sendAll = run('send', async () => {
    if (!reach?.total) throw new Error('Nobody to send to: tick a group, or add addresses.');
    if (!window.confirm(`Send "${c.subject || c.name}" to ${reach.total} ${reach.total === 1 ? 'person' : 'people'} now?\n\nThis cannot be undone once the emails have gone.`)) return;
    if (dirty) await save(true);
    setC(await api.campaigns.send(c.id));
    say('Sending has started.');
  });

  const addBlock = type => {
    const b = { id: newId(), ...fresh(type) };
    change({ blocks: [...c.blocks, b] });
    setOpenBlock(b.id);
  };
  const move = (i, by) => {
    const to = i + by;
    if (to < 0 || to >= c.blocks.length) return;
    const next = [...c.blocks];
    [next[i], next[to]] = [next[to], next[i]];
    change({ blocks: next });
  };
  const p = c.progress;
  const pct = p.total ? Math.round(((p.sent + p.failed) / p.total) * 100) : 0;

  return (
    <>
      <div className="adm-head">
        <div>
          <button type="button" className="camp-back" onClick={() => { if (!dirty || window.confirm('Leave without saving your changes?')) onBack(); }}>← All campaigns</button>
          <h1>{c.name} <span className={`camp-status camp-status--${c.status}`}>{STATUS[c.status]}</span></h1>
        </div>
        {draft && (
          <div className="adm-row">
            {dirty && <span className="adm-muted">Unsaved changes</span>}
            <button type="button" className="adm-btn" onClick={run('save', () => save())} disabled={!!busy || !dirty}>{busy === 'save' ? 'Saving…' : 'Save draft'}</button>
          </div>
        )}
      </div>

      {!draft && (
        <div className="adm-panel">
          <h2>{c.status === 'sent' ? 'This campaign has been sent' : c.status === 'paused' ? 'Sending is paused' : 'Sending now'}</h2>
          <div className="camp-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pct}%` }} /></div>
          <p className="camp-progress">
            <b>{p.sent}</b> of {p.total} sent{p.failed ? <> · <b>{p.failed}</b> not delivered</> : null}{p.queued ? <> · {p.queued} waiting</> : null}
            {c.sentAt ? <span className="adm-muted"> · started {when(c.sentAt)} from {c.mailbox}</span> : null}
          </p>
          {c.error && <div className="notice notice--error">{c.error}</div>}
          <div className="adm-row">
            {c.status === 'sending' && <button type="button" className="adm-btn adm-btn--ghost" onClick={run('pause', async () => setC(await api.campaigns.pause(c.id)))}>Pause sending</button>}
            {c.status === 'paused' && <button type="button" className="adm-btn" onClick={run('resume', async () => setC(await api.campaigns.resume(c.id)))}>Carry on sending</button>}
            <button type="button" className="adm-btn adm-btn--ghost" onClick={run('copy', async () => onOpen((await api.campaigns.copy(c.id)).id))}>Make a copy to send again</button>
          </div>
        </div>
      )}

      <div className="camp-editor">
        {draft && (
          <div className="camp-editor__form">
            <div className="adm-panel">
              <h2>1. The basics</h2>
              <label className="adm-field">
                <span className="adm-label">Campaign name <span className="adm-muted">(only you see this)</span></span>
                <input className="adm-input" value={c.name} onChange={e => change({ name: e.target.value })} maxLength={120} />
              </label>
              <label className="adm-field">
                <span className="adm-label">Subject line</span>
                <input className="adm-input" name="subject" value={c.subject} onChange={e => change({ subject: e.target.value })} maxLength={200} placeholder="What people see in their inbox" />
              </label>
              <label className="adm-field">
                <span className="adm-label">Preview line <span className="adm-muted">(the grey words after the subject in the inbox)</span></span>
                <input className="adm-input" value={c.preheader} onChange={e => change({ preheader: e.target.value })} maxLength={200} />
              </label>
              <div className="adm-grid">
                <label className="adm-field">
                  <span className="adm-label">Send from</span>
                  <select className="adm-select" value={c.mailbox} onChange={e => change({ mailbox: e.target.value })}>
                    {!meta.mailboxes.length && <option value="">No mailbox connected</option>}
                    {meta.mailboxes.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                </label>
                <div className="adm-field">
                  <span className="adm-label">Look</span>
                  <div className="camp-seg" role="group" aria-label="Look">
                    {[['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => (
                      <button key={v} type="button" className={c.theme === v ? 'is-on' : ''} aria-pressed={c.theme === v} onClick={() => change({ theme: v })}>{l}</button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="adm-panel">
              <h2>2. What is in the email</h2>
              <p className="adm-muted" style={{ marginBottom: 12 }}>The email is built from blocks, top to bottom. Your logo at the top and the footer with the unsubscribe link are added for you.</p>
              <ol className="camp-blocks">
                {c.blocks.map((b, i) => (
                  <li key={b.id} className={`camp-block${openBlock === b.id ? ' is-open' : ''}`} data-type={b.type}>
                    <div className="camp-block__bar">
                      <button type="button" className="camp-block__name" onClick={() => setOpenBlock(openBlock === b.id ? null : b.id)} aria-expanded={openBlock === b.id}>
                        <span className="camp-block__num">{i + 1}</span> {LABEL[b.type]} <span className="adm-muted">{summary(b)}</span>
                      </button>
                      <button type="button" className="camp-icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" title="Move up">↑</button>
                      <button type="button" className="camp-icon" onClick={() => move(i, 1)} disabled={i === c.blocks.length - 1} aria-label="Move down" title="Move down">↓</button>
                      <button type="button" className="camp-icon camp-icon--bad" onClick={() => change({ blocks: c.blocks.filter(x => x.id !== b.id) })} aria-label="Remove block" title="Remove">×</button>
                    </div>
                    {openBlock === b.id && b.type !== 'divider' && (
                      <div className="camp-block__body"><BlockFields b={b} set={patch => setBlock(b.id, patch)} products={products} say={say} /></div>
                    )}
                  </li>
                ))}
              </ol>
              <div className="camp-add">
                <span className="adm-label">Add a block</span>
                <div className="adm-row">
                  {BLOCKS.map(([type, label]) => (
                    <button key={type} type="button" className="adm-btn adm-btn--ghost adm-btn--sm" data-add={type} onClick={() => addBlock(type)} disabled={c.blocks.length >= 30}>+ {label}</button>
                  ))}
                </div>
              </div>
            </div>

            <div className="adm-panel">
              <h2>3. Who gets it</h2>
              {[['subscribers', 'Newsletter sign-ups'], ['customers', 'Customers with an account'], ['buyers', 'Everyone who has ordered']].map(([k, label]) => (
                <label key={k} className="camp-check">
                  <input type="checkbox" checked={!!c.audience[k]} onChange={e => change({ audience: { ...c.audience, [k]: e.target.checked } })} />
                  <span>{label} <b>{meta.counts[k]}</b></span>
                </label>
              ))}
              <label className="adm-field" style={{ marginTop: 12 }}>
                <span className="adm-label">Or specific people <span className="adm-muted">(email addresses, one a line or separated by commas)</span></span>
                <textarea className="adm-textarea" name="extra" rows={3} value={c.audience.extra || ''} onChange={e => change({ audience: { ...c.audience, extra: e.target.value } })} placeholder="jane@example.com, sam@example.com" />
              </label>
              <p className="camp-reach" data-reach={reach?.total ?? ''}>
                {reach ? <>This email goes to <b>{reach.total}</b> {reach.total === 1 ? 'person' : 'people'}{reach.skipped ? ` (${reach.skipped} who unsubscribed are left out)` : ''}. Nobody gets it twice.</> : 'Counting…'}
              </p>
            </div>

            <div className="adm-panel">
              <h2>4. Send</h2>
              <span className="adm-label">Send yourself a test first</span>
              <div className="adm-row" style={{ marginBottom: 18 }}>
                <input className="adm-input" style={{ flex: 1, minWidth: 200 }} type="email" name="testTo" value={testTo} onChange={e => setTestTo(e.target.value)} placeholder="you@example.com" />
                <button type="button" className="adm-btn adm-btn--ghost" onClick={sendTest} disabled={!!busy || !testTo}>{busy === 'test' ? 'Sending…' : 'Send a test'}</button>
              </div>
              <div className="adm-row">
                <button type="button" className="adm-btn camp-send" onClick={sendAll} disabled={!!busy || !reach?.total}>
                  {busy === 'send' ? 'Starting…' : `Send to ${reach?.total ?? '…'} ${reach?.total === 1 ? 'person' : 'people'}`}
                </button>
                <span className="adm-muted">Goes out a few at a time, up to {meta.dailyCap} a day. You can pause it.</span>
              </div>
            </div>
          </div>
        )}

        <div className="camp-editor__preview">
          <div className="camp-preview">
            <div className="camp-preview__bar">
              <span className="adm-label" style={{ margin: 0 }}>How it will look</span>
              <div className="camp-seg" role="group" aria-label="Preview size">
                {[['desktop', 'Computer'], ['phone', 'Phone']].map(([v, l]) => (
                  <button key={v} type="button" className={device === v ? 'is-on' : ''} aria-pressed={device === v} onClick={() => setDevice(v)}>{l}</button>
                ))}
              </div>
            </div>
            <div className="camp-preview__inbox">
              <b>{c.subject || 'Your subject line'}</b>
              <span>{c.preheader}</span>
            </div>
            <div className={`camp-preview__stage camp-preview__stage--${device}`}>
              <iframe title="Email preview" srcDoc={html} sandbox="allow-popups allow-popups-to-escape-sandbox" />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

const summary = b => ({
  poster: b.image ? '' : 'no picture yet',
  deal: b.big, heading: b.text, text: (b.text || '').replace(/\s+/g, ' ').slice(0, 42),
  products: `${(b.slugs || []).length} chosen`, button: b.text, divider: '',
}[b.type] || '');

/* ------------------------------------------------------- a block's fields */

function Field({ label, hint, children }) {
  return <label className="adm-field"><span className="adm-label">{label}{hint ? <span className="adm-muted"> ({hint})</span> : null}</span>{children}</label>;
}
const Text = ({ b, set, k, max = 200, ...rest }) => <input className="adm-input" value={b[k] || ''} maxLength={max} onChange={e => set({ [k]: e.target.value })} {...rest} />;
const LINK_HINT = 'a page of the shop like /shop or /product/…, or a full web address';

function BlockFields({ b, set, products, say }) {
  switch (b.type) {
    case 'poster': return <PosterFields b={b} set={set} say={say} />;
    case 'deal': return (
      <>
        <div className="adm-grid">
          <Field label="Small line on top"><Text b={b} set={set} k="eyebrow" max={60} /></Field>
          <Field label="The big words"><Text b={b} set={set} k="big" max={40} placeholder="UP TO 30% OFF" /></Field>
        </div>
        <Field label="Line underneath"><Text b={b} set={set} k="line" max={160} /></Field>
        <div className="adm-grid">
          <Field label="Coupon code" hint="optional; make it in Coupons first"><Text b={b} set={set} k="code" max={40} /></Field>
          <Field label="When it ends" hint="optional"><Text b={b} set={set} k="ends" max={80} placeholder="Ends Sunday at midnight" /></Field>
        </div>
        <div className="adm-grid">
          <Field label="Button words"><Text b={b} set={set} k="buttonText" max={40} /></Field>
          <Field label="Button goes to" hint={LINK_HINT}><Text b={b} set={set} k="link" max={500} /></Field>
        </div>
      </>
    );
    case 'heading': return (
      <>
        <div className="adm-grid">
          <Field label="Small line on top" hint="optional"><Text b={b} set={set} k="eyebrow" max={60} /></Field>
          <Field label="Headline"><Text b={b} set={set} k="text" max={140} /></Field>
        </div>
        <Field label="Position">
          <select className="adm-select" value={b.align} onChange={e => set({ align: e.target.value })}><option value="center">Centre</option><option value="left">Left</option></select>
        </Field>
      </>
    );
    case 'text': return (
      <>
        <Field label="Your words" hint="leave an empty line between paragraphs">
          <textarea className="adm-textarea" rows={7} value={b.text} maxLength={6000} onChange={e => set({ text: e.target.value })} />
        </Field>
        <p className="adm-muted" style={{ marginBottom: 12 }}>Write <code>{'{name}'}</code> where the reader&rsquo;s first name should go, and <code>**like this**</code> for bold.</p>
        <Field label="Layout">
          <select className="adm-select" value={b.align} onChange={e => set({ align: e.target.value })}><option value="justify">Justified</option><option value="left">Left</option><option value="center">Centre</option></select>
        </Field>
      </>
    );
    case 'button': return (
      <div className="adm-grid">
        <Field label="Button words"><Text b={b} set={set} k="text" max={40} /></Field>
        <Field label="Goes to" hint={LINK_HINT}><Text b={b} set={set} k="link" max={500} /></Field>
      </div>
    );
    case 'products': return <ProductFields b={b} set={set} products={products} say={say} />;
    default: return null;
  }
}

async function uploadOne(file) {
  const { files } = await api.upload([file]);
  if (!files?.[0]) throw new Error('The upload did not go through');
  return files[0].url.replace(/^\//, '');     // "uploads/..."
}

function PosterFields({ b, set, say }) {
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const upload = async file => {
    if (!file) return;
    setBusy(true);
    try { set({ image: await uploadOne(file) }); } catch (err) { say(err.message, true); }
    setBusy(false);
  };
  return (
    <>
      <div className="camp-poster">
        {b.image
          ? <img src={imageUrl(b.image)} alt="" />
          : <p className="adm-muted">No picture yet. Upload your poster: a wide or tall image, at least 1200 pixels wide looks sharp.</p>}
        <div className="adm-row">
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => input.current?.click()} disabled={busy}>{busy ? 'Uploading…' : b.image ? 'Change the picture' : 'Upload a picture'}</button>
          {b.image && <button type="button" className="adm-btn adm-btn--danger" onClick={() => set({ image: '' })}>Remove</button>}
          <input ref={input} type="file" name="poster" hidden accept="image/jpeg,image/png,image/webp" onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      </div>
      <div className="adm-grid">
        <Field label="Clicking it goes to" hint={LINK_HINT}><Text b={b} set={set} k="link" max={500} /></Field>
        <Field label="What the picture says" hint="shown when pictures are blocked"><Text b={b} set={set} k="alt" max={200} placeholder="Winter sale: up to 30% off" /></Field>
      </div>
    </>
  );
}

function ProductFields({ b, set, products, say }) {
  const bySlug = useMemo(() => new Map(products.map(p => [p.slug, p])), [products]);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = products.filter(p => p.published && p.images?.length && !b.slugs.includes(p.slug));
    return (t ? list.filter(p => p.title.toLowerCase().includes(t) || (p.sku || '').toLowerCase().includes(t)) : list).slice(0, 8);
  }, [q, products, b.slugs]);
  const setImage = (slug, image) => {
    const images = { ...b.images };
    if (image) images[slug] = image; else delete images[slug];
    set({ images });
  };
  const move = (i, by) => {
    const to = i + by;
    if (to < 0 || to >= b.slugs.length) return;
    const next = [...b.slugs];
    [next[i], next[to]] = [next[to], next[i]];
    set({ slugs: next });
  };
  return (
    <>
      <div className="adm-grid">
        <Field label="Heading over the products" hint="optional"><Text b={b} set={set} k="heading" max={100} /></Field>
        <Field label="Link words under each"><Text b={b} set={set} k="buttonText" max={30} /></Field>
      </div>
      <p className="adm-muted" style={{ marginBottom: 10 }}>Name and price come live from each product when the email goes out. Two products show side by side.</p>
      <ul className="camp-prods">
        {b.slugs.map((slug, i) => {
          const p = bySlug.get(slug);
          if (!p) return null;
          const own = p.images || [];
          const chosen = b.images?.[slug] || own[0];
          return (
            <li key={slug} className="camp-prod">
              <img className="camp-prod__main" src={imageUrl(chosen)} alt="" />
              <div className="camp-prod__info">
                <strong>{p.title}</strong>
                <div className="ring-photos">
                  {own.slice(0, 6).map(img => (
                    <button key={img} type="button" className={`ring-photo${chosen === img ? ' is-on' : ''}`} aria-pressed={chosen === img} title="Use this photo"
                            onClick={() => setImage(slug, img === own[0] ? '' : img)}><img src={imageUrl(img)} alt="" /></button>
                  ))}
                  {!own.includes(chosen) && <button type="button" className="ring-photo is-on" aria-pressed="true" title="Your uploaded photo"><img src={imageUrl(chosen)} alt="" /></button>}
                  <label className="ring-photo ring-photo--upload">+ Upload
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async e => {
                      const file = e.target.files?.[0]; e.target.value = '';
                      if (!file) return;
                      try { setImage(slug, await uploadOne(file)); } catch (err) { say(err.message, true); }
                    }} />
                  </label>
                </div>
              </div>
              <div className="camp-prod__tools">
                <button type="button" className="camp-icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move earlier">↑</button>
                <button type="button" className="camp-icon" onClick={() => move(i, 1)} disabled={i === b.slugs.length - 1} aria-label="Move later">↓</button>
                <button type="button" className="camp-icon camp-icon--bad" onClick={() => { setImage(slug, ''); set({ slugs: b.slugs.filter(s => s !== slug), images: Object.fromEntries(Object.entries(b.images || {}).filter(([k]) => k !== slug)) }); }} aria-label="Remove product">×</button>
              </div>
            </li>
          );
        })}
      </ul>
      {b.slugs.length >= 12 ? <p className="adm-muted">A block holds up to 12 products.</p> : (
        <div className="rail-pick">
          <input className="adm-input rail-pick__input" value={q} placeholder="Add a product: search by name or SKU…" aria-label="Search products to add"
                 onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
          {open && hits.length > 0 && (
            <ul className="rail-pick__list" role="listbox">
              {hits.map(p => (
                <li key={p.id}>
                  <button type="button" role="option" aria-selected="false" data-sku={p.sku} onMouseDown={e => e.preventDefault()}
                          onClick={() => { set({ slugs: [...b.slugs, p.slug] }); setQ(''); setOpen(false); }}>
                    {p.title} <span className="adm-muted">{p.sku}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
