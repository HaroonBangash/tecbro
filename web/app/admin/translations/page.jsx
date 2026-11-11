'use client';

/**
 * Spanish: the shop's own words on the Spanish site (/es).
 *
 * Every piece of text a visitor reads that comes from this admin -- product
 * names and descriptions, categories, page content, the journal, the policies
 * -- with its Spanish beside it. Spanish pages show the Spanish; anything
 * without one shows in English.
 *
 * Translations follow the English word for word: change a product's English
 * name and the old Spanish no longer matches it, so that line turns up here
 * under "Needs Spanish" until it is translated again.
 *
 * The site's own labels (buttons, menus, checkout) are translated in the
 * code (web/lib/i18n/es), not here.
 */
import { useEffect, useMemo, useState } from 'react';
import { api } from '../../../lib/admin';
import { useFlash } from '../../../components/admin/Flash';

const TABS = [['missing', 'Needs Spanish'], ['edited', 'Changed here'], ['all', 'All']];
const AREAS = [['', 'Everything'], ['product', 'Products'], ['category', 'Categories'], ['content', 'Page content'], ['journal', 'Journal'], ['homepage rail', 'Homepage rail']];
const PAGE = 40;

function Row({ item, onSaved, say }) {
  const [text, setText] = useState(item.target);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setText(item.target); }, [item.target]);
  const long = item.source.length > 90 || item.source.includes('\n');
  const dirty = text.trim() !== item.target.trim();

  async function save(value) {
    setBusy(true);
    try {
      const r = await api.saveTranslation(item.source, value);
      say(value.trim() ? 'Saved: the Spanish site shows it now.' : item.shipped ? 'Back to the original translation.' : 'Removed: it shows in English.');
      onSaved(item.source, r.target, !!value.trim());
    } catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }

  return (
    <li className="adm-tr">
      <div className="adm-tr__en">
        <span className="adm-tr__lang">English</span>
        <p>{item.source}</p>
        <p className="adm-muted adm-tr__where">{item.where.slice(0, 3).join(' · ')}{item.where.length > 3 ? ` · +${item.where.length - 3} more` : ''}</p>
      </div>
      <div className="adm-tr__es">
        <label className="adm-tr__lang" htmlFor={`tr-${item.source.length}-${item.where[0]}`}>Spanish</label>
        {long
          ? <textarea id={`tr-${item.source.length}-${item.where[0]}`} className="adm-textarea" lang="es" value={text}
                      rows={Math.min(10, Math.ceil(item.source.length / 70) + 1)} onChange={e => setText(e.target.value)} />
          : <input id={`tr-${item.source.length}-${item.where[0]}`} className="adm-input" lang="es" value={text}
                   onChange={e => setText(e.target.value)} />}
        <div className="adm-row" style={{ marginTop: 8 }}>
          <button type="button" className="adm-btn" disabled={busy || !dirty || !text.trim()} onClick={() => save(text)}>Save</button>
          {item.edited && (
            <button type="button" className="adm-btn adm-btn--ghost" disabled={busy} onClick={() => save('')}
                    title={item.shipped ? 'Use the translation that came with the site' : 'Show this in English'}>
              {item.shipped ? 'Undo my change' : 'Remove'}
            </button>
          )}
          {!item.target && <span className="adm-pill adm-pill--pending">Shows in English</span>}
          {item.edited && <span className="adm-pill adm-pill--completed">Changed here</span>}
        </div>
      </div>
    </li>
  );
}

export default function AdminTranslations() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('missing');
  const [area, setArea] = useState('');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [flashNode, say] = useFlash();

  useEffect(() => { api.translations().then(setData).catch(err => setError(err.message)); }, []);
  useEffect(() => { setShown(PAGE); }, [tab, area, q]);

  const onSaved = (source, target, edited) => setData(d => ({
    ...d,
    items: d.items.map(i => (i.source === source ? { ...i, target, edited } : i)),
  }));

  const counts = useMemo(() => {
    const items = data?.items || [];
    return { missing: items.filter(i => !i.target).length, edited: items.filter(i => i.edited).length, all: items.length };
  }, [data]);

  const list = useMemo(() => {
    const words = q.trim().toLowerCase();
    return (data?.items || []).filter(i =>
      (tab === 'all' || (tab === 'missing' ? !i.target : i.edited))
      && (!area || i.where.some(w => w.startsWith(area)))
      && (!words || i.source.toLowerCase().includes(words) || i.target.toLowerCase().includes(words)));
  }, [data, tab, area, q]);

  if (error) return <div className="notice notice--error">{error}</div>;

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Spanish</h1>
          <p className="adm-muted">
            The shop&apos;s words on the Spanish site (<a href="/es" target="_blank" rel="noreferrer">/es ↗</a>): products, categories,
            page content and the journal. Anything without Spanish shows in English there. When you change something&apos;s
            English, it comes back here under &ldquo;Needs Spanish&rdquo;.
          </p>
        </div>
      </div>

      <div className="adm-row adm-tabs" role="tablist" aria-label="Which texts">
        {TABS.map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={tab === value}
                  className={`adm-btn ${tab === value ? '' : 'adm-btn--ghost'}`} onClick={() => setTab(value)}>
            {label} ({counts[value]})
          </button>
        ))}
      </div>
      <div className="adm-row" style={{ margin: '12px 0' }}>
        <select className="adm-select" style={{ width: 'auto' }} value={area} onChange={e => setArea(e.target.value)} aria-label="Where">
          {AREAS.map(([v, l]) => <option key={l} value={v}>{l}</option>)}
        </select>
        <input className="adm-input" style={{ maxWidth: 320 }} type="search" placeholder="Search English or Spanish"
               value={q} onChange={e => setQ(e.target.value)} aria-label="Search" />
      </div>

      <div className="adm-panel">
        {!data ? <p className="adm-muted">Loading…</p> : !list.length ? (
          <p className="adm-empty">{tab === 'missing' && !q && !area ? 'Everything has Spanish.' : 'Nothing here.'}</p>
        ) : (
          <>
            <ul className="adm-trs">
              {list.slice(0, shown).map(item => <Row key={item.source} item={item} onSaved={onSaved} say={say} />)}
            </ul>
            {list.length > shown && (
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setShown(s => s + PAGE)}>
                Show more ({list.length - shown} left)
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}
