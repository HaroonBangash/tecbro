'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '../../../lib/admin';
import { imageUrl } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';

/**
 * Homepage banners (Dec 2026): the big pictures at the top of the homepage,
 * one after another. Each banner is its photos (one for computers, 16:9, and
 * one for phones, 3:4 -- every upload is made that shape: server/src/routes/
 * banners.js), its words and button, where the words sit, their colour, the
 * shade behind them, and the part of the photo to keep in view.
 *
 * All of it is the `home.heroSlides` content block (HeroSlide.jsx draws it),
 * saved in one go with "Save banners". The previews here are drawn from the
 * same settings, the frames the shape a computer and a phone show.
 */

const KEY = 'home.heroSlides';
const ACROSS = [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']];
const DOWN = [['top', 'Top'], ['center', 'Middle'], ['lower', 'Lower middle'], ['bottom', 'Bottom']];
const PHONE_DOWN = [['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']];
const SHADES = [['auto', 'Behind the words'], ['full', 'Whole photo'], ['none', 'No shade']];

/* the shade class HeroSlide uses, from where the words are */
function overlayFor(s) {
  const shade = s.shade || 'auto';
  if (shade === 'none') return 'none';
  if (shade === 'full') return 'full';
  if (s.textSide === 'left') return 'left';
  if (s.textSide === 'right') return 'right';
  if (s.textY === 'top') return 'top';
  if (s.textY === 'center') return 'full';
  return 'bottom-strong';
}
/* the layered-models extras only fit the photo they were cut from */
const LAYERS = ['desktopCutout', 'mobileCutout', 'desktopPlate', 'mobilePlate', 'cutoutOrigin', 'cutoutOriginMobile', 'foreground'];

const blank = () => ({
  id: `banner-${Date.now().toString(36)}`, enabled: true,
  eyebrow: '', title: '', description: '', ctaText: 'Shop now', ctaHref: '/shop',
  desktopImage: '', mobileImage: '',
  variant: 'campaign', textSide: 'center', textY: 'center', mobileTextY: 'bottom',
  theme: 'light', shade: 'auto', overlay: 'full',
});

export default function AdminBanners() {
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [cats, setCats] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [flashNode, say] = useFlash();

  useEffect(() => {
    api.content().then(c => {
      const b = c?.[KEY] || { autoplayMs: 6500, use: 'campaign', slides: [] };
      setSaved(b); setDraft(structuredClone(b));
    }).catch(err => setError(err.message));
    api.categories().then(setCats).catch(() => {});
  }, []);

  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(saved);
  useEffect(() => {
    if (!dirty) return;
    const warn = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!draft) return <p className="adm-muted">Loading…</p>;

  const slides = draft.slides || [];
  const setSlides = next => setDraft(d => ({ ...d, slides: next }));
  const update = (i, patch) => setSlides(slides.map((s, n) => {
    if (n !== i) return s;
    const next = { ...s, ...patch };
    return { ...next, overlay: overlayFor(next) };
  }));
  const move = (i, by) => {
    const to = i + by;
    if (to < 0 || to >= slides.length) return;
    const next = [...slides];
    [next[i], next[to]] = [next[to], next[i]];
    setSlides(next);
  };

  const showing = slides.filter(s => s.enabled !== false && s.desktopImage).length;

  async function save() {
    const missing = slides.findIndex(s => s.enabled !== false && !s.desktopImage);
    if (missing >= 0) { say(`Banner ${missing + 1} needs a computer photo before it can show (or switch it off).`, true); return; }
    setSaving(true);
    try {
      await api.saveContent(KEY, draft);
      setSaved(structuredClone(draft));
      say('Banners saved — the homepage updates within 30 seconds');
    } catch (err) {
      say(err.message, true);
    } finally {
      setSaving(false);
    }
  }

  const links = [
    ['/shop', 'Shop (all products)'], ['/shop?sale=1', 'Sale'],
    ...cats.map(c => [`/category/${c.slug}`, c.name]),
    ['/bulk-orders', 'Bulk orders'], ['/journal', 'Journal'], ['/about', 'About'], ['/contact', 'Contact'],
  ];

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Homepage banners</h1>
          <p className="adm-muted">
            The big pictures at the top of the homepage, shown one after another. {slides.length} banner{slides.length === 1 ? '' : 's'}, {showing} showing.
            Every photo is made the banner&rsquo;s fixed shape when you upload it: 16:9 for computers, 3:4 for phones.
          </p>
        </div>
        <div className="adm-row" style={{ gap: 10 }}>
          <a className="adm-btn adm-btn--ghost" href="/" target="_blank" rel="noopener">View homepage ↗</a>
          <button type="button" className="adm-btn" onClick={save} disabled={saving || !dirty}>
            {saving ? 'Saving…' : dirty ? 'Save banners' : 'Saved'}
          </button>
        </div>
      </div>

      <div className="adm-panel">
        <div className="adm-row" style={{ gap: 18, flexWrap: 'wrap' }}>
          <label className="adm-row" style={{ gap: 8 }}>
            <span>Each banner shows for</span>
            <input className="adm-input" type="number" min={3} max={30} step={0.5} style={{ width: 84 }}
                   value={(draft.autoplayMs || 6500) / 1000}
                   onChange={e => setDraft(d => ({ ...d, autoplayMs: Math.round(Math.min(30, Math.max(3, Number(e.target.value) || 6.5)) * 1000) }))} />
            <span>seconds</span>
          </label>
          <label className="adm-row bn__show">
            <input type="checkbox" checked={draft.use === 'sale'} onChange={e => setDraft(d => ({ ...d, use: e.target.checked ? 'sale' : 'campaign' }))} />
            <span>While a sale is running, show the sale&rsquo;s own banner here instead of these</span>
          </label>
        </div>
      </div>

      {slides.map((s, i) => (
        <Banner key={s.id || i} slide={s} index={i} count={slides.length} links={links} say={say}
                onChange={patch => update(i, patch)}
                onMove={by => move(i, by)}
                onRemove={() => {
                  if (window.confirm(`Delete banner ${i + 1}${s.title ? ` ("${s.title}")` : ''}? It goes when you save.`)) setSlides(slides.filter((_, n) => n !== i));
                }} />
      ))}

      <div className="adm-row" style={{ gap: 10, marginTop: 4 }}>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setSlides([...slides, blank()])}>+ Add a banner</button>
        <button type="button" className="adm-btn" onClick={save} disabled={saving || !dirty}>
          {saving ? 'Saving…' : dirty ? 'Save banners' : 'Saved'}
        </button>
      </div>
      <p className="adm-muted" style={{ marginTop: 14 }}>
        New words show in English on the Spanish homepage until they are translated on the Spanish page.
      </p>
    </>
  );
}

