'use client';

import { useEffect, useState } from 'react';
import { api } from '../../../lib/admin';
import { copy } from './shared';
import { DesignGallery, MailFrame, PlainMail } from './Designs';

/**
 * The sales kit: what Tecbro says to businesses. The pitch and the volume
 * pricing, the emails of the sequence, a playbook per trade (what to open
 * with, what matters to them, which products to suggest), and the phone
 * script and answers to objections for calls.
 */

function Section({ title, intro, children, open: start = false }) {
  const [open, setOpen] = useState(start);
  return (
    <div className="adm-panel">
      <button type="button" className="or-acc" aria-expanded={open} onClick={() => setOpen(!open)}>
        <h2>{title}</h2><span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      {intro && <p className="adm-muted" style={{ margin: '4px 0 0' }}>{intro}</p>}
      {open && <div style={{ marginTop: 16 }}>{children}</div>}
    </div>
  );
}

function CopyButton({ text, say }) {
  return <button type="button" className="adm-btn adm-btn--ghost" onClick={async () => say(await copy(text) ? 'Copied' : 'Could not copy', false)}>Copy</button>;
}

function Preview({ kit, step, industries, say }) {
  const [industry, setIndustry] = useState(industries[0]?.key || 'general');
  const [p, setP] = useState(null);
  async function show() {
    try { setP(await api.outreach.preview({ kit, step, industry, base: window.location.origin })); } catch (err) { say(err.message, true); }
  }
  return (
    <div className="or-preview">
      <div className="adm-row">
        <select className="adm-select or-narrow" value={industry} onChange={e => { setIndustry(e.target.value); setP(null); }} aria-label="Trade for the preview">
          {industries.map(i => <option key={i.key} value={i.key}>{i.label}</option>)}
        </select>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={show}>{p ? 'Refresh preview' : 'Preview'}</button>
        {p && <button type="button" className="or-link" onClick={() => setP(null)}>Hide</button>}
      </div>
      {p && (
        <div className="or-mail">
          <p><b>To:</b> Alex Rivera, {p.business} (a sample business)</p>
          <p><b>Subject:</b> {p.subject}</p>
          {p.html ? <MailFrame html={p.html} title="Email preview" /> : <PlainMail body={p.body} footer={p.footer} />}
        </div>
      )}
    </div>
  );
}

