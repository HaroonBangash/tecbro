'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import { useSearchParams } from 'next/navigation';
import { useRouter, useT } from '../lib/i18n/client';
import { serverText, serverErrors } from '../lib/i18n/config';
import Icon from './Icon';
import LayeredRibbons from './LayeredRibbons';
import SplitText from './motion/SplitText';
import { useAccount } from '../lib/account';
import { imageUrl } from '../lib/format';

/**
 * The log-in and sign-up pages: a black band with orange ribbons moving
 * through it (LayeredRibbons), the form on the left and, on a computer, a photograph panel on the right with a few
 * points and statements that step through with the arrows (content:
 * auth.panel). Email and password, or Google, Facebook or Apple -- those go
 * to the server, which does the provider's sign-in and comes back here with
 * an error if it could not (routes/account.js).
 */
const ERRORS = {
  cancelled: 'Sign-in was cancelled.',
  expired: 'That sign-in was interrupted or took too long. Please try again.',
  failed: 'We could not complete the sign-in. Please try again.',
};
const NAMES = { google: 'Google', facebook: 'Facebook', apple: 'Apple' };
function errorText(code, t) {
  if (!code) return '';
  if (ERRORS[code]) return t(ERRORS[code]);
  const [p, why] = code.split(/-(.+)/);
  const n = NAMES[p];
  if (!n) return t(ERRORS.failed);
  if (why === 'off') return t('Sign-in with {n} is not switched on yet. Please use your email and password for now.', { n });
  if (why === 'no-email') return t('{n} did not share an email address with us, and an account needs one. Please sign up with your email instead.', { n });
  if (why === 'unverified') return t('An account with that email already exists. Please log in with your password.');
  return t(ERRORS.failed);
}
/* only somewhere on this site */
const safeNext = n => (n && /^\/(?!\/)/.test(n) ? n : '/account');

