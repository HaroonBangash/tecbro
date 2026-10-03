'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Icon from './Icon';

/**
 * Log in, or create an account.
 *
 * The site has no customer accounts: the users table is the admin's, orders
 * are found by reference and email, and nothing in the basket or the checkout
 * knows who you are. So this is the interface and not the mechanism -- it
 * shows the flow, validates what it can on the client, and says plainly that
 * it is not connected rather than pretending to sign anyone in.
 *
 * Wiring it up later means replacing one submit handler per form; everything
 * else here is the part that would be kept.
 */
export default function AccountPanel({ onClose }) {
  const [mode, setMode] = useState('login');     // 'login' | 'signup'
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState('');
  const panel = useRef(null);
  const first = useRef(null);

  /* Escape closes it, a click outside closes it, and focus starts inside --
     the same rules the basket drawer follows. */
  useEffect(() => {
    first.current?.focus();
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    const onDown = e => { if (panel.current && !panel.current.contains(e.target)) onClose(); };
    window.addEventListener('keydown', onKey);
    // pointerdown, not click: a click fires after the button that opened this
    // one has already toggled it shut and open again
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [onClose]);

  const submit = e => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const next = {};
    const email = String(form.get('email') || '').trim();
    const password = String(form.get('password') || '');

    if (!email) next.email = 'Email address is required.';
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) next.email = 'That email address does not look right.';
    if (!password) next.password = 'Password is required.';
    else if (mode === 'signup' && password.length < 8) next.password = 'Use at least 8 characters.';
    if (mode === 'signup' && !String(form.get('name') || '').trim()) next.name = 'Name is required.';

    setErrors(next);
    if (Object.keys(next).length) return;

    /* Nothing to submit to. Said out loud rather than faked with a spinner and
       a success message that would be a lie. */
    setDone(mode === 'login'
      ? 'Accounts are not switched on yet. Track an order with its reference and email instead.'
      : 'Accounts are not switched on yet, so nothing was created. Your order confirmation email is the record for now.');
  };

  const field = (name, label, type = 'text', extra = {}) => (
    <label className={`field${errors[name] ? ' field--error' : ''}`}>
      <span>{label}</span>
      <input name={name} type={type} {...extra} />
      {errors[name] && <span className="field__error">{errors[name]}</span>}
    </label>
  );

  return (
    <div className="acct__panel" ref={panel} role="dialog" aria-label={mode === 'login' ? 'Log in' : 'Create an account'}>
      <div className="acct__tabs" role="tablist">
        <button
          type="button" role="tab" ref={first}
          aria-selected={mode === 'login'}
          className={mode === 'login' ? 'is-on' : ''}
          onClick={() => { setMode('login'); setErrors({}); setDone(''); }}
        >Log in</button>
        <button
          type="button" role="tab"
          aria-selected={mode === 'signup'}
          className={mode === 'signup' ? 'is-on' : ''}
          onClick={() => { setMode('signup'); setErrors({}); setDone(''); }}
        >Sign up</button>
      </div>

      {done ? (
        <div className="acct__body">
          <p className="notice">{done}</p>
          <Link href="/order-tracking" className="btn btn--block btn--sm" onClick={onClose}>
            Track an order<Icon name="arrow" size={15} />
          </Link>
        </div>
      ) : (
        <form className="acct__body" onSubmit={submit} noValidate>
          {mode === 'signup' && field('name', 'Name', 'text', { autoComplete: 'name' })}
          {field('email', 'Email', 'email', { autoComplete: 'email' })}
          {field('password', 'Password', 'password',
            { autoComplete: mode === 'login' ? 'current-password' : 'new-password' })}

          <button type="submit" className="btn btn--block btn--sm">
            {mode === 'login' ? 'Log in' : 'Create account'}
          </button>

          <p className="acct__alt">
            {mode === 'login' ? (
              <>New here? <button type="button" onClick={() => { setMode('signup'); setErrors({}); }}>Create an account</button></>
            ) : (
              <>Already have one? <button type="button" onClick={() => { setMode('login'); setErrors({}); }}>Log in</button></>
            )}
          </p>
        </form>
      )}
    </div>
  );
}
