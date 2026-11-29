'use client';

import { useState } from 'react';

export const BLANK_LEAD = {
  company: '', contact: '', title: '', email: '', phone: '', website: '', industry: 'general',
  city: '', state: '', crewSize: '', tags: '', source: '', notes: '',
};

/** a business's details: adding one, or editing one on its page */
export default function LeadForm({ initial = BLANK_LEAD, industries = [], onSave, onCancel, saveLabel = 'Save' }) {
  const [f, setF] = useState(() => ({ ...BLANK_LEAD, ...initial, tags: Array.isArray(initial.tags) ? initial.tags.join(', ') : initial.tags || '', crewSize: initial.crewSize ?? '' }));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setF(x => ({ ...x, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })); };

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try { await onSave(f); }
    catch (err) {
      const fe = err.fields || {};
      setErrors({ ...fe, crewSize: fe.crew_size, form: Object.keys(fe).length ? '' : err.message });
    } finally { setBusy(false); }
  }

  const field = (k, label, props = {}) => (
    <div className="adm-field">
      <label className="adm-label" htmlFor={`lf-${k}`}>{label}</label>
      <input id={`lf-${k}`} className="adm-input" value={f[k] ?? ''} onChange={e => set(k, e.target.value)} {...props} />
      {errors[k] && <p className="adm-error">{errors[k]}</p>}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate>
      <div className="adm-grid">
        {field('company', 'Business name *', { required: true })}
        <div className="adm-field">
          <label className="adm-label" htmlFor="lf-industry">Trade</label>
          <select id="lf-industry" className="adm-select" value={f.industry} onChange={e => set('industry', e.target.value)}>
            {industries.map(i => <option key={i.key} value={i.key}>{i.label}</option>)}
          </select>
        </div>
        {field('contact', 'Contact name', { placeholder: 'e.g. Maria Lopez' })}
        {field('title', 'Their job title', { placeholder: 'e.g. Operations manager' })}
        {field('email', 'Email', { type: 'email', placeholder: 'name@business.com' })}
        {field('phone', 'Phone', { type: 'tel' })}
        {field('website', 'Website', { placeholder: 'business.com' })}
        {field('crewSize', 'Crew size', { type: 'number', min: 1, placeholder: 'People working in the cold' })}
        {field('city', 'City')}
        {field('state', 'State', { placeholder: 'e.g. NJ' })}
        {field('tags', 'Tags', { placeholder: 'comma separated, e.g. nj, trade-show' })}
        {field('source', 'Source', { placeholder: 'e.g. referral, Google Maps' })}
      </div>
      <div className="adm-field">
        <label className="adm-label" htmlFor="lf-notes">Notes (only you see these; never sent to the AI)</label>
        <textarea id="lf-notes" className="adm-textarea" value={f.notes} onChange={e => set('notes', e.target.value)} />
      </div>
      {errors.form && <p className="adm-error">{errors.form}</p>}
      <div className="adm-row">
        <button type="submit" className="adm-btn" disabled={busy}>{busy ? 'Saving…' : saveLabel}</button>
        {onCancel && <button type="button" className="adm-btn adm-btn--ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
