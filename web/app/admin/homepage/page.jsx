'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '../../../lib/admin';
import { imageUrl } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';
import {
  BUILTINS, CUSTOM_TYPES, resolveLayout, blankSection, isLight, tooClose,
  ASPECTS_DESKTOP, ASPECTS_PHONE, ASPECTS_SPLIT, SWATCHES, spot,
} from '../../../lib/homeLayout';

/**
 * Homepage layout (Dec 2026): every section of the homepage under the top
 * banners, in order. Move them up and down (or drag), hide and show them,
 * and add sections of the shop's own -- a banner with words and buttons
 * placed where the shop wants them, words on a colour, a photo beside words,
 * or a row of picked products -- with their colours, shapes and buttons.
 *
 * Saved as the `home.layout` content block (lib/homeLayout.js has the shape;
 * the homepage draws it). The built-in sections keep their own admin pages
 * for what is in them; "Edit" goes there. The hanging rail's show / hide is
 * its own setting (admin › Homepage rail) and is saved there too.
 */

const KEY = 'home.layout';
const Y = [['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']];
const X = [['left', 'left'], ['center', 'centre'], ['right', 'right']];
const SIZES = [['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['xl', 'Extra large']];
const SHADES = [['none', 'None'], ['soft', 'Soft'], ['medium', 'Medium'], ['strong', 'Strong']];
const SHOW = [['all', 'Computers and phones'], ['desktop', 'Computers only'], ['phone', 'Phones only']];
const builtin = id => BUILTINS.find(b => b.id === id);
const spotName = v => { const [y, x] = spot(v).split('-'); return `${Y.find(a => a[0] === y)[1]}, ${X.find(a => a[0] === x)[1]}`; };

export default function AdminHomepage() {
  const [saved, setSaved] = useState(null);       // { sections, rail }
  const [draft, setDraft] = useState(null);
  const [railSettings, setRailSettings] = useState(null);
  const [products, setProducts] = useState([]);
  const [cats, setCats] = useState([]);
  const [open, setOpen] = useState(null);         // id of the section being edited
  const [adding, setAdding] = useState(null);     // index where "add a section" is open
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [flashNode, say] = useFlash();

  useEffect(() => {
    Promise.all([api.content(), api.rail()])
      .then(([content, rail]) => {
        const settings = rail?.settings || { enabled: true, position: 'after-video', heading: '' };
        const sections = resolveLayout(content?.[KEY], settings.position)
          .map(s => (s.id === 'rail' ? { ...s, hidden: !settings.enabled || s.hidden } : s));
        const state = { sections };
        setRailSettings(settings); setSaved(state); setDraft(structuredClone(state));
      })
      .catch(err => setError(err.message));
    api.products().then(p => setProducts(Array.isArray(p) ? p : p?.items || [])).catch(() => {});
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

  const list = draft.sections;
  const setList = next => setDraft(d => ({ ...d, sections: next }));
  const update = (id, patch) => setList(list.map(s => (s.id === id ? { ...s, ...patch } : s)));
  const move = (from, to) => {
    if (to < 0 || to >= list.length || to === from) return;
    const next = [...list]; const [x] = next.splice(from, 1); next.splice(to, 0, x); setList(next);
  };
  const add = (at, type) => {
    const s = blankSection(type);
    const next = [...list]; next.splice(at, 0, s); setList(next);
    setAdding(null); setOpen(s.id);
    setTimeout(() => document.getElementById(`hl-${s.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };
  const duplicate = i => {
    const copy = { ...structuredClone(list[i]), id: blankSection(list[i].type).id };
    const next = [...list]; next.splice(i + 1, 0, copy); setList(next); setOpen(copy.id);
  };
  const remove = i => {
    const s = list[i];
    if (!window.confirm(`Delete "${titleOf(s)}"? It goes from the homepage when you save.`)) return;
    setList(list.filter((_, n) => n !== i));
  };

  const links = [
    ['/shop', 'Shop (all products)'], ['/shop?sale=1', 'Sale'],
    ...cats.map(c => [`/category/${c.slug}`, c.name]),
    ['/bulk-orders', 'Bulk orders'], ['/journal', 'Journal'], ['/about', 'About'], ['/contact', 'Contact'],
  ];

  async function save() {
    const bad = list.find(s => !s.hidden && ((s.type === 'banner' && !s.image) || (s.type === 'products' && !(s.products || []).length)));
    if (bad) {
      setOpen(bad.id);
      say(`"${titleOf(bad)}" ${bad.type === 'banner' ? 'needs a computer photo' : 'needs at least one product'} before it can show — add it, or hide the section.`, true);
      return;
    }
    setSaving(true);
    try {
      const sections = list.map(s => (builtin(s.id) ? { id: s.id, hidden: !!s.hidden } : s));
      await api.saveContent(KEY, { sections });
      /* the rail's show / hide is its own setting */
      const railOn = !list.find(s => s.id === 'rail')?.hidden;
      if (railSettings && railOn !== railSettings.enabled) {
        const next = await api.saveRailSettings({ ...railSettings, enabled: railOn });
        setRailSettings(next);
      }
      setSaved(structuredClone(draft));
      say('Homepage saved — the website updates within 30 seconds');
    } catch (err) {
      say(err.message, true);
    } finally {
      setSaving(false);
    }
  }

  const AddHere = ({ at }) => (
    adding === at ? (
      <div className="hl-add is-open">
        <span className="adm-muted">Add here:</span>
        {Object.entries(CUSTOM_TYPES).map(([type, label]) => (
          <button key={type} type="button" className="adm-btn adm-btn--ghost" onClick={() => add(at, type)}>{label}</button>
        ))}
        <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setAdding(null)}>Cancel</button>
      </div>
    ) : (
      <button type="button" className="hl-add" onClick={() => setAdding(at)} aria-label={`Add a section at position ${at + 1}`}>
        <span>+ Add a section here</span>
      </button>
    )
  );

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Homepage layout</h1>
          <p className="adm-muted">
            Every section of the homepage, top to bottom. Move a section with the arrows or drag it, hide it with the
            switch, and add your own banners, text, photos and product rows anywhere with “+ Add a section here”.
            Nothing changes on the website until you press Save.
          </p>
        </div>
        <div className="adm-row" style={{ gap: 10 }}>
          <a className="adm-btn adm-btn--ghost" href="/" target="_blank" rel="noopener">View homepage ↗</a>
          {dirty && <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setDraft(structuredClone(saved))}>Undo changes</button>}
          <button type="button" className="adm-btn" onClick={save} disabled={saving || !dirty}>
            {saving ? 'Saving…' : dirty ? 'Save homepage' : 'Saved'}
          </button>
        </div>
      </div>

      <ol className="hl-list">
        <li className="hl-row hl-row--pinned">
          <span className="hl-row__n">★</span>
          <div className="hl-row__name">
            <strong>Top banners</strong>
            <span className="adm-muted">Always first on the page — the big sliding pictures</span>
          </div>
          <div className="hl-row__ctl"><a className="adm-btn adm-btn--ghost" href="/admin/banners">Edit</a></div>
        </li>

        {list.map((s, i) => {
          const b = builtin(s.id);
          const isOpen = open === s.id;
          return (
            <li key={s.id} id={`hl-${s.id}`} className="hl-item">
              <AddHere at={i} />
              <div className={`hl-row${s.hidden ? ' is-hidden' : ''}${b ? '' : ' hl-row--own'}${drag === i ? ' is-dragging' : ''}${over === i && drag !== null && drag !== i ? ' is-over' : ''}`}
                   draggable={!isOpen}
                   onDragStart={e => { setDrag(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }}
                   onDragOver={e => { if (drag === null) return; e.preventDefault(); if (over !== i) setOver(i); }}
                   onDragLeave={() => setOver(o => (o === i ? null : o))}
                   onDrop={e => { e.preventDefault(); move(Number(e.dataTransfer.getData('text/plain')), i); setDrag(null); setOver(null); }}
                   onDragEnd={() => { setDrag(null); setOver(null); }}>
                <span className="hl-row__n" title="Drag to move">{i + 1}</span>
                <div className="hl-row__name">
                  <strong>{titleOf(s)}</strong>
                  <span className="adm-muted">
                    {b ? b.note : CUSTOM_TYPES[s.type]}
                    {s.hidden ? ' · hidden' : s.show === 'desktop' ? ' · computers only' : s.show === 'phone' ? ' · phones only' : ''}
                  </span>
                </div>
                <div className="hl-row__ctl">
                  <button type="button" className="adm-btn adm-btn--ghost" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move ${titleOf(s)} up`} title="Move up">▲</button>
                  <button type="button" className="adm-btn adm-btn--ghost" onClick={() => move(i, i + 1)} disabled={i === list.length - 1} aria-label={`Move ${titleOf(s)} down`} title="Move down">▼</button>
                  <label className="hl-switch" title={s.hidden ? 'Hidden from the homepage' : 'Showing on the homepage'}>
                    <input type="checkbox" checked={!s.hidden} onChange={e => update(s.id, { hidden: !e.target.checked })} />
                    <span>{s.hidden ? 'Hidden' : 'Showing'}</span>
                  </label>
                  {b ? (
                    b.edit ? <a className="adm-btn adm-btn--ghost" href={b.edit}>Edit</a> : <span className="hl-row__fixed adm-muted">No settings</span>
                  ) : (
                    <>
                      <button type="button" className={`adm-btn ${isOpen ? '' : 'adm-btn--ghost'}`} onClick={() => setOpen(isOpen ? null : s.id)}>{isOpen ? 'Close' : 'Edit'}</button>
                      <button type="button" className="adm-btn adm-btn--ghost" onClick={() => duplicate(i)} title="Make a copy">Copy</button>
                      <button type="button" className="adm-btn adm-btn--danger" onClick={() => remove(i)}>Delete</button>
                    </>
                  )}
                </div>
              </div>
              {isOpen && !b && (
                <Editor s={s} links={links} products={products} say={say} onChange={patch => update(s.id, patch)} />
              )}
            </li>
          );
        })}
        <li className="hl-item"><AddHere at={list.length} /></li>
      </ol>

      <div className="adm-row" style={{ gap: 10, marginTop: 14 }}>
        <button type="button" className="adm-btn" onClick={save} disabled={saving || !dirty}>
          {saving ? 'Saving…' : dirty ? 'Save homepage' : 'Saved'}
        </button>
        {dirty && <span className="po-unsaved"><b>Unsaved changes</b></span>}
      </div>
      <p className="adm-muted" style={{ marginTop: 14 }}>
        New words show in English on the Spanish homepage until they are translated on the Spanish page.
      </p>
    </>
  );
}

function titleOf(s) {
  const b = builtin(s.id);
  if (b) return b.name;
  return s.heading?.trim() || { banner: 'New banner', text: 'New text section', split: 'New photo and words', products: 'New product row' }[s.type];
}

/* ------------------------------------------------------------- the editor */
function Editor({ s, links, products, say, onChange }) {
  return (
    <div className="hl-edit">
      <div className="hl-edit__main">
        {(s.type === 'banner' || s.type === 'split') && (
          <Group title="Photo">
            <div className="hl-two">
              <PhotoField label={s.type === 'banner' ? 'Computer photo' : 'Photo'} value={s.image} say={say} required
                          onChange={name => onChange({ image: name, focus: '50% 50%' })} />
              {s.type === 'banner' && (
                <PhotoField label="Phone photo" value={s.imageMobile} say={say} note="Optional — without one, phones show the computer photo."
                            onChange={name => onChange({ imageMobile: name, focusMobile: '50% 50%' })}
                            onRemove={() => onChange({ imageMobile: '' })} />
              )}
            </div>
            {s.type === 'banner' ? (
              <>
                <Choice label="Width" value={s.width} onChange={v => onChange({ width: v })}
                        options={[['full', 'Full width (edge to edge)'], ['contained', 'Inside the page margins']]} />
                <div className="hl-two">
                  <Select label="Shape on a computer" value={s.aspect} options={ASPECTS_DESKTOP} onChange={v => onChange({ aspect: v })} />
                  <Select label="Shape on a phone" value={s.aspectMobile} options={ASPECTS_PHONE} onChange={v => onChange({ aspectMobile: v })} />
                </div>
                <Choice label="Shade over the photo (helps the words stand out)" value={s.shade} options={SHADES} onChange={v => onChange({ shade: v })} />
                <Colour label="Shade colour" value={s.shadeColor} onChange={v => onChange({ shadeColor: v })} only={['#000000', '#101820', '#ffffff', '#fe7c1a', '#0443ad']} />
              </>
            ) : (
              <>
                <div className="hl-two">
                  <Select label="Photo shape" value={s.aspect} options={ASPECTS_SPLIT} onChange={v => onChange({ aspect: v })} />
                  <Choice label="Photo on the" value={s.imageSide} options={[['left', 'Left'], ['right', 'Right']]} onChange={v => onChange({ imageSide: v })} />
                </div>
              </>
            )}
          </Group>
        )}

        <Group title={s.type === 'products' ? 'Heading' : 'Words'}>
          <Field label="Small line above the heading" value={s.eyebrow} placeholder="e.g. limited time" onChange={v => onChange({ eyebrow: v })} />
          <Field label="Heading" value={s.heading} placeholder="e.g. Winter sale — 30% off" onChange={v => onChange({ heading: v })} />
          <Field label="Text" value={s.body} area placeholder="A sentence or two. Start a new line for a new paragraph." onChange={v => onChange({ body: v })} />
          {s.type !== 'products' && <Choice label="Heading size" value={s.size || 'l'} options={SIZES} onChange={v => onChange({ size: v })} />}
          {s.type !== 'products' && (
            <Colour label="Colour of the words" value={s.textColor} onChange={v => onChange({ textColor: v })} />
          )}
        </Group>

        {s.type === 'banner' && (
          <Group title="Where things sit on the banner">
            <div className="hl-two">
              <Spots label="Words — computer" value={s.textPos} onChange={v => onChange({ textPos: v })} />
              <Spots label="Words — phone" value={s.textPosMobile} onChange={v => onChange({ textPosMobile: v })} phone />
            </div>
            <div className="hl-two">
              <Spots label="Buttons — computer" value={s.buttonPos} with onChange={v => onChange({ buttonPos: v })} />
              <Spots label="Buttons — phone" value={s.buttonPosMobile} with onChange={v => onChange({ buttonPosMobile: v })} phone />
            </div>
          </Group>
        )}

        {(s.type === 'text' || s.type === 'split') && (
          <Group title="Colours and layout">
            <Colour label="Background colour" value={s.bg} onChange={v => onChange({ bg: v, textColor: isLight(v) ? '#232323' : '#ffffff' })} />
            {s.type === 'text'
              ? <Choice label="Line the words up" value={s.align} options={[['center', 'In the middle'], ['left', 'On the left']]} onChange={v => onChange({ align: v })} />
              : <Choice label="Words beside the photo sit at the" value={s.valign} options={[['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']]} onChange={v => onChange({ valign: v })} />}
          </Group>
        )}

        {s.type === 'products' && (
          <Group title="Products">
            <ProductPicker value={s.products || []} products={products} onChange={v => onChange({ products: v })} />
            <div className="hl-two">
              <Choice label="Products in a row on a computer" value={s.perRow || 4} options={[[3, '3'], [4, '4'], [5, '5']]} onChange={v => onChange({ perRow: v })} />
              <Choice label="Show prices" value={s.showPrice !== false} options={[[true, 'Yes'], [false, 'No']]} onChange={v => onChange({ showPrice: v })} />
            </div>
          </Group>
        )}

        <Group title="Buttons">
          <ButtonsEditor value={s.buttons || []} links={links} against={s.type === 'banner' ? null : s.type === 'products' ? '#ffffff' : s.bg}
                         onChange={v => onChange({ buttons: v })} />
        </Group>

        <Group title="Show on">
          <Choice label="" value={s.show || 'all'} options={SHOW} onChange={v => onChange({ show: v })} />
        </Group>
      </div>

      {s.type !== 'products' && (
        <div className="hl-edit__pv">
          <Preview s={s} kind="desktop" onFocus={v => onChange({ focus: v })} />
          {s.type !== 'text' && <Preview s={s} kind="phone" onFocus={v => onChange(s.type === 'banner' && s.imageMobile ? { focusMobile: v } : { focus: v })} />}
          {s.type !== 'text' && <p className="adm-muted bn__hint">Click a preview photo to choose the part that must stay in view (the dot).</p>}
        </div>
      )}
    </div>
  );
}

function Group({ title, children }) {
  return <fieldset className="hl-group"><legend>{title}</legend>{children}</fieldset>;
}
function Field({ label, value, onChange, area, placeholder }) {
  return (
    <label className="adm-field"><span className="adm-label">{label}</span>
      {area ? <textarea className="adm-textarea" rows={3} value={value || ''} placeholder={placeholder} onChange={e => onChange(e.target.value)} />
        : <input className="adm-input" value={value || ''} placeholder={placeholder} onChange={e => onChange(e.target.value)} />}
    </label>
  );
}
function Select({ label, value, options, onChange }) {
  return (
    <label className="adm-field"><span className="adm-label">{label}</span>
      <select className="adm-select" value={value} onChange={e => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}
function Choice({ label, value, options, onChange }) {
  return (
    <div className="adm-field">
      {label && <span className="adm-label">{label}</span>}
      <div className="adm-row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {options.map(([v, l]) => (
          <button key={String(v)} type="button" className={`adm-btn ${value === v ? '' : 'adm-btn--ghost'}`} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>
        ))}
      </div>
    </div>
  );
}
function Colour({ label, value, onChange, only }) {
  const list = only ? SWATCHES.filter(([c]) => only.includes(c)).concat(only.filter(c => !SWATCHES.some(([x]) => x === c)).map(c => [c, c])) : SWATCHES;
  return (
    <div className="adm-field">
      <span className="adm-label">{label}</span>
      <div className="hl-swatches">
        {list.map(([c, name]) => (
          <button key={c} type="button" className={`hl-swatch${(value || '').toLowerCase() === c ? ' is-on' : ''}`} style={{ background: c }}
                  title={name} aria-label={name} aria-pressed={(value || '').toLowerCase() === c} onClick={() => onChange(c)} />
        ))}
        <label className="hl-swatch hl-swatch--any" title="Any colour">
          <input type="color" value={/^#[0-9a-f]{6}$/i.test(value || '') ? value : '#ffffff'} onChange={e => onChange(e.target.value)} aria-label={`${label}: any colour`} />
          <span>Other…</span>
        </label>
        <code className="adm-muted">{value}</code>
      </div>
    </div>
  );
}

/* a 3 x 3 grid of places; for buttons also "with the words" */
function Spots({ label, value, onChange, with: canWith, phone }) {
  const isWith = canWith && (!value || value === 'with');
  const cur = isWith ? null : spot(value, phone ? 'bottom-center' : 'center-left');
  return (
    <div className="adm-field">
      <span className="adm-label">{label}</span>
      {canWith && (
        <div className="adm-row" style={{ gap: 6, marginBottom: 6 }}>
          <button type="button" className={`adm-btn ${isWith ? '' : 'adm-btn--ghost'}`} onClick={() => onChange('with')}>Under the words</button>
          <button type="button" className={`adm-btn ${isWith ? 'adm-btn--ghost' : ''}`} onClick={() => onChange(isWith ? (phone ? 'bottom-center' : 'bottom-right') : value)}>Their own place</button>
        </div>
      )}
      {!isWith && (
        <>
          <div className={`bn__spots${phone ? ' hl-spots--phone' : ''}`} role="radiogroup" aria-label={label}>
            {Y.map(([y]) => X.map(([x]) => {
              const here = cur === `${y}-${x}`;
              return (
                <button key={`${y}-${x}`} type="button" role="radio" aria-checked={here} title={spotName(`${y}-${x}`)}
                        className={`bn__spot${here ? ' is-on' : ''}`} onClick={() => onChange(`${y}-${x}`)}>
                  <span className={`bn__spot-lines bn__spot-lines--${x}`} aria-hidden="true"><i /><i /></span>
                </button>
              );
            }))}
          </div>
          <span className="adm-muted bn__spotlabel">{spotName(cur)}</span>
        </>
      )}
    </div>
  );
}

function ButtonsEditor({ value, links, against, onChange }) {
  const set = (i, patch) => onChange(value.map((b, n) => (n === i ? { ...b, ...patch } : b)));
  return (
    <div className="hl-btns">
      {!value.length && <p className="adm-muted" style={{ margin: 0 }}>No buttons.</p>}
      {value.map((b, i) => {
        const custom = !links.some(([href]) => href === b.href);
        return (
          <div key={i} className="hl-btn">
            <div className="hl-btn__head">
              <strong>Button {i + 1}</strong>
              <span className="hl-btn__sample" style={{
                background: b.style === 'outline' ? 'transparent' : b.bg, color: b.color, borderColor: b.bg,
                borderRadius: b.shape === 'square' ? 0 : b.shape === 'rounded' ? 8 : 999,
              }}>{b.text || 'Button'}</span>
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onChange(value.filter((_, n) => n !== i))}>Remove</button>
            </div>
            <div className="hl-two">
              <Field label="Button words" value={b.text} onChange={v => set(i, { text: v })} />
              <label className="adm-field"><span className="adm-label">Button goes to</span>
                <select className="adm-select" value={custom ? '__custom' : b.href}
                        onChange={e => set(i, { href: e.target.value === '__custom' ? (custom ? b.href : '/') : e.target.value })}>
                  {links.map(([href, l]) => <option key={href} value={href}>{l}</option>)}
                  <option value="__custom">Another page or website…</option>
                </select>
                {custom && <input className="adm-input" style={{ marginTop: 6 }} value={b.href || ''} placeholder="/product/… or https://…"
                                  onChange={e => set(i, { href: e.target.value })} />}
              </label>
            </div>
            <div className="hl-two">
              <Choice label="Style" value={b.style || 'solid'} options={[['solid', 'Filled'], ['outline', 'Outline']]} onChange={v => set(i, { style: v })} />
              <Choice label="Corners" value={b.shape || 'pill'} options={[['pill', 'Round'], ['rounded', 'Soft'], ['square', 'Square']]} onChange={v => set(i, { shape: v })} />
            </div>
            <Colour label={b.style === 'outline' ? 'Border colour' : 'Button colour'} value={b.bg} onChange={v => set(i, { bg: v, ...(b.style === 'outline' ? {} : { color: isLight(v) ? '#232323' : '#ffffff' }) })} />
            <Colour label="Words colour" value={b.color} onChange={v => set(i, { color: v })} />
            {against && (b.style === 'outline' ? tooClose(b.bg, against) && tooClose(b.color, against) : tooClose(b.bg, against)) && (
              <p className="notice notice--error" style={{ margin: 0 }}>
                This button is almost the same colour as the section&rsquo;s background, so customers won&rsquo;t see it. Pick another button colour.
              </p>
            )}
            {tooClose(b.style === 'outline' ? (against || '#ffffff') : b.bg, b.color) && (
              <p className="notice notice--error" style={{ margin: 0 }}>
                The button&rsquo;s words are almost the same colour as the button, so they can&rsquo;t be read. Pick another words colour.
              </p>
            )}
          </div>
        );
      })}
      {value.length < 2 && (
        <button type="button" className="adm-btn adm-btn--ghost" style={{ justifySelf: 'start' }}
                onClick={() => onChange([...value, { text: 'Shop now', href: '/shop', bg: '#fe7c1a', color: '#ffffff', style: 'solid', shape: 'pill' }])}>
          + Add a button
        </button>
      )}
    </div>
  );
}

