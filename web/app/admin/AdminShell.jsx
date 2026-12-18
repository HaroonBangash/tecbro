'use client';

import '../../styles/admin.css';
import { createContext, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { api } from '../../lib/admin';
import AdminHelper from '../../components/admin/AdminHelper';

const AdminContext = createContext(null);
export const useAdmin = () => useContext(AdminContext);

const NAV = [
  ['/admin', 'Dashboard'],
  ['/admin/settings', 'Settings'],
  ['/admin/analytics', 'Analytics'],
  ['/admin/seo', 'SEO'],
  ['/admin/products', 'Products'],
  ['/admin/orders', 'Orders'],
  ['/admin/returns', 'Returns'],
  ['/admin/coupons', 'Coupons'],
  ['/admin/payments', 'Payments'],
  ['/admin/veeqo', 'Veeqo shipping'],
  ['/admin/care-qr', 'Care QR codes'],
  ['/admin/signin', 'Customer sign-in'],
  ['/admin/content', 'Page content'],
  ['/admin/homepage', 'Homepage layout'],
  ['/admin/product-order', 'Product order'],
  ['/admin/banners', 'Homepage banners'],
  ['/admin/home-reviews', 'Homepage reviews'],
  ['/admin/ring', 'Homepage ring'],
  ['/admin/rail', 'Homepage rail'],
  ['/admin/journal', 'Journal'],
  ['/admin/reviews', 'Reviews'],
  ['/admin/notifications', 'Notifications'],
  ['/admin/translations', 'Spanish'],
  ['/admin/mail', 'Mail'],
  ['/admin/campaigns', 'Email campaigns'],
  ['/admin/messages', 'Messages'],
  ['/admin/outreach', 'Outreach'],
];

function LoginScreen({ onSignedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const { user } = await api.login(email, password);
      onSignedIn(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="adm-login">
      <form onSubmit={onSubmit} className="adm-login__card" noValidate>
        <h1 className="h-card">Tecbro admin</h1>
        <p className="adm-muted" style={{ marginBottom: 24 }}>Sign in to manage the store.</p>

        {error && <div className="notice notice--error" role="alert" style={{ marginBottom: 18 }}>{error}</div>}

        <label className="field" style={{ marginBottom: 14 }}>
          <span>Email</span>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" required autoFocus />
        </label>
        <label className="field" style={{ marginBottom: 22 }}>
          <span>Password</span>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        <button type="submit" className="btn btn--block" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}

export default function AdminLayout({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const pathname = usePathname();
  /* the counts beside Orders and Reviews: paid orders to ship, reviews
     waiting; looked at again every minute and on every page change */
  const [badges, setBadges] = useState({});
  useEffect(() => {
    if (!user) return undefined;
    const look = () => api.badges().then(setBadges).catch(() => {});
    look();
    const t = setInterval(look, 60000);
    return () => clearInterval(t);
  }, [user, pathname]);
  const BADGE = { '/admin/orders': badges.orders, '/admin/reviews': badges.reviews };

  useEffect(() => {
    api.me()
      .then(({ user }) => setUser(user))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  async function signOut() {
    try { await api.logout(); } catch { /* already gone */ }
    setUser(null);
  }

  if (checking) return <div className="adm-loading">Loading…</div>;
  if (!user) return <LoginScreen onSignedIn={setUser} />;

  return (
    <AdminContext.Provider value={{ user, signOut }}>
      <div className="adm">
        <aside className="adm__side">
          <p className="adm__brand">Tecbro<span>admin</span></p>
          <nav>
            <ul>
              {NAV.map(([href, label]) => {
                const active = href === '/admin' ? pathname === href : pathname.startsWith(href);
                return (
                  <li key={href}>
                    <Link href={href} aria-current={active ? 'page' : undefined}>
                      {label}
                      {BADGE[href] > 0 && <span className="adm-badge" title={href === '/admin/reviews' ? 'Reviews waiting for you' : 'Paid orders to ship'}>{BADGE[href]}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="adm__side-foot">
            <Link href="/" target="_blank">View store ↗</Link>
            <p className="adm-muted">{user.email}</p>
            <button type="button" onClick={signOut}>Sign out</button>
          </div>
        </aside>
        <div className="adm__main">{children}</div>
        <AdminHelper />
      </div>
    </AdminContext.Provider>
  );
}