export default function Kit({ say }) {
  const [kit, setKit] = useState(null);
  const [meta, setMeta] = useState(null);
  const [products, setProducts] = useState([]);
  const [library, setLibrary] = useState({ designs: [], templates: [] });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.outreach.kit().then(d => { setKit(d.kit); setMeta(d); }).catch(err => say(err.message, true));
    api.outreach.library().then(setLibrary).catch(() => {});
    api.products().then(list => setProducts((Array.isArray(list) ? list : list.items || []).map(p => ({ slug: p.slug, title: p.title || p.name })))).catch(() => {});
  }, [say]);

  if (!kit) return <p className="adm-muted">Loading…</p>;

  const set = (k, v) => { setKit(x => ({ ...x, [k]: v })); setDirty(true); };
  const setIn = (k, i, patch) => set(k, kit[k].map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const removeAt = (k, i) => set(k, kit[k].filter((_, j) => j !== i));

  async function save() {
    setBusy(true);
    try { const d = await api.outreach.saveKit(kit); setKit(d.kit); setDirty(false); say('Sales kit saved'); }
    catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }
  async function reset() {
    if (!window.confirm('Put the whole sales kit back to how it started? Your changes to it are lost.')) return;
    try { const d = await api.outreach.resetKit(); setKit(d.kit); setDirty(false); say('Back to the original kit'); }
    catch (err) { say(err.message, true); }
  }

  const fields = meta.fields;
  /* a ready-made email (kit.js TEMPLATES) into email i: its words and its design */
  function loadTemplate(i, key) {
    const t = library.templates.find(x => x.key === key);
    if (!t) return;
    const cur = kit.sequence[i];
    if (cur.body.trim() && !window.confirm(`Replace the words of this email with "${t.name}"? Save the kit afterwards to keep it.`)) return;
    setIn('sequence', i, { subject: i === 0 ? (t.subject || cur.subject) : (t.first ? cur.subject : t.subject), body: t.body, design: t.design });
    say(`"${t.name}" loaded. Check it, then save the kit.`);
  }
  const industries = kit.industries.map(i => ({ key: i.key, label: i.label }));

  return (
    <>
      <div className="ew-guide adm-justify">
        <b>To send one of these emails to a business:</b> open the business in <a href="#leads">Businesses</a> and click
        <b> ✉ Write an email</b>. Every email of this kit and every ready-made email is there as a card, already filled in
        for that business, with its design and a preview of exactly what they will get. What you save here shows up there.
      </div>
      <p className="adm-muted" style={{ marginBottom: 14 }}>
        Everything here is written and ready to use. The only thing to fill in is <b>Volume pricing</b>; open the other
        sections only to read or change them.
      </p>
      <div className={`or-savebar${dirty ? ' is-dirty' : ''}`}>
        <span>{dirty ? 'You have unsaved changes.' : 'Everything here is used in the emails and on calls.'}</span>
        <div className="adm-row">
          <button type="button" className="adm-btn" disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : 'Save the kit'}</button>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={reset}>Reset to the original</button>
        </div>
      </div>

      <Section title="The pitch" intro="Who Tecbro is and why a business should buy from you, in one line and in thirty seconds.">
        <div className="adm-field">
          <label className="adm-label" htmlFor="k-one">One line</label>
          <input id="k-one" className="adm-input" value={kit.oneLiner} onChange={e => set('oneLiner', e.target.value)} />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="k-el">Thirty-second pitch (calls, and what the AI is told about Tecbro)</label>
          <textarea id="k-el" className="adm-textarea" rows={5} value={kit.elevator} onChange={e => set('elevator', e.target.value)} />
          <div style={{ marginTop: 6 }}><CopyButton text={kit.elevator} say={say} /></div>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="k-vp">Why Tecbro, one reason a line</label>
          <textarea id="k-vp" className="adm-textarea" rows={7} value={kit.valueProps.join('\n')}
            onChange={e => set('valueProps', e.target.value.split('\n'))} />
          <p className="adm-muted" style={{ marginTop: 5 }}>Only what is true and you can stand behind: the AI uses these and nothing else.</p>
        </div>
      </Section>

      <Section title="Volume pricing" open
        intro="The discount for each quantity. Leave a discount empty until you have decided it; while all are empty, emails say “volume pricing on request”.">
        <table className="adm-table" style={{ maxWidth: 520 }}>
          <thead><tr><th>From (units)</th><th>Discount %</th><th></th></tr></thead>
          <tbody>
            {kit.pricing.map((t, i) => (
              <tr key={i}>
                <td><input className="adm-input" type="number" min="1" value={t.min} aria-label="From units" onChange={e => setIn('pricing', i, { min: e.target.value })} /></td>
                <td><input className="adm-input" type="number" min="0" max="90" step="0.5" value={t.discount ?? ''} placeholder="not set" aria-label="Discount percent"
                  onChange={e => setIn('pricing', i, { discount: e.target.value === '' ? null : e.target.value })} /></td>
                <td><button type="button" className="adm-btn adm-btn--danger" onClick={() => removeAt('pricing', i)}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="adm-row" style={{ margin: '10px 0 14px' }}>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => set('pricing', [...kit.pricing, { min: (Number(kit.pricing.at(-1)?.min) || 0) * 2 || 10, discount: null }])}>Add a level</button>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="k-pn">Note on pricing (for you and on calls)</label>
          <input id="k-pn" className="adm-input" value={kit.pricingNote} onChange={e => set('pricingNote', e.target.value)} />
        </div>
      </Section>

      <Section title={`The emails (${kit.sequence.length}: on days ${kit.sequence.reduce((a, e, i) => [...a, (a[i - 1] || 0) + (i ? Number(e.delayDays) || 0 : 0)], []).join(', ')})`}
        intro="The first email and the follow-ups. Each follow-up goes the set number of days after the one before, in the same thread, and only while the business has not replied.">
        <div className="od-intro">
          <h3>Designs: how each email looks</h3>
          <p className="adm-muted adm-justify">
            Every email of the sequence can go out as plain text or in one of the designed layouts below. The words stay
            the ones written here: the design shows the products as photo cards, the volume pricing as a table, and your
            signature as a card with the logo. Plain text is still the safest for a <b>first</b> email to someone who does
            not know us; the designs suit follow-ups and warm leads.
          </p>
          <DesignGallery kit={kit} industries={industries} designsMeta={library.designs} say={say}
                         onUse={(step, design) => setIn('sequence', step - 1, { design })} />
        </div>
        <details className="or-fields">
          <summary>Fill-ins you can use, like {'{{first_name}}'}</summary>
          <ul>{fields.map(f => <li key={f.key}><code>{`{{${f.key}}}`}</code> {f.about}</li>)}</ul>
        </details>
        {kit.sequence.map((s, i) => (
          <div key={i} className="or-step">
            <div className="adm-row" style={{ justifyContent: 'space-between' }}>
              <h3>{i === 0 ? 'First email' : `Follow-up ${i}`}</h3>
              {i > 0 && kit.sequence.length > 1 && <button type="button" className="adm-btn adm-btn--danger" onClick={() => removeAt('sequence', i)}>Remove</button>}
            </div>
            <div className="adm-grid">
              {i > 0 && (
                <div className="adm-field">
                  <label className="adm-label" htmlFor={`k-d${i}`}>Days after the previous email</label>
                  <input id={`k-d${i}`} className="adm-input" type="number" min="1" max="90" value={s.delayDays} onChange={e => setIn('sequence', i, { delayDays: e.target.value })} />
                </div>
              )}
              <div className="adm-field" style={{ gridColumn: i > 0 ? 'span 2' : '1 / -1' }}>
                <label className="adm-label" htmlFor={`k-s${i}`}>Subject{i > 0 ? ' (empty: a reply in the same thread, “Re: …”)' : ''}</label>
                <input id={`k-s${i}`} className="adm-input" value={s.subject} onChange={e => setIn('sequence', i, { subject: e.target.value })} />
              </div>
            </div>
            <div className="adm-grid">
              <div className="adm-field">
                <label className="adm-label" htmlFor={`k-g${i}`}>Design</label>
                <select id={`k-g${i}`} className="adm-select" value={s.design || 'plain'} onChange={e => setIn('sequence', i, { design: e.target.value })}>
                  {(library.designs.length ? library.designs : [{ key: 'plain', label: 'Plain text' }]).map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
                </select>
              </div>
              {library.templates.length > 0 && (
                <div className="adm-field" style={{ gridColumn: 'span 2' }}>
                  <label className="adm-label" htmlFor={`k-t${i}`}>Load a ready-made email</label>
                  <select id={`k-t${i}`} className="adm-select" value="" onChange={e => loadTemplate(i, e.target.value)}>
                    <option value="">Choose one…</option>
                    <optgroup label="To open a conversation">
                      {library.templates.filter(t => t.first).map(t => <option key={t.key} value={t.key}>{t.name}: {t.style}</option>)}
                    </optgroup>
                    <optgroup label="Follow-ups (same thread)">
                      {library.templates.filter(t => !t.first).map(t => <option key={t.key} value={t.key}>{t.name}: {t.style}</option>)}
                    </optgroup>
                  </select>
                </div>
              )}
            </div>
            <textarea className="adm-textarea or-body" rows={Math.min(20, s.body.split('\n').length + 2)} value={s.body}
              aria-label={`Text of ${i === 0 ? 'the first email' : `follow-up ${i}`}`} onChange={e => setIn('sequence', i, { body: e.target.value })} />
            <Preview kit={kit} step={i + 1} industries={industries} say={say} />
          </div>
        ))}
        {kit.sequence.length < 8 && (
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => set('sequence', [...kit.sequence, { delayDays: 7, subject: '', body: 'Hi {{first_name}},\n\n\n\n{{signature}}' }])}>Add a follow-up</button>
        )}
        <p className="adm-muted" style={{ marginTop: 12 }}>
          With the AI on, it writes each business&apos;s <b>first</b> email itself, using the first email above as its guide;
          follow-ups always use the text here. Your address and an unsubscribe link are added under every email.
        </p>
      </Section>

      <Section title={`Trades (${kit.industries.length})`}
        intro="A playbook per kind of business: the first line of the email, what matters to them, and the products to suggest. Imported businesses are matched to a trade by their industry; the rest use “Other businesses”.">
        {kit.industries.map((ind, i) => (
          <details key={i} className="or-trade">
            <summary><b>{ind.label}</b> <span className="adm-muted">· {ind.products.length} products</span></summary>
            <div className="adm-grid">
              <div className="adm-field">
                <label className="adm-label">Name</label>
                <input className="adm-input" value={ind.label} onChange={e => setIn('industries', i, { label: e.target.value })} disabled={ind.key === 'general'} />
              </div>
              <div className="adm-field">
                <label className="adm-label">In a sentence (“for … teams”)</label>
                <input className="adm-input" value={ind.short} onChange={e => setIn('industries', i, { short: e.target.value })} />
              </div>
            </div>
            <div className="adm-field">
              <label className="adm-label">Opening line ({'{{opener}}'})</label>
              <textarea className="adm-textarea" rows={2} value={ind.opener} onChange={e => setIn('industries', i, { opener: e.target.value })} />
            </div>
            <div className="adm-field">
              <label className="adm-label">What matters to them ({'{{pain}}'})</label>
              <textarea className="adm-textarea" rows={3} value={ind.pain} onChange={e => setIn('industries', i, { pain: e.target.value })} />
            </div>
            <div className="adm-field">
              <label className="adm-label">Products to suggest (up to 6, in this order)</label>
              <div className="or-products">
                {products.map(p => {
                  const on = ind.products.includes(p.slug);
                  return (
                    <label key={p.slug} className={on ? 'is-on' : ''}>
                      <input type="checkbox" checked={on} disabled={!on && ind.products.length >= 6}
                        onChange={() => setIn('industries', i, { products: on ? ind.products.filter(s => s !== p.slug) : [...ind.products, p.slug] })} />
                      {p.title}
                    </label>
                  );
                })}
              </div>
            </div>
            {ind.key !== 'general' && (
              <button type="button" className="adm-btn adm-btn--danger" onClick={() => window.confirm(`Remove the trade “${ind.label}”? Its businesses will use “Other businesses”.`) && removeAt('industries', i)}>Remove this trade</button>
            )}
          </details>
        ))}
        <button type="button" className="adm-btn adm-btn--ghost" style={{ marginTop: 12 }}
          onClick={() => set('industries', [...kit.industries.filter(x => x.key !== 'general'), { key: `trade-${Date.now() % 100000}`, label: 'New trade', short: 'new trade', opener: '', pain: '', products: [] }, ...kit.industries.filter(x => x.key === 'general')])}>
          Add a trade
        </button>
      </Section>

      <Section title="Phone script" intro="For calling a business, or following up an email by phone.">
        <textarea className="adm-textarea" rows={22} value={kit.callScript} onChange={e => set('callScript', e.target.value)} aria-label="Phone script" />
        <div style={{ marginTop: 6 }}><CopyButton text={kit.callScript} say={say} /></div>
        <div className="adm-field" style={{ marginTop: 16 }}>
          <label className="adm-label" htmlFor="k-vm">Voicemail</label>
          <textarea id="k-vm" className="adm-textarea" rows={3} value={kit.voicemail} onChange={e => set('voicemail', e.target.value)} />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="k-li">LinkedIn connection note</label>
          <textarea id="k-li" className="adm-textarea" rows={3} value={kit.linkedin} onChange={e => set('linkedin', e.target.value)} />
          <div style={{ marginTop: 6 }}><CopyButton text={kit.linkedin} say={say} /></div>
        </div>
      </Section>

      <Section title={`Answers to objections (${kit.objections.length})`} intro="What businesses say, and what to say back.">
        {kit.objections.map((o, i) => (
          <div key={i} className="or-obj">
            <input className="adm-input" value={o.q} aria-label="What they say" onChange={e => setIn('objections', i, { q: e.target.value })} />
            <textarea className="adm-textarea" rows={2} value={o.a} aria-label="What to say back" onChange={e => setIn('objections', i, { a: e.target.value })} />
            <button type="button" className="or-link" onClick={() => removeAt('objections', i)}>Remove</button>
          </div>
        ))}
        <button type="button" className="adm-btn adm-btn--ghost" onClick={() => set('objections', [...kit.objections, { q: '', a: '' }])}>Add one</button>
      </Section>
    </>
  );
}