function Banner({ slide: s, index: i, count, links, onChange, onMove, onRemove, say }) {
  const on = s.enabled !== false;
  const custom = !links.some(([href]) => href === s.ctaHref);
  return (
    <section className={`adm-panel bn${on ? '' : ' is-off'}`}>
      <div className="bn__head">
        <h2>Banner {i + 1}{s.title ? <span className="adm-muted"> — {s.title}</span> : null}</h2>
        <div className="adm-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <label className="adm-row bn__show">
            <input type="checkbox" checked={on} onChange={e => onChange({ enabled: e.target.checked })} />
            <span>Show on the website</span>
          </label>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onMove(-1)} disabled={i === 0} aria-label="Move earlier">▲ Earlier</button>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onMove(1)} disabled={i === count - 1} aria-label="Move later">▼ Later</button>
          <button type="button" className="adm-btn adm-btn--danger" onClick={onRemove}>Delete</button>
        </div>
      </div>

      <div className="bn__grid">
        <div className="bn__previews">
          <Preview slide={s} kind="desktop" onFocus={v => onChange({ objectPosition: v })} />
          <Preview slide={s} kind="mobile" onFocus={v => onChange({ objectPositionMobile: v })} />
          <p className="adm-muted bn__hint">Click a preview to choose the part of the photo that must stay in view (the dot). Screens of other shapes crop around it.</p>
        </div>

        <div className="bn__fields">
          <div className="bn__photos">
            <PhotoField label="Computer photo" kind="desktop" value={s.desktopImage} say={say} required
                        onChange={name => onChange({ desktopImage: name, objectPosition: undefined, ...Object.fromEntries(LAYERS.map(k => [k, undefined])) })} />
            <PhotoField label="Phone photo" kind="mobile" value={s.mobileImage} say={say}
                        note="Optional. Without one, phones show the computer photo cropped."
                        onRemove={() => onChange({ mobileImage: '', objectPositionMobile: undefined, ...Object.fromEntries(LAYERS.map(k => [k, undefined])) })}
                        onChange={name => onChange({ mobileImage: name, objectPositionMobile: undefined, ...Object.fromEntries(LAYERS.map(k => [k, undefined])) })} />
          </div>

          <label className="adm-field"><span className="adm-label">Small line above the headline</span>
            <input className="adm-input" value={s.eyebrow || ''} placeholder="e.g. rated to −50°F" onChange={e => onChange({ eyebrow: e.target.value })} /></label>
          <label className="adm-field"><span className="adm-label">Headline</span>
            <input className="adm-input" value={s.title || ''} placeholder="e.g. made for the cold" onChange={e => onChange({ title: e.target.value })} /></label>
          <label className="adm-field"><span className="adm-label">Text under the headline</span>
            <textarea className="adm-textarea" rows={2} value={s.description || ''} onChange={e => onChange({ description: e.target.value })} /></label>
          <div className="bn__two">
            <label className="adm-field"><span className="adm-label">Button words <span className="adm-muted">(empty: no button)</span></span>
              <input className="adm-input" value={s.ctaText || ''} onChange={e => onChange({ ctaText: e.target.value })} /></label>
            <label className="adm-field"><span className="adm-label">Button goes to</span>
              <select className="adm-select" value={custom ? '__custom' : s.ctaHref}
                      onChange={e => onChange({ ctaHref: e.target.value === '__custom' ? (custom ? s.ctaHref : '/') : e.target.value })}>
                {links.map(([href, label]) => <option key={href} value={href}>{label}</option>)}
                <option value="__custom">Another page…</option>
              </select>
              {custom && <input className="adm-input" style={{ marginTop: 6 }} value={s.ctaHref || ''} placeholder="/product/… or /category/…"
                                onChange={e => onChange({ ctaHref: e.target.value })} />}
            </label>
          </div>

          <div className="bn__two">
            <div className="adm-field">
              <span className="adm-label">Where the words sit — computer &amp; tablet</span>
              <div className="bn__spots" role="radiogroup" aria-label="Where the words sit on a computer">
                {DOWN.map(([y, yl]) => ACROSS.map(([x, xl]) => {
                  const here = (s.textSide || 'left') === x && (s.textY || 'center') === y;
                  return (
                    <button key={`${y}-${x}`} type="button" role="radio" aria-checked={here} title={`${yl}, ${xl.toLowerCase()}`}
                            className={`bn__spot${here ? ' is-on' : ''}`} onClick={() => onChange({ textSide: x, textY: y })}>
                      <span className={`bn__spot-lines bn__spot-lines--${x}`} aria-hidden="true"><i /><i /></span>
                    </button>
                  );
                }))}
              </div>
              <span className="adm-muted bn__spotlabel">{DOWN.find(d => d[0] === (s.textY || 'center'))?.[1]}, {ACROSS.find(a => a[0] === (s.textSide || 'left'))?.[1].toLowerCase()}</span>
            </div>
            <div>
              <div className="adm-field">
                <span className="adm-label">Where the words sit — phone</span>
                <div className="adm-row" style={{ gap: 6 }}>
                  {PHONE_DOWN.map(([y, l]) => (
                    <button key={y} type="button" className={`adm-btn ${(s.mobileTextY || 'bottom') === y ? '' : 'adm-btn--ghost'}`} onClick={() => onChange({ mobileTextY: y })}>{l}</button>
                  ))}
                </div>
                <span className="adm-muted bn__spotlabel">Always centred across: a phone is too narrow for a side.</span>
              </div>
              <div className="adm-field">
                <span className="adm-label">Colour of the words</span>
                <div className="adm-row" style={{ gap: 6 }}>
                  {[['light', 'White'], ['dark', 'Dark']].map(([v, l]) => (
                    <button key={v} type="button" className={`adm-btn ${(s.theme || 'light') === v ? '' : 'adm-btn--ghost'}`} onClick={() => onChange({ theme: v })}>{l}</button>
                  ))}
                </div>
              </div>
              <div className="adm-field">
                <span className="adm-label">Shade, so the words can be read</span>
                <div className="adm-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {SHADES.map(([v, l]) => (
                    <button key={v} type="button" className={`adm-btn ${(s.shade || 'auto') === v ? '' : 'adm-btn--ghost'}`} onClick={() => onChange({ shade: v })}>{l}</button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* a photo for the banner: upload (made the fixed shape on the server), see it, replace it */
