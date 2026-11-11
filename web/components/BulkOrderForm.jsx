'use client';

import { useRef, useState } from 'react';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { useT } from '../lib/i18n/client';
import { serverText } from '../lib/i18n/config';

/**
 * A bulk order enquiry.
 *
 * It goes through /api/messages, the same inbox the contact form fills, so the
 * enquiry lands where someone is already looking rather than in a second place
 * nobody has been told to check. The fields are flattened into the message
 * body, which is what makes that possible without a new table.
 *
 * It is an enquiry, not a checkout. Twenty coveralls for a crew is a
 * conversation about sizes, lead time and price, and pretending otherwise
 * would put someone through a card form for a number we have not quoted yet.
 *
 * One file can go with it -- a purchase order, a size list, a logo -- as a
 * PDF or an image up to 8MB. It is checked here so the customer hears about
 * a wrong file at once, and checked again, properly, on the server, which
 * keeps it out of public reach (admin only, from the Messages inbox).
 */

const INDUSTRIES = [
  'Cold storage & freezers', 'Food processing', 'Construction & job sites',
  'Logistics & distribution', 'Outdoor work', 'Utilities & energy',
  'Oil & gas', 'Agriculture', 'Public sector',
];
const FILE_MAX = 8 * 1024 * 1024;
const FILE_OK = /\.(pdf|jpe?g|png|webp)$/i;
const fileSize = n => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

const EMPTY = {
  name: '', company: '', email: '', phone: '', industry: '',
  products: '', quantity: '', needBy: '', notes: '',
};

