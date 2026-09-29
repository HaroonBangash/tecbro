'use client';

import { useState } from 'react';
import Icon from './Icon';

export default function NewsletterForm({ buttonText = 'sign up' }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState('idle');   // idle | sending | done | error
  const [message, setMessage] = useState('');

  async function onSubmit(e) {
    e.preventDefault();
    if (state === 'sending') return;
    setState('sending');
    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'That did not work. Try again.');
      setState('done');
      setMessage('You are on the list.');
      setEmail('');
    } catch (err) {
      setState('error');
      setMessage(err.message);
    }
  }

  return (
    <form className="signup" onSubmit={onSubmit} noValidate>
      <label className="sr-only" htmlFor="newsletter-email">Email address</label>
      <div className="signup__row">
        <input
          id="newsletter-email"
          type="email"
          name="email"
          value={email}
          onChange={e => { setEmail(e.target.value); if (state !== 'idle') setState('idle'); }}
          placeholder="Your email address"
          autoComplete="email"
          required
        />
        <button type="submit" className="btn btn--primary btn--sm" disabled={state === 'sending'}>
          {state === 'sending' ? 'Sending…' : buttonText}
          <Icon name="arrow" size={15} />
        </button>
      </div>
      {message && (
        <p className={`signup__msg${state === 'error' ? ' signup__msg--error' : ''}`} role="status">
          {message}
        </p>
      )}
    </form>
  );
}