function PhotoField({ label, kind, value, note, required, onChange, onRemove, say }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  async function pick(file) {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append('kind', kind);
      form.append('file', file);
      const res = await fetch('/api/admin/banners/photo', { method: 'POST', body: form, credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Upload failed (${res.status})`);
      onChange(data.name);
      const notes = [];
      if (data.small) notes.push(`it is small (${data.source.width}×${data.source.height}) and may look soft; ${kind === 'desktop' ? '2400×1350' : '1080×1440'} or larger is best`);
      if (data.kept < 85) notes.push(`${100 - data.kept}% of it was trimmed to fit the ${kind === 'desktop' ? '16:9' : '3:4'} shape — check the preview`);
      say(`${label} uploaded${notes.length ? ` — ${notes.join('; ')}` : ''}. Save banners to put it live.`, notes.length > 0);
    } catch (err) {
      say(err.message, true);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  return (
    <div className="bn__photo">
      <span className="adm-label">{label} <span className="adm-muted">({kind === 'desktop' ? '16:9, best 2400×1350' : '3:4, best 1080×1440'})</span></span>
      <div className={`bn__thumb bn__thumb--${kind}`}>
        {value ? <img src={imageUrl(value)} alt="" /> : <span className="adm-muted">{required ? 'Needed' : 'None'}</span>}
      </div>
      <div className="adm-row" style={{ gap: 6 }}>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={() => input.current?.click()} disabled={busy}>
          {busy ? 'Uploading…' : value ? 'Replace' : 'Upload'}
        </button>
        {value && onRemove && <button type="button" className="adm-btn adm-btn--ghost" onClick={onRemove} disabled={busy}>Remove</button>}
      </div>
      {note && <span className="adm-muted bn__note">{note}</span>}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={e => pick(e.target.files?.[0])} />
    </div>
  );
}

/* the banner as a computer (about 2.3:1 under the header) and a phone show it */
function Preview({ slide: s, kind, onFocus }) {
  const phone = kind === 'mobile';
  const src = phone ? (s.mobileImage || s.desktopImage) : s.desktopImage;
  const focus = phone ? (s.objectPositionMobile || s.objectPosition || '50% 50%') : (s.objectPosition || '50% 50%');
  const [fx, fy] = focus.split(' ').map(v => parseFloat(v));
  const dark = s.theme === 'dark';
  const across = phone ? 'center' : (s.textSide || 'left');
  const down = phone ? (s.mobileTextY || 'bottom') : (s.textY || 'center');
  const overlay = overlayFor(s);
  const tint = dark ? '255 255 255' : '6 12 20';
  const shade = overlay === 'none' ? 'none'
    : phone ? (down === 'top' ? `linear-gradient(180deg, rgb(${tint} / .88), rgb(${tint} / .45) 46%, rgb(${tint} / .12))`
      : down === 'center' ? `rgb(${tint} / .45)` : `linear-gradient(0deg, rgb(${tint} / .88), rgb(${tint} / .45) 46%, rgb(${tint} / .12))`)
    : overlay === 'left' ? `linear-gradient(90deg, rgb(${tint} / .82), rgb(${tint} / .55) 38%, rgb(${tint} / .08) 68%, transparent)`
    : overlay === 'right' ? `linear-gradient(270deg, rgb(${tint} / .82), rgb(${tint} / .55) 38%, rgb(${tint} / .08) 68%, transparent)`
    : overlay === 'top' ? `linear-gradient(180deg, rgb(${tint} / .85), rgb(${tint} / .4) 42%, transparent 78%)`
    : overlay === 'full' || overlay === 'soft' ? `rgb(${tint} / .45)`
    : `linear-gradient(0deg, rgb(${tint} / .92), rgb(${tint} / .6) 35%, rgb(${tint} / .12) 76%, transparent)`;

  const click = e => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * 100), y = Math.round(((e.clientY - r.top) / r.height) * 100);
    onFocus(`${Math.min(100, Math.max(0, x))}% ${Math.min(100, Math.max(0, y))}%`);
  };

  return (
    <figure className={`bn__pv bn__pv--${kind}`}>
      <figcaption className="adm-muted">{phone ? 'Phone' : 'Computer'}</figcaption>
      <div className={`bn__frame bn__frame--${kind} bn--x-${across} bn--y-${down}${dark ? ' bn--dark' : ''}`}
           onClick={src ? click : undefined} title={src ? 'Click to set the part that stays in view' : undefined}>
        {src ? <img src={imageUrl(src)} alt="" style={{ objectPosition: focus }} /> : <span className="bn__empty">Upload a computer photo</span>}
        <span className="bn__shade" style={{ background: shade }} />
        {src && <span className="bn__dot" style={{ left: `${fx}%`, top: `${fy}%` }} />}
        <div className="bn__copy">
          {s.eyebrow && <span className="bn__eyebrow">{s.eyebrow}</span>}
          {s.title && <span className="bn__title">{s.title}</span>}
          {s.description && <span className="bn__desc">{s.description}</span>}
          {s.ctaText && <span className="bn__btn">{s.ctaText} ↗</span>}
        </div>
      </div>
    </figure>
  );
}