export default function BulkOrderForm({ products = [] }) {
  const t = useT();
  const [v, setV] = useState(EMPTY);
  const [state, setState] = useState('idle');
  const [message, setMessage] = useState('');
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const fileRef = useRef(null);

  const set = (k, val) => setV(prev => ({ ...prev, [k]: val }));

  const pickFile = f => {
    setFileError('');
    if (!f) { setFile(null); return; }
    if (!FILE_OK.test(f.name)) { setFileError(t('That file type cannot be attached. Use a PDF or an image (JPG, PNG or WebP).')); setFile(null); if (fileRef.current) fileRef.current.value = ''; return; }
    if (f.size > FILE_MAX) { setFileError(t('That file is {size}. The limit is 8 MB.', { size: fileSize(f.size) })); setFile(null); if (fileRef.current) fileRef.current.value = ''; return; }
    setFile(f);
  };
  const clearFile = () => { setFile(null); setFileError(''); if (fileRef.current) fileRef.current.value = ''; };

  async function onSubmit(e) {
    e.preventDefault();
    if (state === 'sending') return;
    setState('sending');
    try {
      const body = [
        `Company: ${v.company || '—'}`,
        `Industry: ${v.industry || '—'}`,
        `Phone: ${v.phone || '—'}`,
        `Products: ${v.products || '—'}`,
        `Quantity: ${v.quantity || '—'}`,
        `Needed by: ${v.needBy || '—'}`,
        `Attachment: ${file ? file.name : '—'}`,
        '',
        'Instructions:',
        v.notes || '(none)',
      ].join('\n');

      // multipart, so the file can travel with it
      const form = new FormData();
      form.set('name', v.name);
      form.set('email', v.email);
      form.set('subject', `Bulk order enquiry — ${v.company || v.name}`);
      form.set('body', body);
      if (file) form.set('file', file);
      const res = await fetch('/api/messages', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(serverText(t, data.error) || t('That did not send. Try again, or call us.'));
      setState('done');
      setMessage(t('Thank you — we have it. Someone will come back with sizes, lead time and a price, usually the same business day.'));
      setV(EMPTY);
      clearFile();
    } catch (err) {
      setState('error');
      setMessage(err.message);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      {message && (
        <div className={`notice notice--${state === 'error' ? 'error' : 'success'}`} role="status" style={{ marginBottom: 22 }}>
          {message}
        </div>
      )}

      <div className="form-grid">
        <label className="field">
          <span>{t('Your name *')}</span>
          <input value={v.name} onChange={e => set('name', e.target.value)} autoComplete="name" required />
        </label>
        <label className="field">
          <span>{t('Company or crew')}</span>
          <input value={v.company} onChange={e => set('company', e.target.value)} autoComplete="organization" />
        </label>
        <label className="field">
          <span>{t('Email address *')}</span>
          <input type="email" value={v.email} onChange={e => set('email', e.target.value)} autoComplete="email" required />
        </label>
        <label className="field">
          <span>{t('Phone')} <em className="field__opt">{t('(optional)')}</em></span>
          <input type="tel" value={v.phone} onChange={e => set('phone', e.target.value)} autoComplete="tel" />
        </label>

        <label className="field field--full">
          <span>{t('Industry')}</span>
          {/* suggestions, not a fixed list: type anything */}
          <input
            value={v.industry}
            onChange={e => set('industry', e.target.value)}
            list="bulk-industries"
            placeholder={t('e.g. Cold storage, construction, food processing')}
            autoComplete="off"
          />
          <datalist id="bulk-industries">
            {INDUSTRIES.map(i => <option key={i} value={t(i)} />)}
          </datalist>
        </label>

        <div className="field field--full">
          <span className="field__head">
            <label htmlFor="bulk-products-input">{t('What do you need?')}</label>
            {/* a new tab, so a half-filled form is not lost */}
            <Link href="/shop" target="_blank" rel="noopener" className="field__tag">
              {t('Browse the shop')}<Icon name="arrow" size={13} />
            </Link>
          </span>
          {/* A list, not a picker: a bulk order is usually several products in
              several sizes, which a single select cannot express. */}
          <input
            id="bulk-products-input"
            value={v.products}
            onChange={e => set('products', e.target.value)}
            list="bulk-products"
            placeholder={t('e.g. CHILL-BLOC® Coveralls with Hood, Coldshield Gloves')}
          />
          <datalist id="bulk-products">
            {products.map(p => <option key={p.slug} value={p.title} />)}
          </datalist>
        </div>

        <label className="field">
          <span>{t('Roughly how many?')}</span>
          <input
            value={v.quantity}
            onChange={e => set('quantity', e.target.value)}
            inputMode="numeric"
            placeholder={t('e.g. 25')}
          />
        </label>
        <label className="field">
          <span>{t('Needed by')}</span>
          <input type="date" value={v.needBy} onChange={e => set('needBy', e.target.value)} />
        </label>

        <label className="field field--full">
          <span>{t('Instructions')}</span>
          <textarea
            value={v.notes}
            onChange={e => set('notes', e.target.value)}
            placeholder={t('Sizes if you have them, logo or embroidery, delivery address, purchase order process…')}
          />
        </label>

        <div className="field field--full">
          <span id="bulk-file-label">{t('Attach a file')} <em className="field__opt">{t('(optional)')}</em></span>
          <div className={`filepick${file ? ' has-file' : ''}${fileError ? ' has-error' : ''}`}>
            <input
              ref={fileRef} id="bulk-file" type="file" className="filepick__input"
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              aria-labelledby="bulk-file-label" aria-describedby="bulk-file-hint"
              onChange={e => pickFile(e.target.files?.[0])}
            />
            {file ? (
              <div className="filepick__chosen">
                <span className="filepick__icon" aria-hidden="true">{/\.pdf$/i.test(file.name) ? 'PDF' : 'IMG'}</span>
                <span className="filepick__name">{file.name}</span>
                <span className="filepick__size">{fileSize(file.size)}</span>
                <button type="button" className="filepick__remove" onClick={clearFile} aria-label={t('Remove {name}', { name: file.name })}>
                  <Icon name="close" size={14} />
                </button>
              </div>
            ) : (
              <label htmlFor="bulk-file" className="filepick__drop">
                <Icon name="plus" size={18} />
                <span><strong>{t('Choose a file')}</strong> {t('or drop it here')}</span>
              </label>
            )}
          </div>
          <span className="field__hint" id="bulk-file-hint">
            {fileError || t('A purchase order, a size list or your logo. PDF, JPG, PNG or WebP, up to 8 MB.')}
          </span>
        </div>
      </div>

      <button type="submit" className="btn" style={{ marginTop: 22 }} disabled={state === 'sending'}>
        {state === 'sending' ? t('Sending…') : t('Send the enquiry')}<Icon name="arrow" size={16} />
      </button>
    </form>
  );
}
