'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '../../../lib/admin';

/**
 * The outreach email designs (server/src/outreach/designs.js), as the
 * business will see them: a designed email shown in a frame, and the gallery
 * of every design for one email of the sequence, side by side.
 */

/** one email, in a frame of its own (its styles do not touch the admin's); `scale` < 1 shrinks it */
export function MailFrame({ html, scale = 1, height = 900, title = 'Email preview' }) {
  const ref = useRef(null);
  const [h, setH] = useState(height);
  useEffect(() => {
    const f = ref.current;
    if (!f) return undefined;
    const fit = () => { try { setH(Math.max(300, f.contentDocument.documentElement.scrollHeight)); } catch { /* not ready */ } };
    f.addEventListener('load', fit);
    const t = setInterval(fit, 700);   // the photos arrive after the page
    const stop = setTimeout(() => clearInterval(t), 6000);
    return () => { f.removeEventListener('load', fit); clearInterval(t); clearTimeout(stop); };
  }, [html]);
  const shown = scale < 1 ? Math.min(h, height) : h;
  return (
    <div className="od-frame" style={{ width: 600 * scale, height: shown * scale }}>
      <iframe ref={ref} title={title} srcDoc={html} sandbox="allow-same-origin allow-popups"
              style={{ width: 600, height: shown, transform: scale < 1 ? `scale(${scale})` : undefined }} />
    </div>
  );
}

/** a plain-text email, laid out the way a mail app shows it */
export function PlainMail({ body, footer }) {
  return <pre className="od-plain">{body}{'\n\n'}{footer}</pre>;
}

/**
 * Every design for one email of the sequence, with "Use this design".
 * `kit` is the kit as edited (unsaved changes show too).
 */
export function DesignGallery({ kit, industries, designsMeta, onUse, say }) {
  const [step, setStep] = useState(1);
  const [industry, setIndustry] = useState(industries[0]?.key || 'general');
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);

  async function show() {
    setBusy(true);
    try { setData(await api.outreach.preview({ kit, step, industry, all: true, base: window.location.origin })); }
    catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }
  useEffect(() => { setData(null); setOpen(null); }, [step, industry]);

  const current = kit.sequence[step - 1]?.design || 'plain';
  const label = n => (n === 1 ? 'First email' : `Follow-up ${n - 1}`);

  return (
    <div className="od-gallery">
      <div className="adm-row" style={{ flexWrap: 'wrap', gap: 10 }}>
        <select className="adm-select or-narrow" value={step} onChange={e => setStep(Number(e.target.value))} aria-label="Which email">
          {kit.sequence.map((_, i) => <option key={i} value={i + 1}>{label(i + 1)}</option>)}
        </select>
        <select className="adm-select or-narrow" value={industry} onChange={e => setIndustry(e.target.value)} aria-label="Trade for the sample">
          {industries.map(i => <option key={i.key} value={i.key}>{i.label}</option>)}
        </select>
        <button type="button" className="adm-btn" onClick={show} disabled={busy}>{busy ? 'Making the previews…' : data ? 'Refresh' : 'Show all designs'}</button>
        {data && <span className="adm-muted">To: Alex Rivera, {data.business} (a sample business) · Subject: {data.subject}</span>}
      </div>

      {data && (
        <div className="od-grid">
          {data.designs.map(d => (
            <div key={d.key} className={`od-card${d.key === current ? ' is-on' : ''}`}>
              <div className="od-card__head">
                <h4>{d.label}{d.key === current && <span className="adm-pill od-pill">In use</span>}</h4>
                <p className="adm-muted adm-justify">{d.about}</p>
                <p className="od-best adm-justify"><b>Best for:</b> {d.best}</p>
              </div>
              <button type="button" className="od-thumb" onClick={() => setOpen(d.key)} aria-label={`See ${d.label} full size`}>
                {d.html ? <MailFrame html={d.html} scale={0.56} height={1100} title={d.label} /> : <div className="od-thumb__plain"><PlainMail body={d.body} footer={d.footer} /></div>}
              </button>
              <div className="adm-row" style={{ gap: 8 }}>
                <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setOpen(d.key)}>Full size</button>
                <button type="button" className="adm-btn" disabled={d.key === current} onClick={() => { onUse(step, d.key); say(`${label(step)}: ${d.label}. Save the kit to keep it.`); }}>
                  {d.key === current ? 'In use' : `Use for the ${label(step).toLowerCase()}`}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {data && open && (() => {
        const d = data.designs.find(x => x.key === open);
        return (
          <div className="od-full">
            <div className="adm-row" style={{ justifyContent: 'space-between' }}>
              <h4 style={{ margin: 0 }}>{d.label}, full size</h4>
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setOpen(null)}>Close</button>
            </div>
            {d.html ? <MailFrame html={d.html} title={`${d.label}, full size`} /> : <PlainMail body={d.body} footer={d.footer} />}
          </div>
        );
      })()}
      {!data && designsMeta?.length ? (
        <p className="adm-muted adm-justify" style={{ marginTop: 10 }}>
          {designsMeta.length} designs: {designsMeta.map(d => d.label).join(', ')}. Pick an email and a trade, then “Show all designs”.
        </p>
      ) : null}
    </div>
  );
}
