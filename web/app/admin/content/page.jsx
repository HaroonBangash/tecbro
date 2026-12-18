'use client';

import { useEffect, useMemo, useState } from 'react';
import { api } from '../../../lib/admin';
import { useFlash } from '../../../components/admin/Flash';

/**
 * Page copy editor. Every content block is JSON, so rather than hand-writing a
 * bespoke form per block the editor walks the value and renders the right
 * control for each field: a text input for short strings, a textarea for long
 * ones, and a repeating group for arrays of objects.
 */

const GROUPS = [
  ['Site & navigation', k => ['site', 'announcements', 'nav', 'shipping'].includes(k)],
  ['Homepage', k => k.startsWith('home.')],
  ['Shop', k => k.startsWith('shop.')],
  ['About', k => k.startsWith('about.')],
  ['FAQ', k => k.startsWith('faq.')],
  ['Contact', k => k.startsWith('contact.')],
  ['Journal', k => k.startsWith('journal.')],
  ['Footer', k => k.startsWith('footer.')],
  ['Pages & policies', k => k.startsWith('page.')],
  ['Log in & sign up', k => k.startsWith('auth.')],
  ['Size guide', k => k.startsWith('size.')],
];

const LONG = /^(body|blurb|text|quote|a|description|note|excerpt)$/i;
const label = key => key.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());

function Field({ name, value, onChange, depth = 0 }) {
  if (typeof value === 'boolean') {
    return (
      <label className="adm-row" style={{ gap: 7, marginBottom: 12 }}>
        <input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} />
        <span>{label(name)}</span>
      </label>
    );
  }

  if (typeof value === 'number') {
    return (
      <div className="adm-field">
        <label className="adm-label">{label(name)}</label>
        <input type="number" className="adm-input" value={value} onChange={e => onChange(Number(e.target.value) || 0)} />
      </div>
    );
  }

  if (typeof value === 'string') {
    const long = LONG.test(name) || value.length > 90;
    return (
      <div className="adm-field">
        <label className="adm-label">{label(name)}</label>
        {long
          ? <textarea className="adm-textarea" value={value} onChange={e => onChange(e.target.value)} />
          : <input className="adm-input" value={value} onChange={e => onChange(e.target.value)} />}
      </div>
    );
  }

  if (Array.isArray(value)) {
    // a plain list of strings edits as one-per-line
    if (value.every(v => typeof v === 'string')) {
      return (
        <div className="adm-field">
          <label className="adm-label">{label(name)} <span className="adm-muted">(one per line)</span></label>
          <textarea
            className="adm-textarea"
            value={value.join('\n')}
            onChange={e => onChange(e.target.value.split('\n').filter(l => l.trim() !== ''))}
          />
        </div>
      );
    }
    // a list of objects becomes a repeating group
    return (
      <div className="adm-field">
        <label className="adm-label">{label(name)}</label>
        {value.map((entry, i) => (
          <div key={i} style={{ border: '1px solid var(--a-line)', borderRadius: 8, padding: 14, marginBottom: 10 }}>
            <div className="adm-row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <strong className="adm-muted">{label(name)} {i + 1}</strong>
              <button type="button" className="adm-btn adm-btn--danger"
                onClick={() => onChange(value.filter((_, n) => n !== i))}>Remove</button>
            </div>
            <Field
              name="" value={entry} depth={depth + 1}
              onChange={next => onChange(value.map((v, n) => (n === i ? next : v)))}
            />
          </div>
        ))}
        <button type="button" className="adm-btn adm-btn--ghost"
          onClick={() => {
            const template = value[0];
            const blank = template && typeof template === 'object'
              ? Object.fromEntries(Object.entries(template).map(([k, v]) =>
                  [k, Array.isArray(v) ? [] : typeof v === 'number' ? 0 : typeof v === 'boolean' ? false : '']))
              : '';
            onChange([...value, blank]);
          }}>
          + Add
        </button>
      </div>
    );
  }

  if (value && typeof value === 'object') {
    return (
      <div style={depth === 0 ? undefined : { display: 'grid', gap: 2 }}>
        {name && depth > 0 && <label className="adm-label">{label(name)}</label>}
        {Object.entries(value).map(([k, v]) => (
          <Field key={k} name={k} value={v} depth={depth + 1}
                 onChange={next => onChange({ ...value, [k]: next })} />
        ))}
      </div>
    );
  }

  return null;
}

