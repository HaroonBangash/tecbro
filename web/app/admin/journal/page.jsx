'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../../../lib/admin';
import { formatDate } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';

const BLANK = {
  slug: '', title: '', category: 'Buying Guides', excerpt: '', image: '',
  body: [{ type: 'text', text: '' }], published: true, position: 0,
};

/** Body blocks are either a heading or a paragraph — the same shape the site renders. */
function BodyEditor({ blocks, onChange }) {
  return (
    <div>
      <label className="adm-label">Body</label>
      {blocks.map((b, i) => (
        <div key={i} className="adm-row" style={{ alignItems: 'flex-start', marginBottom: 8 }}>
          <select
            className="adm-select" style={{ width: 118 }}
            value={b.type}
            onChange={e => onChange(blocks.map((x, n) => (n === i ? { ...x, type: e.target.value } : x)))}
            aria-label={`Block ${i + 1} type`}
          >
            <option value="text">Paragraph</option>
            <option value="heading">Heading</option>
          </select>
          <textarea
            className="adm-textarea"
            style={{ minHeight: b.type === 'heading' ? 44 : 96, flex: 1 }}
            value={b.text}
            onChange={e => onChange(blocks.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)))}
            aria-label={`Block ${i + 1} text`}
          />
          <button type="button" className="adm-btn adm-btn--danger"
            onClick={() => onChange(blocks.filter((_, n) => n !== i))}>×</button>
        </div>
      ))}
      <div className="adm-row">
        <button type="button" className="adm-btn adm-btn--ghost"
          onClick={() => onChange([...blocks, { type: 'text', text: '' }])}>+ Paragraph</button>
        <button type="button" className="adm-btn adm-btn--ghost"
          onClick={() => onChange([...blocks, { type: 'heading', text: '' }])}>+ Heading</button>
      </div>
    </div>
  );
}

export default function AdminJournal() {
  const [articles, setArticles] = useState(null);
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [flashNode, say] = useFlash();

  const load = () => api.journal().then(setArticles).catch(err => setError(err.message));
  useEffect(() => { load(); }, []);

  const set = (k, v) => setEditing(a => ({ ...a, [k]: v }));

  async function save() {
    setSaving(true);
    try {
      if (creating) await api.createArticle(editing);
      else await api.saveArticle(editing.originalSlug || editing.slug, editing);
      say('Saved');
      setEditing(null); setCreating(false);
      load();
    } catch (err) {
      say(err.message, true);
    } finally {
      setSaving(false);
    }
  }

  async function remove(article) {
    if (!window.confirm(`Delete "${article.title}"? This cannot be undone.`)) return;
    try {
      await api.deleteArticle(article.slug);
      say('Deleted');
      load();
    } catch (err) {
      say(err.message, true);
    }
  }

  if (error) return <div className="notice notice--error">{error}</div>;

  if (editing) {
    return (
      <>
        {flashNode}
        <div className="adm-head">
          <div><h1>{creating ? 'New article' : editing.title}</h1></div>
          <div className="adm-row">
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => { setEditing(null); setCreating(false); }}>
              Cancel
            </button>
            <button type="button" className="adm-btn" onClick={save} disabled={saving}>
              {saving ? 'Saving…' : 'Save article'}
            </button>
          </div>
        </div>

        <div className="adm-panel">
          <div className="adm-grid">
            <div className="adm-field">
              <label className="adm-label">Title *</label>
              <input className="adm-input" value={editing.title}
                onChange={e => {
                  set('title', e.target.value);
                  if (creating) set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
                }} />
            </div>
            <div className="adm-field">
              <label className="adm-label">Slug *</label>
              <input className="adm-input" value={editing.slug} onChange={e => set('slug', e.target.value)} />
            </div>
            <div className="adm-field">
              <label className="adm-label">Category</label>
              <input className="adm-input" value={editing.category} onChange={e => set('category', e.target.value)} />
            </div>
            <div className="adm-field">
              <label className="adm-label">Featured image</label>
              <input className="adm-input" value={editing.image} onChange={e => set('image', e.target.value)}
                placeholder="chill-bloc-coveralls-with-hood-1" />
              <p className="adm-muted" style={{ marginTop: 5 }}>
                A product image name, or <code>uploads/your-file.jpg</code>.
              </p>
            </div>
          </div>

          <div className="adm-field">
            <label className="adm-label">Excerpt</label>
            <textarea className="adm-textarea" value={editing.excerpt} onChange={e => set('excerpt', e.target.value)} />
          </div>

          <label className="adm-row" style={{ gap: 7, marginBottom: 16 }}>
            <input type="checkbox" checked={editing.published} onChange={e => set('published', e.target.checked)} />
            <span>Published</span>
          </label>

          <BodyEditor blocks={editing.body || []} onChange={v => set('body', v)} />
        </div>
      </>
    );
  }

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Journal</h1>
          <p className="adm-muted">{articles ? `${articles.length} articles` : 'Loading…'}</p>
        </div>
        <button type="button" className="adm-btn"
          onClick={() => { setCreating(true); setEditing({ ...BLANK }); }}>+ New article</button>
      </div>

      <div className="adm-panel">
        {!articles ? <p className="adm-muted">Loading…</p> : !articles.length ? (
          <p className="adm-empty">No articles yet.</p>
        ) : (
          <div className="adm-scroll">
            <table className="adm-table">
              <thead><tr><th>Title</th><th>Category</th><th>Published</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {articles.map(a => (
                  <tr key={a.slug}>
                    <td><strong>{a.title}</strong><div className="adm-muted"><code>{a.slug}</code></div></td>
                    <td>{a.category}</td>
                    <td className="adm-muted">{formatDate(a.publishedAt)}</td>
                    <td>
                      <span className={`adm-pill adm-pill--${a.published ? 'completed' : 'draft'}`}>
                        {a.published ? 'live' : 'draft'}
                      </span>
                    </td>
                    <td>
                      <div className="adm-row">
                        {a.published && (
                          <Link href={`/journal/${a.slug}`} target="_blank" className="adm-btn adm-btn--ghost">View ↗</Link>
                        )}
                        <button type="button" className="adm-btn adm-btn--ghost"
                          onClick={() => { setCreating(false); setEditing({ ...a, originalSlug: a.slug }); }}>Edit</button>
                        <button type="button" className="adm-btn adm-btn--danger" onClick={() => remove(a)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
