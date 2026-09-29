'use client';

import { useState } from 'react';
import Icon from './Icon';

export default function ContactForm() {
  const [values, setValues] = useState({ name: '', email: '', subject: '', body: '' });
  const [state, setState] = useState('idle');
  const [message, setMessage] = useState('');

  const set = (k, v) => setValues(prev => ({ ...prev, [k]: v }));

  async function onSubmit(e) {
    e.preventDefault();
    if (state === 'sending') return;
    setState('sending');
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'That did not send. Try again.');
      setState('done');
      setMessage('Thank you — we will come back to you, usually the same business day.');
      setValues({ name: '', email: '', subject: '', body: '' });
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
          <span>Your name *</span>
          <input value={values.name} onChange={e => set('name', e.target.value)} autoComplete="name" required />
        </label>
        <label className="field">
          <span>Email address *</span>
          <input type="email" value={values.email} onChange={e => set('email', e.target.value)} autoComplete="email" required />
        </label>
        <label className="field field--full">
          <span>Subject</span>
          <input value={values.subject} onChange={e => set('subject', e.target.value)} placeholder="Sizing, a bulk order, a return…" />
        </label>
        <label className="field field--full">
          <span>Message *</span>
          <textarea value={values.body} onChange={e => set('body', e.target.value)} required />
        </label>
      </div>
      <button type="submit" className="btn" style={{ marginTop: 22 }} disabled={state === 'sending'}>
        {state === 'sending' ? 'Sending…' : 'Send message'}<Icon name="arrow" size={16} />
      </button>
    </form>
  );
}
