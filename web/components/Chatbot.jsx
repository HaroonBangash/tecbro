'use client';

/**
 * The shop assistant: a button in the corner and the chat it opens.
 *
 * The answers come from /api/chat (server/src/assistant.js), which asks
 * Gemini with the shop's own catalogue and policies. The layout renders this
 * only while the server has a key and the `chat` content block is on.
 *
 * Two things the model never sees, so they are forms in the chat rather than
 * questions to it: an order lookup, which asks our order endpoint directly,
 * and a message to the team, which lands in the admin's Messages inbox with
 * the conversation attached.
 *
 * The conversation lives in sessionStorage, so it survives moving between
 * pages and a reload, and ends with the tab. Attachments go with the message
 * they were added to and are not kept.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import ShipmentCard from './ShipmentCard';
import { Money } from '../lib/currency';
import { imageUrl, price } from '../lib/format';
import { lockScroll, unlockScroll } from '../lib/scroll-lock';
import { useLang, useLocale, useT } from '../lib/i18n/client';
import { serverText, apiUrl } from '../lib/i18n/config';

const KEY = 'tecbro.chat.v1';
const MAX_TEXT = 1000;
const FILE_MAX = 5 * 1024 * 1024;
const PHOTO = ['image/jpeg', 'image/png', 'image/webp'];
const ACCEPT_ANY = [...PHOTO, 'application/pdf'].join(',');
const STEPS = ['pending', 'processing', 'shipped', 'delivered'];

let ids = 0;
const nextId = () => `${Date.now().toString(36)}-${++ids}`;
/* lib/format's formatDate, in the page's language */
const formatDate = (iso, locale) =>
  new Date(iso.replace(' ', 'T') + (iso.endsWith('Z') ? '' : 'Z'))
    .toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });

function readStored() {
  try {
    const list = JSON.parse(sessionStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter(m => m && typeof m.text === 'string').slice(-40) : [];
  } catch { return []; }
}
function writeStored(list) {
  // photos' preview addresses die with the page, so only their names are kept
  const plain = list.slice(-40).map(({ files, ...m }) => (files ? { ...m, files: files.map(f => ({ name: f.name, kind: f.kind })) } : m));
  try { sessionStorage.setItem(KEY, JSON.stringify(plain)); } catch { /* private mode */ }
}

/* --------------------------------------------------------------- the text
   A small part of Markdown -- paragraphs, "- " lists, **bold** and links --
   turned into elements, never into HTML, so nothing in a reply can run. The
   server has already checked that every link goes somewhere real. */
function inline(text, onNav, key = 'i') {
  const out = [];
  const re = /\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*([^*\n]+)\*\*/g;
  let last = 0, m, n = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[3]) out.push(<strong key={`${key}b${n++}`}>{m[3]}</strong>);
    else if (m[2].startsWith('/')) out.push(<Link key={`${key}l${n++}`} href={m[2]} onClick={onNav}>{m[1]}</Link>);
    else if (/^(mailto|tel):/.test(m[2])) out.push(<a key={`${key}l${n++}`} href={m[2]}>{m[1]}</a>);
    else out.push(m[1]);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function Rich({ text, onNav }) {
  const blocks = [];
  let list = null;
  text.split('\n').forEach((raw, i) => {
    const line = raw.trimEnd();
    const item = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (item) {
      if (!list) { list = { ordered: /^\s*\d/.test(line), items: [] }; blocks.push(list); }
      list.items.push(item[1]);
      return;
    }
    list = null;
    if (!line.trim()) { blocks.push(null); return; }
    const prev = blocks[blocks.length - 1];
    if (prev && prev.para) prev.para.push(line);
    else blocks.push({ para: [line] });
  });
  return blocks.filter(Boolean).map((b, i) => {
    if (b.para) {
      return <p key={i}>{b.para.flatMap((l, j) => (j ? [<br key={`br${j}`} />, ...inline(l, onNav, `${i}.${j}`)] : inline(l, onNav, `${i}.${j}`)))}</p>;
    }
    const Tag = b.ordered ? 'ol' : 'ul';
    return <Tag key={i}>{b.items.map((t, j) => <li key={j}>{inline(t, onNav, `${i}-${j}`)}</li>)}</Tag>;
  });
}

/* --------------------------------------------------------- product cards */
function Cards({ products, onNav }) {
  const t = useT();
  return (
    <ul className="chat__cards">
      {products.map(p => (
        <li key={p.slug}>
          <Link href={`/product/${p.slug}`} onClick={onNav} className="chat__card">
            <span className="chat__cardimg">
              <Image src={imageUrl(p.image)} alt="" width={64} height={64} sizes="64px" />
            </span>
            <span className="chat__cardtext">
              <b>{p.title}</b>
              <span className="chat__cardprice">
                {p.salePercent ? (
                  <><s><Money usd={p.minPrice} /></s> <Money usd={p.saleMinPrice} /> <em>−{p.salePercent}%</em></>
                ) : <>{t('from')} <Money usd={p.minPrice} /></>}
                {!p.inStock && <em className="chat__soldout">{t('Sold out')}</em>}
              </span>
            </span>
            <Icon name="chevron" size={16} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ----------------------------------------------- the order lookup, in chat */
function OrderLookup() {
  const t = useT();
  const locale = useLocale();
  const [ref, setRef] = useState('');
  const [email, setEmail] = useState('');
  const [state, setState] = useState({ busy: false, error: '', order: null });

  async function submit(e) {
    e.preventDefault();
    setState({ busy: true, error: '', order: null });
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(ref.trim())}?email=${encodeURIComponent(email.trim())}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(serverText(t, data.error) || t('We could not find that order.'));
      setState({ busy: false, error: '', order: data });
    } catch (err) {
      setState({ busy: false, error: err.message, order: null });
    }
  }

  const { order } = state;
  if (order) {
    const step = STEPS.indexOf(order.status);
    const count = (order.items || []).reduce((n, i) => n + (Number(i.quantity) || 1), 0);
    return (
      <div className="chat__box chat__order">
        <p className="chat__boxhead">{t('Order {reference}', { reference: order.reference })}</p>
        {order.status === 'cancelled' ? <p><strong>{t('Cancelled.')}</strong></p> : (
          <ol className="chat__steps" aria-label={t('Order progress')}>
            {STEPS.map((s, i) => (
              <li key={s} className={i <= step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>{t(s)}</li>
            ))}
          </ol>
        )}
        <p>{count === 1
          ? t('Placed {date} · 1 item · {total}', { date: formatDate(order.placedAt, locale), total: price(order.total) })
          : t('Placed {date} · {count} items · {total}', { date: formatDate(order.placedAt, locale), count, total: price(order.total) })}</p>
        {order.shipment && order.status !== 'cancelled'
          ? <ShipmentCard shipment={order.shipment} status={order.status} compact />
          : <p className="chat__fine">{t('Once it ships, the tracking number comes to {email} by email.', { email: order.email })}</p>}
      </div>
    );
  }
  return (
    <form className="chat__box" onSubmit={submit}>
      <p className="chat__boxhead">{t('Check an order')}</p>
      <p className="chat__fine">{t('This goes straight to our order system, not to the AI.')}</p>
      <label><span>{t('Order reference')}</span>
        <input value={ref} onChange={e => setRef(e.target.value)} required placeholder="TB…" autoComplete="off" maxLength={40} />
      </label>
      <label><span>{t('Email used for the order')}</span>
        <input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" maxLength={160} />
      </label>
      {state.error && <p className="chat__err" role="alert">{state.error}</p>}
      <button type="submit" className="chat__boxbtn" disabled={state.busy}>{state.busy ? t('Looking…') : t('Find my order')}</button>
    </form>
  );
}

/* ------------------------------------------- a message to the team, in chat */
function ContactTeam({ topic, transcript, lastQuestion }) {
  const t = useT();
  const [v, setV] = useState({ name: '', email: '', body: lastQuestion || '' });
  const [state, setState] = useState({ busy: false, error: '', done: false });
  const set = (k, x) => setV(o => ({ ...o, [k]: x }));

  async function submit(e) {
    e.preventDefault();
    setState({ busy: true, error: '', done: false });
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: v.name, email: v.email,
          subject: `Chat${topic ? `: ${topic}` : ''}`.slice(0, 200),
          body: `${v.body}\n\n--- The conversation with the assistant ---\n${transcript()}`.slice(0, 5000),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(serverText(t, data.error) || t('That did not send. Try again.'));
      setState({ busy: false, error: '', done: true });
    } catch (err) {
      setState({ busy: false, error: err.message, done: false });
    }
  }

  if (state.done) {
    return <div className="chat__box"><p><strong>{t('Sent.')}</strong> {t('The team will reply to {email}, usually the same business day.', { email: v.email })}</p></div>;
  }
  return (
    <form className="chat__box" onSubmit={submit}>
      <p className="chat__boxhead">{t('Message the team')}</p>
      <label><span>{t('Your name')}</span>
        <input value={v.name} onChange={e => set('name', e.target.value)} required autoComplete="name" maxLength={120} />
      </label>
      <label><span>{t('Your email')}</span>
        <input type="email" value={v.email} onChange={e => set('email', e.target.value)} required autoComplete="email" maxLength={160} />
      </label>
      <label><span>{t('Message')}</span>
        <textarea rows={3} value={v.body} onChange={e => set('body', e.target.value)} required maxLength={2000} />
      </label>
      <p className="chat__fine">{t('This conversation is sent with it, so you do not have to repeat yourself.')}</p>
      {state.error && <p className="chat__err" role="alert">{state.error}</p>}
      <button type="submit" className="chat__boxbtn" disabled={state.busy}>{state.busy ? t('Sending…') : t('Send to the team')}</button>
    </form>
  );
}

/* --------------------------------------------------------------- the box
   The prompt box: it grows with what is typed, Enter sends and Shift+Enter
   starts a new line; photos and a PDF can be chosen, dropped or pasted, show
   as thumbnails, and each can be taken off before sending. */
function Composer({ busy, onSend, inputRef, dragging }) {
  const t = useT();
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [problem, setProblem] = useState('');
  const anyRef = useRef(null);
  const photoRef = useRef(null);

  // the previews' addresses are freed when a file is taken off or sent
  const filesRef = useRef(files);
  filesRef.current = files;
  useEffect(() => () => filesRef.current.forEach(f => f.url && URL.revokeObjectURL(f.url)), []);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [text, inputRef]);

  const add = useCallback(list => {
    setProblem('');
    setFiles(current => {
      const next = [...current];
      for (const file of list) {
        const kind = PHOTO.includes(file.type) ? 'photo' : file.type === 'application/pdf' ? 'pdf' : null;
        if (!kind) { setProblem(t('Photos (JPG, PNG or WebP) or a PDF only.')); continue; }
        if (file.size > FILE_MAX) { setProblem(t('{name} is over 5MB.', { name: file.name })); continue; }
        if (next.length >= 3) { setProblem(t('Three files at most.')); break; }
        if (kind === 'pdf' && next.some(f => f.kind === 'pdf')) { setProblem(t('One PDF at a time.')); continue; }
        next.push({ id: nextId(), file, kind, name: file.name, url: kind === 'photo' ? URL.createObjectURL(file) : '' });
      }
      return next;
    });
  }, [t]);

  // what the panel hears dropped arrives here
  useEffect(() => {
    const onDrop = e => add([...e.detail]);
    window.addEventListener('tecbro-chat-drop', onDrop);
    return () => window.removeEventListener('tecbro-chat-drop', onDrop);
  }, [add]);

  const remove = id => setFiles(list => {
    const gone = list.find(f => f.id === id);
    if (gone?.url) URL.revokeObjectURL(gone.url);
    return list.filter(f => f.id !== id);
  });

  const ready = !busy && text.trim().length > 0;
  function send() {
    if (!ready) {
      if (!busy && files.length && !text.trim()) setProblem(t('Add a line about what to look at.'));
      return;
    }
    onSend(text.trim(), files);
    setText(''); setFiles([]); setProblem('');
  }

  return (
    <div className={`chat__composer${dragging ? ' is-drop' : ''}`}>
      {dragging && <div className="chat__dropzone" aria-hidden="true"><Icon name="clip" size={18} /> {t('Drop photos or a PDF')}</div>}
      {files.length > 0 && (
        <ul className="chat__files" aria-label={t('Attached')}>
          {files.map(f => (
            <li key={f.id} className={`chat__file chat__file--${f.kind}`}>
              {f.kind === 'photo'
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={f.url} alt={f.name} />
                : <span className="chat__pdf"><Icon name="file" size={18} /><span>{f.name}</span></span>}
              <button type="button" onClick={() => remove(f.id)} aria-label={t('Remove {name}', { name: f.name })}><Icon name="close" size={12} stroke={2.4} /></button>
            </li>
          ))}
        </ul>
      )}
      <textarea
        ref={inputRef}
        className="chat__input"
        rows={1}
        value={text}
        maxLength={MAX_TEXT}
        placeholder={t('Ask about gear, sizing or an order…')}
        aria-label={t('Your message')}
        data-lenis-prevent
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
        }}
        onPaste={e => {
          const pasted = [...(e.clipboardData?.files || [])];
          if (pasted.length) { e.preventDefault(); add(pasted); }
        }}
      />
      <div className="chat__tools">
        <button type="button" className="chat__tool" onClick={() => anyRef.current?.click()} aria-label={t('Attach a photo or PDF')} title={t('Attach a photo or PDF')}>
          <Icon name="clip" size={18} />
        </button>
        <button type="button" className="chat__tool" onClick={() => photoRef.current?.click()} aria-label={t('Add a photo')} title={t('Add a photo')}>
          <Icon name="image" size={18} />
        </button>
        <input ref={anyRef} type="file" accept={ACCEPT_ANY} multiple hidden onChange={e => { add([...e.target.files]); e.target.value = ''; }} />
        <input ref={photoRef} type="file" accept={PHOTO.join(',')} multiple hidden onChange={e => { add([...e.target.files]); e.target.value = ''; }} />
        {problem && <span className="chat__problem" role="alert">{problem}</span>}
        <button type="button" className="chat__send" onClick={send} disabled={!ready} aria-label={t('Send')}>
          <Icon name="up" size={18} stroke={2.2} />
        </button>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- the whole */
export default function Chatbot({ settings }) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [phone, setPhone] = useState(false);
  const listRef = useRef(null);
  const [built, setBuilt] = useState(false);
  if (open && !built) setBuilt(true);
  const inputRef = useRef(null);
  const launchRef = useRef(null);
  const depth = useRef(0);

  useEffect(() => { setMessages(readStored()); }, []);
  useEffect(() => { writeStored(messages); }, [messages]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const on = () => setPhone(mq.matches);
    on(); mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // a phone's chat covers the page, so the page behind it stays put
  useEffect(() => {
    if (!open || !phone) return undefined;
    lockScroll();
    return unlockScroll;
  }, [open, phone]);

  useEffect(() => {
    if (!open) return undefined;
    if (!phone) inputRef.current?.focus({ preventScroll: true });
    const onKey = e => { if (e.key === 'Escape') { setOpen(false); launchRef.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, phone]);

  // the newest message in view
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: messages.length > 1 ? 'smooth' : 'auto' });
  }, [messages, busy, open]);

  // a link in the chat closes it on a phone, where it would hide the page
  const onNav = useCallback(() => { if (phone) setOpen(false); }, [phone]);

  const transcript = useCallback(() => messages.filter(m => !m.local)
    .map(m => `${m.role === 'user' ? 'Customer' : 'Assistant'}: ${m.text}`).slice(-14).join('\n\n'), [messages]);

  async function send(text, files = []) {
    const mine = { id: nextId(), role: 'user', text, files: files.map(f => ({ name: f.name, kind: f.kind, url: f.url })) };
    const history = [...messages, mine];
    setMessages(history);
    setBusy(true);
    const body = new FormData();
    body.append('messages', JSON.stringify(history.filter(m => !m.local).map((m, i, all) => ({
      role: m.role,
      // earlier attachments are not sent again, so the model is told they were there
      text: m.files?.length && i < all.length - 1 ? `${m.text}\n[attached earlier: ${m.files.map(f => f.name).join(', ')}]` : m.text,
    }))));
    files.forEach(f => body.append('files', f.file, f.name));
    body.append('lang', lang);   // so a Spanish page's chat answers in Spanish
    let reply;
    try {
      const res = await fetch(apiUrl('/api/chat', lang), { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      reply = res.ok
        ? { role: 'model', text: data.reply || '', products: data.products || [], actions: data.actions || [] }
        // the model did not write this, so it is not sent back to it as if it had
        : { role: 'model', local: true, text: serverText(t, data.reply || data.error) || t('That did not go through. Try again.'), actions: data.actions || [] };
    } catch {
      reply = { role: 'model', local: true, text: t('I could not reach the shop just now. Check your connection and try again.') };
    }
    setMessages(list => [...list, { id: nextId(), ...reply }]);
    setBusy(false);
  }

  function restart() {
    setMessages([]);
    inputRef.current?.focus();
  }

  /* dropping files anywhere on the open chat; counted, because dragging over
     each child fires its own enter and leave */
  const drag = {
    onDragEnter: e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); depth.current++; setDragging(true); } },
    onDragOver: e => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); },
    onDragLeave: () => { depth.current = Math.max(0, depth.current - 1); if (!depth.current) setDragging(false); },
    onDrop: e => {
      e.preventDefault(); depth.current = 0; setDragging(false);
      if (e.dataTransfer.files?.length) window.dispatchEvent(new CustomEvent('tecbro-chat-drop', { detail: e.dataTransfer.files }));
    },
  };

  const lastQuestion = [...messages].reverse().find(m => m.role === 'user')?.text || '';
  const fresh = messages.length === 0;

  return (
    <>
      <button
        ref={launchRef}
        type="button"
        className={`chat__launch${open ? ' is-open' : ''}`}
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-controls="tecbro-chat"
        aria-label={open ? t('Close the chat') : t('Chat with the {title}', { title: settings.title })}
      >
        <Icon name={open ? 'close' : 'chat'} size={24} />
      </button>

      <section
        id="tecbro-chat"
        className={`chat${open ? ' is-open' : ''}`}
        role="dialog"
        aria-modal={phone ? 'true' : undefined}
        aria-label={settings.title}
        hidden={!open}
        {...drag}
      >
        {/* built the first time the chat is opened, then kept (so a message
            half typed survives closing it): unopened, it was 37 elements on
            every page for nothing (speed) */}
        {built && <>
        <header className="chat__head">
          <span className="chat__avatar" aria-hidden="true">
            <Image src="/img/brand/tecbro-mark-180.png" alt="" width={52} height={52} loading="eager" />
          </span>
          <div className="chat__who">
            <h2>{settings.title}</h2>
            <p><i aria-hidden="true" /> {t('AI assistant · answers in seconds')}</p>
          </div>
          {!fresh && (
            <button type="button" className="chat__icon" onClick={restart} aria-label={t('Start a new chat')} title={t('New chat')}>
              <Icon name="restart" size={18} />
            </button>
          )}
          <button type="button" className="chat__icon" onClick={() => { setOpen(false); launchRef.current?.focus(); }} aria-label={t('Close the chat')}>
            <Icon name="close" size={18} />
          </button>
        </header>

        <div className="chat__list" ref={listRef} role="log" aria-live="polite" data-lenis-prevent data-clarity-mask="true">
          <div className="chat__msg chat__msg--model">
            <div className="chat__bubble"><p>{settings.greeting}</p></div>
          </div>
          {fresh && settings.suggestions.length > 0 && (
            <div className="chat__chips">
              {settings.suggestions.map(s => (
                <button key={s} type="button" onClick={() => send(s)} disabled={busy}>{s}</button>
              ))}
            </div>
          )}

          {messages.map(m => (
            <div key={m.id} className={`chat__msg chat__msg--${m.role}`}>
              {m.role === 'user' ? (
                <div className="chat__bubble">
                  {m.files?.length > 0 && (
                    <ul className="chat__sent">
                      {m.files.map((f, i) => (
                        <li key={i}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {f.url ? <img src={f.url} alt={f.name} /> : <span><Icon name={f.kind === 'pdf' ? 'file' : 'image'} size={14} /> {f.name}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p>{m.text}</p>
                </div>
              ) : (
                <>
                  {m.text && <div className="chat__bubble"><Rich text={m.text} onNav={onNav} /></div>}
                  {m.products?.length > 0 && <Cards products={m.products} onNav={onNav} />}
                  {m.actions?.map(a => (a.type === 'order'
                    ? <OrderLookup key="order" />
                    : a.type === 'contact'
                      ? <ContactTeam key="contact" topic={a.topic} transcript={transcript} lastQuestion={lastQuestion} />
                      : null))}
                </>
              )}
            </div>
          ))}

          {busy && (
            <div className="chat__msg chat__msg--model">
              <div className="chat__bubble chat__typing" aria-label={t('The assistant is writing')}><span /><span /><span /></div>
            </div>
          )}
        </div>

        <div className="chat__foot">
          <Composer busy={busy} onSend={send} inputRef={inputRef} dragging={dragging} />
          <p className="chat__note">
            {settings.note} <Link href="/privacy-policy" onClick={onNav}>{t('Privacy')}</Link>
          </p>
        </div>
        </>}
      </section>
    </>
  );
}