export default function AdminContent() {
  const [content, setContent] = useState(null);
  const [draft, setDraft] = useState({});
  const [open, setOpen] = useState(null);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [flashNode, say] = useFlash();

  useEffect(() => {
    api.content()
      .then(data => {
        setContent(data); setDraft(data);
        /* ?key=home.video (from Homepage layout's "Edit"): that block, open */
        const key = new URLSearchParams(window.location.search).get('key');
        if (key && data?.[key] !== undefined) {
          setOpen(key);
          setTimeout(() => document.getElementById(`cb-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
        }
      })
      .catch(err => setError(err.message));
  }, []);

  const grouped = useMemo(() => {
    if (!content) return [];
    // `theme` has its own switch above the blocks (Dark mode for customers),
    // `shop.order` its own page (Product order)
    // `home.heroSlides` its own page (Homepage banners), `home.reviews` too (Homepage reviews),
    // `home.layout` too (Homepage layout)
    const keys = Object.keys(content).filter(k => k !== 'theme' && k !== 'shop.order' && k !== 'home.heroSlides' && k !== 'home.reviews' && k !== 'home.layout').sort();
    const used = new Set();
    const out = GROUPS.map(([title, match]) => {
      const mine = keys.filter(k => match(k));
      mine.forEach(k => used.add(k));
      return [title, mine];
    }).filter(([, keys]) => keys.length);
    const rest = keys.filter(k => !used.has(k));
    if (rest.length) out.push(['Other', rest]);
    return out;
  }, [content]);

  async function save(key) {
    setSaving(key);
    try {
      await api.saveContent(key, draft[key]);
      setContent(c => ({ ...c, [key]: draft[key] }));
      say('Saved — the storefront updates within 30 seconds');
    } catch (err) {
      say(err.message, true);
    } finally {
      setSaving('');
    }
  }

  /* Dark mode for customers: on (the default, also while never set), the
     storefront's menu has the light / dark switch; off, it is gone and every
     visitor sees the light site. Saved as the `theme` block straight away. */
  const darkOn = content?.theme?.customerDarkMode !== false;
  async function setDarkMode(on) {
    const value = { ...(content.theme || {}), customerDarkMode: on };
    setSaving('theme');
    try {
      await api.saveContent('theme', value);
      setContent(c => ({ ...c, theme: value }));
      setDraft(d => ({ ...d, theme: value }));
      say(on ? 'Dark mode is offered to customers — the storefront updates within 30 seconds'
             : 'Dark mode is off for customers — the storefront updates within 30 seconds');
    } catch (err) {
      say(err.message, true);
    } finally {
      setSaving('');
    }
  }

  const dirty = key => JSON.stringify(draft[key]) !== JSON.stringify(content?.[key]);

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!content) return <p className="adm-muted">Loading…</p>;

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Page content</h1>
          <p className="adm-muted">
            Every block of copy on the storefront. Edit, save, and the page picks it up within 30 seconds.
          </p>
        </div>
      </div>

      <div className="adm-panel st-result" style={{ marginTop: 0, marginBottom: 20 }}>
        <p>
          <b>Looking for the phone number, email, address, announcement bar, delivery prices or the sale popup?</b>{' '}
          They are easier in <a href="/admin/settings">Settings</a>, which also changes every other copy on the website
          for you. To change one word or number on every page at once, use Settings › Find and change words.
        </p>
      </div>

      <div className="adm-panel">
        <h2>Dark mode for customers</h2>
        <label className="adm-row" style={{ gap: 8, marginTop: 10 }}>
          <input type="checkbox" checked={darkOn} disabled={saving === 'theme'}
                 onChange={e => setDarkMode(e.target.checked)} />
          <span><strong>Let customers switch the website to dark mode</strong></span>
        </label>
        <p className="adm-muted" style={{ margin: '8px 0 0' }}>
          On: a “Dark mode” switch is in the website’s menu. Off: the switch is hidden and everyone sees the
          light website, including customers who chose dark mode before. Saves as soon as you tick or untick it.
        </p>
      </div>

      {grouped.map(([title, keys]) => (
        <div className="adm-panel" key={title}>
          <h2>{title}</h2>
          {keys.map(key => (
            <div key={key} id={`cb-${key}`} style={{ borderTop: '1px solid var(--a-line)', paddingTop: 12, marginTop: 12 }}>
              <div className="adm-row" style={{ justifyContent: 'space-between' }}>
                <button type="button" className="adm-row" style={{ gap: 8, fontWeight: 600 }}
                  onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key}>
                  <span aria-hidden="true">{open === key ? '▾' : '▸'}</span>
                  <code>{key}</code>
                  {dirty(key) && <span className="adm-pill adm-pill--pending">unsaved</span>}
                </button>
                {open === key && (
                  <button type="button" className="adm-btn" onClick={() => save(key)} disabled={saving === key || !dirty(key)}>
                    {saving === key ? 'Saving…' : 'Save'}
                  </button>
                )}
              </div>
              {open === key && (
                <div style={{ marginTop: 14 }}>
                  <Field
                    name={key}
                    value={draft[key]}
                    onChange={next => setDraft(d => ({ ...d, [key]: next }))}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