export default function AuthPage({ mode, panel = {}, providers = {} }) {
  const signup = mode === 'signup';
  const router = useRouter();
  const t = useT();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const { setCustomer } = useAccount();

  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [forgot, setForgot] = useState(false);
  const providerError = errorText(params.get('error'), t);
  /* the page is cached for a few seconds; ask again so a provider just set up (or removed) in the admin shows at once */
  const [live, setLive] = useState(providers);
  /* the sign-up offer, when one is on (welcome.js): said under the heading */
  const [offer, setOffer] = useState(null);
  useEffect(() => {
    if (!signup) return;
    fetch('/api/welcome', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => setOffer(j?.offer || null)).catch(() => {});
  }, [signup]);
  useEffect(() => {
    fetch('/api/auth/providers', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => j && setLive(j)).catch(() => {});
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    if (busy) return;
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const local = {};
    if (signup && !String(f.name || '').trim()) local.name = t('Please enter your name.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(f.email || '').trim())) local.email = t('Please enter a valid email address.');
    if (!f.password) local.password = t('Please enter your password.');
    else if (signup && String(f.password).length < 8) local.password = t('Use at least 8 characters.');
    setErrors(local);
    if (Object.keys(local).length) return;

    setBusy(true);
    try {
      const r = await fetch(`/api/account/${signup ? 'register' : 'login'}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify(f),
      });
      const data = await r.json();
      if (!r.ok) { setErrors(serverErrors(t, data.errors) || { form: t('Something went wrong. Please try again.') }); return; }
      setCustomer(data.customer);
      router.push(next);
    } catch {
      setErrors({ form: t('We could not reach the server. Check your connection and try again.') });
    } finally {
      setBusy(false);
    }
  }

  const field = (name, label, type, placeholder, { toggle, ...extra } = {}) => (
    <label className={`auth__field${errors[name] ? ' is-bad' : ''}`}>
      <span>{label}</span>
      <span className="auth__input">
        <input name={name} type={type} placeholder={placeholder} aria-invalid={!!errors[name]} {...extra} />
        {toggle}
      </span>
      {errors[name] && <span className="auth__err">{errors[name]}</span>}
    </label>
  );
  /* back to the page in its own language after signing in */
  const nextQ = `?next=${encodeURIComponent(t.href(next))}`;
  const social = [['google', GoogleMark], ['facebook', FacebookMark], ['apple', AppleMark]].filter(([p]) => live?.[p]);

  return (
    <section className="auth">
      <LayeredRibbons className="auth__ribbons" />
      <div className="wrap">
        <div className="auth__card">
          <div className="auth__form">
            <Image src="/img/brand/tecbro-mark.svg" alt="" width={40} height={40} className="auth__mark" />
            <SplitText as="h1" className="auth__title" text={signup ? t('Create an account') : t('Welcome back')} delay={220} />
            <p className="auth__intro">
              {signup
                ? t('Keep your orders in one place, check out faster and reorder for the whole crew.')
                : t('Log in to see your orders and check out with your details ready.')}
            </p>
            {signup && offer && (
              <p className="auth__offer">
                <Icon name="gift" size={18} />
                <span>{t('Sign up today and get {offer} off one order, on any product. It comes off at checkout by itself.',
                  { offer: offer.kind === 'percent' ? `${offer.value}%` : `$${offer.value}` })}</span>
              </p>
            )}

            {(providerError || errors.form) && <p className="auth__notice" role="alert">{errors.form || providerError}</p>}

            <form onSubmit={onSubmit} noValidate>
              {signup && field('name', t('Name'), 'text', t('Your name'), { autoComplete: 'name' })}
              {field('email', t('Email'), 'email', t('Your email'), { autoComplete: 'email' })}
              {field('password', t('Password'), show ? 'text' : 'password', signup ? t('Create a password') : t('Your password'), {
                autoComplete: signup ? 'new-password' : 'current-password',
                toggle: (
                  <button type="button" className="auth__eye" onClick={() => setShow(s => !s)} aria-label={show ? t('Hide password') : t('Show password')} aria-pressed={show}>
                    <Icon name="eye" size={18} />
                  </button>
                ),
              })}
              {!signup && (
                <div className="auth__forgot">
                  <button type="button" onClick={() => setForgot(f => !f)} aria-expanded={forgot}>{t('Forgot your password?')}</button>
                  {forgot && <p>{t('Email us at')} <a href="mailto:info@tecbro.co">info@tecbro.co</a> {t('from the address on your account and we will help you back in.')}</p>}
                </div>
              )}
              <button type="submit" className="auth__submit" disabled={busy}>
                {busy ? (signup ? t('Creating your account…') : t('Logging in…')) : (signup ? t('Create account') : t('Log in'))}
                <span className="auth__go" aria-hidden="true"><Icon name="forward" size={18} /></span>
              </button>
            </form>

            {social.length > 0 && (
              <>
                <div className="auth__or"><span>{t('or')}</span></div>
                {/* only the providers whose keys are set (admin, Customer sign-in); one or two show their names, one under the other */}
                <div className={`auth__social${social.length < 3 ? ' auth__social--named' : ''}`}>
                  {social.map(([p, Mark]) => (
                    <a key={p} href={`/api/auth/${p}${nextQ}`} aria-label={t('Continue with {provider}', { provider: NAMES[p] })}>
                      <Mark />
                      {social.length < 3 && <span>{t('Continue with {provider}', { provider: NAMES[p] })}</span>}
                    </a>
                  ))}
                </div>
              </>
            )}

            <p className="auth__switch">
              {signup
                ? <>{t('Already have an account?')} <Link href={`/login${nextQ}`}>{t('Log in')}</Link></>
                : <>{t('New to Tecbro?')} <Link href={`/signup${nextQ}`}>{t('Create an account')}</Link></>}
            </p>
          </div>

          <AuthPanel panel={panel} />
        </div>
      </div>
    </section>
  );
}

function AuthPanel({ panel }) {
  const t = useT();
  const slides = panel.slides || [];
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);    // until someone uses the arrows
  const [held, setHeld] = useState(false);   // while the pointer or focus is on the panel
  const s = slides[i];
  const step = d => setI(n => (n + d + slides.length) % slides.length);
  const pick = d => { setAuto(false); step(d); };

  useEffect(() => {
    if (!auto || held || slides.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI(n => (n + 1) % slides.length), 6500);
    return () => clearInterval(t);
  }, [auto, held, slides.length]);

  return (
    <aside
      className="auth__panel" aria-label={t('About your account')}
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
    >
      {panel.image && <Image src={imageUrl(panel.image)} alt="" fill sizes="(max-width: 960px) 0px, 520px" className="auth__photo" />}
      <div className="auth__panel-body">
        {!!panel.tags?.length && <ul className="auth__tags">{panel.tags.map(t => <li key={t}>{t}</li>)}</ul>}
        {slides.length > 1 && (
          <div className="auth__arrows">
            <button type="button" onClick={() => pick(-1)} aria-label={t('Previous')}><Icon name="back" size={18} /></button>
            <button type="button" onClick={() => pick(1)} aria-label={t('Next')}><Icon name="forward" size={18} /></button>
          </div>
        )}
        {/* every statement in one cell, only the current one showing, so the
            box keeps the height of the longest and the arrows stay put */}
        {s && (
          <div className="auth__quote" aria-live={auto ? 'off' : 'polite'}>
            {slides.map((q, n) => (
              <figure key={q.name} className={n === i ? 'is-on' : undefined} aria-hidden={n === i ? undefined : 'true'}>
                <blockquote>{q.quote}</blockquote>
                <figcaption><b>{q.name}</b>{q.role && <span>{q.role}</span>}</figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}

/* the providers' own marks, as their brand guidelines ask for on a sign-in button */
const GoogleMark = () => (
  <svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A11.9 11.9 0 0 1 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
  </svg>
);
const FacebookMark = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path fill="#1877F2" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.7 4.53-4.7 1.31 0 2.69.24 2.69.24v2.97h-1.52c-1.49 0-1.95.93-1.95 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z" />
  </svg>
);
const AppleMark = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path fill="currentColor" d="M16.37 12.6c.02 2.53 2.22 3.37 2.24 3.38-.02.06-.35 1.2-1.16 2.38-.7 1.02-1.42 2.04-2.57 2.06-1.12.02-1.48-.66-2.77-.66-1.28 0-1.68.64-2.74.68-1.1.04-1.95-1.1-2.65-2.12-1.44-2.08-2.54-5.88-1.06-8.44.73-1.27 2.04-2.08 3.47-2.1 1.08-.02 2.1.73 2.77.73.66 0 1.9-.9 3.2-.77.55.02 2.08.22 3.06 1.66-.08.05-1.83 1.07-1.81 3.2M14.3 4.36c.58-.7.97-1.68.86-2.66-.84.03-1.86.56-2.46 1.26-.54.62-1.01 1.62-.88 2.58.94.07 1.9-.48 2.48-1.18" />
  </svg>
);