function ProductPicker({ value, products, onChange }) {
  const [find, setFind] = useState('');
  const bySlug = new Map(products.map(p => [p.slug, p]));
  const chosen = value.map(s => bySlug.get(s)).filter(Boolean);
  const q = find.trim().toLowerCase();
  const rest = products.filter(p => !value.includes(p.slug) && p.published !== false)
    .filter(p => !q || `${p.title} ${p.categoryName || ''}`.toLowerCase().includes(q));
  const mv = (i, by) => { const to = i + by; if (to < 0 || to >= value.length) return; const n = [...value]; [n[i], n[to]] = [n[to], n[i]]; onChange(n); };
  return (
    <div className="hl-pp">
      {!chosen.length ? <p className="adm-muted" style={{ margin: 0 }}>No products yet — add some from the list below.</p> : (
        <ol className="hl-pp__chosen">
          {chosen.map((p, i) => (
            <li key={p.slug}>
              <span className="po-cats__n">{i + 1}</span>
              <img src={imageUrl(p.images?.[0])} alt="" />
              <span className="hl-pp__name">{p.title}</span>
              <button type="button" onClick={() => mv(i, -1)} disabled={i === 0} aria-label={`Move ${p.title} earlier`}>▲</button>
              <button type="button" onClick={() => mv(i, 1)} disabled={i === chosen.length - 1} aria-label={`Move ${p.title} later`}>▼</button>
              <button type="button" onClick={() => onChange(value.filter(s => s !== p.slug))} aria-label={`Take ${p.title} out`}>×</button>
            </li>
          ))}
        </ol>
      )}
      <input className="adm-input" type="search" placeholder="Search products to add" value={find} onChange={e => setFind(e.target.value)} />
      <ul className="hl-pp__rest">
        {rest.slice(0, q ? 40 : 12).map(p => (
          <li key={p.slug}>
            <img src={imageUrl(p.images?.[0])} alt="" />
            <span className="hl-pp__name">{p.title}</span>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => onChange([...value, p.slug])}>Add</button>
          </li>
        ))}
        {!q && rest.length > 12 && <li className="adm-muted">…and {rest.length - 12} more — search to find them.</li>}
      </ul>
    </div>
  );
}

