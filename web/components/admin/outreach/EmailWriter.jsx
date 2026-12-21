'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '../../../lib/admin';
import { MailFrame, PlainMail } from './Designs';

/**
 * The email box on a business's page (Dec 2026), in three steps, so the sales
 * kit is used where the email is written:
 *
 *   1. how to start: the kit's own emails and the ready-made ones, already
 *      filled in for this business; the AI writing one; or a blank email;
 *   2. how it looks: plain text or one of the designs;
 *   3. the words, with the email beside them exactly as the business will
 *      see it, and Send.
 *
 * "Show me how" walks through the three steps; a short guide shows until it
 * is closed once.
 */

const GUIDE_KEY = 'tecbro.emailWriterGuide';
const DESIGN_ICON = { plain: 'Aa', letter: '✉', showcase: '▦', pricing: '$', spotlight: '★' };

/** a designed email shrunk to the width it has */
function FitFrame({ html, title }) {
  const ref = useRef(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <div ref={ref} className="ew-fit"><MailFrame html={html} scale={Math.min(1, w / 600)} height={4000} title={title} /></div>;
}

function Tip({ n, of, children, onBack, onNext, onDone }) {
  return (
    <div className="ew-tip" role="dialog" aria-label={`Step ${n} of ${of}`}>
      <p className="ew-tip__count">Step {n} of {of}</p>
      <p className="adm-justify">{children}</p>
      <div className="adm-row" style={{ gap: 8 }}>
        {n > 1 && <button type="button" className="adm-btn adm-btn--ghost" onClick={onBack}>Back</button>}
        {n < of
          ? <button type="button" className="adm-btn" onClick={onNext}>Next</button>
          : <button type="button" className="adm-btn" onClick={onDone}>Got it</button>}
        <button type="button" className="or-link or-link--quiet" onClick={onDone}>Close</button>
      </div>
    </div>
  );
}

export default function EmailWriter({ l, onSent, say }) {
  const [c, setC] = useState(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [design, setDesign] = useState('plain');
  const [picked, setPicked] = useState('');       // the start chosen: a template key, 'ai' or 'blank'
  const [loaded, setLoaded] = useState('');       // the text as the start gave it (to know if it was changed)
  const [more, setMore] = useState(false);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');
  const [tour, setTour] = useState(0);
  const [guide, setGuide] = useState(false);
  const refs = { 1: useRef(null), 2: useRef(null), 3: useRef(null), 4: useRef(null) };

  const first = (l.contact || '').split(/\s+/)[0];
  const who = first || l.company;
  const fresh = sig => `Hi ${first || 'there'},\n\n\n\n${sig}`;

  const load = useCallback(() => api.outreach.compose(l.id).then(r => {
    setC(r); setSubject(r.subject); setBody(fresh(r.signature)); setLoaded(fresh(r.signature));
    setDesign('plain'); setPicked('');
  }).catch(() => {}),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [l.id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { try { setGuide(!localStorage.getItem(GUIDE_KEY)); } catch { /* private window */ } }, []);

  /* the preview follows the words and the design, a moment after typing stops */
  useEffect(() => {
    if (!c?.from) return undefined;
    const t = setTimeout(() => {
      api.outreach.previewFor(l.id, { subject, body, design, base: window.location.origin }).then(setPreview).catch(() => {});
    }, 450);
    return () => clearTimeout(t);
  }, [c, l.id, subject, body, design]);

  useEffect(() => {
    if (tour) refs[tour].current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tour]);

  if (!c) return null;
  if (!c.from) return <p className="adm-muted cv-compose">To write to them from here, connect a mailbox in <Link href="/admin/outreach#settings">Outreach › Settings</Link>.</p>;

  const changed = body.trim() !== loaded.trim();
  const okToReplace = () => !changed || window.confirm('Replace what you have written with this email?');

  function use(s) {
    if (!okToReplace()) return;
    setPicked(s.key); setSubject(s.subject); setBody(s.body); setLoaded(s.body); setDesign(s.design || 'plain');
    say(`"${s.name}" is in the email below, filled in for ${l.company}. Change anything you like.`);
    if (tour === 1) setTour(2);
  }
  function blank() {
    if (!okToReplace()) return;
    setPicked('blank'); setSubject(c.subject); setBody(fresh(c.signature)); setLoaded(fresh(c.signature)); setDesign('plain');
  }
  async function aiWrite() {
    if (!okToReplace()) return;
    setBusy('ai');
    try {
      const r = await api.outreach.writeFor(l.id);
      setPicked('ai'); setSubject(c.emailed ? c.subject : r.subject); setBody(r.body); setLoaded(r.body); setDesign(r.design || 'letter');
      say(`The AI wrote an email for ${l.company}. Read it before you send it.`);
    } catch (err) { say(err.message, true); }
    finally { setBusy(''); }
  }
  async function send() {
    if (!window.confirm(`Send this email to ${l.email} now?`)) return;
    setBusy('send');
    try { await onSent(subject, body, design); say(`Sent to ${l.email}`); setPreview(null); await load(); }
    catch (err) { say(err.message, true); }
    finally { setBusy(''); }
  }
  function closeGuide() { setGuide(false); try { localStorage.setItem(GUIDE_KEY, '1'); } catch { /* fine */ } }
  function startTour() { closeGuide(); setTour(1); }

  /* what to suggest: opening emails until the first has gone, follow-ups after */
  const starts = c.starts || [];
  const opening = starts.filter(s => s.first);
  const follow = starts.filter(s => !s.first);
  const suggested = c.emailed ? follow : opening;
  const others = c.emailed ? opening : follow;
  const designs = c.designs || [];
  const designName = key => designs.find(d => d.key === key)?.label || 'Plain text';
  const empty = body.trim() === fresh(c.signature).trim();
  const tipProps = { of: 4, onBack: () => setTour(t => t - 1), onNext: () => setTour(t => t + 1), onDone: () => setTour(0) };

  const Card = s => (
    <button key={s.key} type="button" className={`ew-start${picked === s.key ? ' is-on' : ''}`} onClick={() => use(s)} aria-pressed={picked === s.key}>
      <span className="ew-start__name">{s.name}</span>
      <span className="ew-start__style">{s.style}</span>
      <span className="ew-start__design"><span aria-hidden="true">{DESIGN_ICON[s.design] || 'Aa'}</span> {designName(s.design)}</span>
    </button>
  );

  return (
    <div className="cv-compose ew">
      <div className="ew-head">
        <p className="adm-muted">
          New email from <b>{c.from}</b> to <b>{l.email}</b>
          {c.reply ? '. Their last email is quoted under yours.' : '. An unsubscribe line is added under it, as on every pitch.'}
        </p>
        <button type="button" className="adm-btn adm-btn--ghost ew-how" onClick={startTour}>Show me how</button>
      </div>

      {guide && (
        <div className="ew-guide">
          <b>Writing to {l.company} takes three steps:</b>
          <ol>
            <li><b>Choose an email to start from.</b> The sales kit&apos;s emails are here, already filled in with {who}&apos;s name, their trade and the right products.</li>
            <li><b>Choose how it looks:</b> plain text, or a design with your logo, product photos or the pricing table.</li>
            <li><b>Check the words and send.</b> The preview shows exactly what {who} will get.</li>
          </ol>
          <div className="adm-row" style={{ gap: 10 }}>
            <button type="button" className="adm-btn" onClick={startTour}>Walk me through it</button>
            <button type="button" className="or-link" onClick={closeGuide}>I know how, hide this</button>
          </div>
        </div>
      )}

      {/* 1 */}
      <section ref={refs[1]} className={`ew-step${tour === 1 ? ' is-tour' : ''}`} aria-labelledby="ew-h1">
        <h3 id="ew-h1"><span className="ew-num">1</span> Choose an email to start from</h3>
        {tour === 1 && <Tip n={1} {...tipProps}>Click any of these cards. The email appears in step 3 already written for {l.company}: {who}&apos;s name, the products their trade orders most, your volume pricing and your signature. {c.emailed ? 'You have emailed them before, so follow-ups are shown first.' : 'You have not emailed them yet, so emails that open a conversation are shown first.'}</Tip>}
        <p className="adm-muted ew-sub">{c.emailed ? 'You have emailed them before: follow-ups first.' : 'Not emailed yet: emails that open a conversation first.'}</p>
        <div className="ew-starts">
          {suggested.map(Card)}
          {c.ai && !c.emailed && (
            <button type="button" className={`ew-start ew-start--ai${picked === 'ai' ? ' is-on' : ''}`} onClick={aiWrite} disabled={busy === 'ai'}>
              <span className="ew-start__name">{busy === 'ai' ? 'Writing…' : '✨ Write it for me'}</span>
              <span className="ew-start__style">The AI writes a first email just for {l.company}, from the sales kit. Takes about 10 seconds.</span>
              <span className="ew-start__design"><span aria-hidden="true">✉</span> Personal letter</span>
            </button>
          )}
          <button type="button" className={`ew-start ew-start--blank${picked === 'blank' ? ' is-on' : ''}`} onClick={blank}>
            <span className="ew-start__name">Blank email</span>
            <span className="ew-start__style">Just &ldquo;Hi {first || 'there'},&rdquo; and your signature. Write it yourself.</span>
          </button>
        </div>
        {others.length > 0 && (
          <>
            <button type="button" className="or-link ew-more" aria-expanded={more} onClick={() => setMore(!more)}>
              {more ? 'Hide' : 'Show'} {others.length} {c.emailed ? 'emails that open a conversation' : 'follow-up emails'}
            </button>
            {more && <div className="ew-starts">{others.map(Card)}</div>}
          </>
        )}
      </section>

      {/* 2 */}
      <section ref={refs[2]} className={`ew-step${tour === 2 ? ' is-tour' : ''}`} aria-labelledby="ew-h2">
        <h3 id="ew-h2"><span className="ew-num">2</span> Choose how it looks</h3>
        {tour === 2 && <Tip n={2} {...tipProps}>Each email above comes with the look that suits it, and you can change it here. <b>Plain text</b> reaches the inbox most reliably, so it is best for a first email to someone who does not know you. The designs add your logo, the products as photo cards, or the volume pricing as a table: best once they know you.</Tip>}
        <div className="ew-designs" role="radiogroup" aria-label="How the email looks">
          {designs.map(d => (
            <button key={d.key} type="button" role="radio" aria-checked={design === d.key} className={`ew-design${design === d.key ? ' is-on' : ''}`}
              onClick={() => { setDesign(d.key); if (tour === 2) setTour(3); }} title={d.about}>
              <span className="ew-design__icon" aria-hidden="true">{DESIGN_ICON[d.key]}</span>
              <span className="ew-design__name">{d.label}</span>
              <span className="ew-design__best">{d.best}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 3 */}
      <section ref={refs[3]} className={`ew-step${tour === 3 ? ' is-tour' : ''}`} aria-labelledby="ew-h3">
        <h3 id="ew-h3"><span className="ew-num">3</span> Check the words, then send</h3>
        {tour === 3 && <Tip n={3} {...tipProps}>Change any words on the left. The right side shows the email exactly as {who} will see it in their inbox, and it updates as you type. Lines that start with &ldquo;•&rdquo; and a product name become photo cards in the designs.</Tip>}
        <div className="ew-work">
          <div className="ew-edit">
            <label className="adm-label" htmlFor="ew-subject">Subject</label>
            <input id="ew-subject" className="adm-input" value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject" />
            <label className="adm-label" htmlFor="ew-body" style={{ marginTop: 10 }}>Your email</label>
            <textarea id="ew-body" className="adm-textarea" rows={Math.min(26, Math.max(10, body.split('\n').length + 2))} value={body} onChange={e => setBody(e.target.value)} />
          </div>
          <div className="ew-preview" aria-live="polite">
            <p className="adm-label">What {l.company} will see <span className="adm-muted">· {designName(design)}</span></p>
            <div className="ew-inbox">
              <p><b>From:</b> {c.from}</p>
              <p><b>To:</b> {l.contact ? `${l.contact} <${l.email}>` : l.email}</p>
              <p><b>Subject:</b> {subject || <span className="adm-muted">(no subject yet)</span>}</p>
            </div>
            {preview
              ? (preview.html ? <FitFrame html={preview.html} title={`The email to ${l.company}`} /> : <PlainMail body={preview.body} footer={preview.footer} />)
              : <p className="adm-muted">Making the preview…</p>}
          </div>
        </div>
      </section>

      {/* send */}
      <div ref={refs[4]} className={`ew-send${tour === 4 ? ' is-tour' : ''}`}>
        {tour === 4 && <Tip n={4} {...tipProps}>Click Send. It goes at once from {c.from}, shows up in the conversation above, and {l.company}&apos;s reply comes back to this page (and to the Inbox). To send the same kind of email to many businesses at once, use &ldquo;Start automatic emails&rdquo; at the top instead.</Tip>}
        <button type="button" className="adm-btn" disabled={busy === 'send' || !subject.trim() || empty} onClick={send}>
          {busy === 'send' ? 'Sending…' : `${c.reply ? 'Send reply' : 'Send'} to ${l.email}`}
        </button>
        {(empty || !subject.trim()) && <span className="adm-muted">{!subject.trim() ? 'Add a subject first.' : 'Choose an email in step 1, or write your own.'}</span>}
      </div>
    </div>
  );
}