/* a photo for a section: kept whole (the shape is chosen above), see it, replace it */
function PhotoField({ label, value, note, required, onChange, onRemove, say }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  async function pick(file) {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append('kind', 'section');
      form.append('file', file);
      const res = await fetch('/api/admin/banners/photo', { method: 'POST', body: form, credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Upload failed (${res.status})`);
      onChange(data.name);
      say(`${label} uploaded${data.small ? ` — it is small (${data.width}×${data.height}) and may look soft on big screens; 2400px wide is best` : ''}. Save the homepage to put it live.`, !!data.small);
    } catch (err) {
      say(err.message, true);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  return (
    <div className="bn__photo">
      <span className="adm-label">{label}</span>
      <div className="bn__thumb bn__thumb--desktop">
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

/* ------------------------------------------------------------ the preview
   Drawn from the same settings, at the shape a computer and a phone show. */
const PLACE = { top: 'flex-start', center: 'center', bottom: 'flex-end' };
const ALIGN = { left: 'flex-start', center: 'center', right: 'flex-end' };
const SHADE_O = { none: 0, soft: 0.25, medium: 0.45, strong: 0.65 };

function PvButtons({ buttons, align }) {
  const list = (buttons || []).filter(b => b.text);
  if (!list.length) return null;
  return (
    <span className="hl-pv__btns" style={{ justifyContent: align }}>
      {list.map((b, i) => (
        <span key={i} className="hl-pv__btn" style={{
          background: b.style === 'outline' ? 'transparent' : b.bg, color: b.color, borderColor: b.bg,
          borderRadius: b.shape === 'square' ? 0 : b.shape === 'rounded' ? 4 : 999,
        }}>{b.text}</span>
      ))}
    </span>
  );
}
function PvWords({ s, align, ta, buttons = true }) {
  return (
    <span className="hl-pv__copy" style={{ alignItems: align, textAlign: ta }}>
      {s.eyebrow && <span className="hl-pv__eyebrow">{s.eyebrow}</span>}
      {s.heading && <span className={`hl-pv__heading hl-pv__heading--${s.size || 'l'}`}>{s.heading}</span>}
      {s.body && <span className="hl-pv__body">{s.body}</span>}
      {buttons && <PvButtons buttons={s.buttons} align={align} />}
    </span>
  );
}

function Preview({ s, kind, onFocus }) {
  const phone = kind === 'phone';
  const click = e => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * 100), y = Math.round(((e.clientY - r.top) / r.height) * 100);
    onFocus(`${Math.min(100, Math.max(0, x))}% ${Math.min(100, Math.max(0, y))}%`);
  };
  const ar = v => (v || '').replace('/', ' / ');

  if (s.type === 'banner') {
    const src = phone ? (s.imageMobile || s.image) : s.image;
    const focus = phone ? (s.imageMobile ? s.focusMobile : s.focus) || '50% 50%' : s.focus || '50% 50%';
    const [fx, fy] = focus.split(' ').map(parseFloat);
    const [ty, tx] = spot(phone ? s.textPosMobile : s.textPos, phone ? 'bottom-center' : 'center-left').split('-');
    const bp = phone ? s.buttonPosMobile : s.buttonPos;
    const apart = bp && bp !== 'with';
    const [by, bx] = apart ? spot(bp).split('-') : [ty, tx];
    return (
      <figure className={`hl-pv hl-pv--${kind}`}>
        <figcaption className="adm-muted">{phone ? 'Phone' : 'Computer'}{s.width === 'contained' && !phone ? ' (inside the page margins)' : ''}</figcaption>
        <div className="hl-pv__frame" style={{ aspectRatio: ar(phone ? s.aspectMobile : s.aspect), color: s.textColor }}
             onClick={src ? click : undefined} title={src ? 'Click to set the part that stays in view' : undefined}>
          {src ? <img src={imageUrl(src)} alt="" style={{ objectPosition: focus }} /> : <span className="hl-pv__empty">Upload a photo</span>}
          <span className="hl-pv__shade" style={{ background: s.shadeColor, opacity: SHADE_O[s.shade] ?? 0.45 }} />
          {src && <span className="bn__dot" style={{ left: `${fx}%`, top: `${fy}%` }} />}
          <span className="hl-pv__layer" style={{ justifyContent: PLACE[ty], alignItems: ALIGN[tx] }}>
            <PvWords s={s} align={ALIGN[tx]} ta={tx === 'center' ? 'center' : tx} buttons={!apart} />
          </span>
          {apart && (
            <span className="hl-pv__layer" style={{ justifyContent: PLACE[by], alignItems: ALIGN[bx] }}>
              <PvButtons buttons={s.buttons} align={ALIGN[bx]} />
            </span>
          )}
        </div>
      </figure>
    );
  }

  if (s.type === 'text') {
    const al = s.align === 'left' ? 'left' : 'center';
    return (
      <figure className="hl-pv hl-pv--desktop">
        <figcaption className="adm-muted">Preview</figcaption>
        <div className="hl-pv__band" style={{ background: s.bg, color: s.textColor, justifyContent: 'center', alignItems: ALIGN[al] }}>
          <PvWords s={s} align={ALIGN[al]} ta={al} />
        </div>
      </figure>
    );
  }

  /* split */
  const focus = s.focus || '50% 50%';
  const [fx, fy] = focus.split(' ').map(parseFloat);
  const photo = (
    <div className="hl-pv__frame hl-pv__frame--split" style={{ aspectRatio: ar(s.aspect) }} onClick={s.image ? click : undefined}>
      {s.image ? <img src={imageUrl(s.image)} alt="" style={{ objectPosition: focus }} /> : <span className="hl-pv__empty">Upload a photo</span>}
      {s.image && <span className="bn__dot" style={{ left: `${fx}%`, top: `${fy}%` }} />}
    </div>
  );
  return (
    <figure className={`hl-pv hl-pv--${kind}`}>
      <figcaption className="adm-muted">{phone ? 'Phone' : 'Computer'}</figcaption>
      <div className={`hl-pv__band hl-pv__split${phone ? ' is-phone' : ''}`}
           style={{ background: s.bg, color: s.textColor, alignItems: PLACE[s.valign] || 'center', flexDirection: phone ? 'column' : s.imageSide === 'right' ? 'row-reverse' : 'row' }}>
        {photo}
        <PvWords s={s} align="flex-start" ta="left" />
      </div>
    </figure>
  );
}
