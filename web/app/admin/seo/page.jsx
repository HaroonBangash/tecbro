'use client';

import { useEffect, useState } from 'react';
import { api } from '../../../lib/admin';
import { useFlash } from '../../../components/admin/Flash';

/**
 * SEO (Dec 2026): what search engines are given, and the two codes that
 * prove to Google and Bing the site is the shop's own. Server:
 * server/src/seo.js; the pages' own SEO is in web/lib/seo.js.
 */
const when = iso => new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

export default function AdminSeo() {
  const [flashNode, say] = useFlash();
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => { api.seo().then(setS).catch(err => setError(err.message)); }, []);
  if (error) return <div className="notice notice--error">{error}</div>;
  if (!s) return <p className="adm-muted">Loading…</p>;

  async function save(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy('save');
    try { setS(await api.saveSeo({ google: f.get('google'), bing: f.get('bing') })); say('Saved. The codes are on every page within a minute.'); }
    catch (err) { say(err.message, true); }
    finally { setBusy(''); }
  }
  async function ping() {
    setBusy('ping');
    try { const r = await api.seoIndexNow(); setS(r); say(r.skipped ? 'Only the live site can do this.' : `Sent ${r.count} page addresses to Bing.`); }
    catch (err) { say(err.message, true); }
    finally { setBusy(''); }
  }

  const files = [
    ['Sitemap', s.sitemap, 'Every product, category, Journal article and page, in English and Spanish. Google and Bing read it.'],
    ['Google Shopping feed', s.feed, 'Every size and colour, at today’s price and stock, for Google Merchant Center (free listings).'],
    ['robots.txt', s.robots, 'Tells search engines what to read, and where the sitemap is.'],
  ];

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>SEO</h1>
          <p className="adm-muted">How Google and Bing find the shop. Every page already carries its title, description, English/Spanish twin and product details.</p>
        </div>
      </div>

      <section className="adm-panel">
        <h2>What search engines are given</h2>
        <ul className="seo-files">
          {files.map(([label, href, about]) => (
            <li key={label}><b>{label}</b><a href={href} target="_blank" rel="noreferrer">{href.replace(/^https?:\/\//, '')} ↗</a><span className="adm-muted">{about}</span></li>
          ))}
        </ul>
      </section>

      <form className="adm-panel" onSubmit={save}>
        <h2>Prove the site is yours</h2>
        <p className="adm-muted">
          Google Search Console, Google Merchant Center and Bing Webmaster Tools each give a code (choose <b>HTML tag</b>).
          Paste the whole {' <meta …>'} line or just the code, then press <b>Verify</b> on their page. Google can need
          several codes at once: <b>keep the ones already there</b> and put a new one on a line of its own.
        </p>
        <div className="seo-fields">
          <label className="adm-label" htmlFor="seo-google">Google</label>
          <textarea key={`g-${s.google}`} id="seo-google" name="google" className="adm-input seo-codes" rows={Math.max(2, s.google.split('\n').length + 1)} defaultValue={s.google}
                    placeholder='<meta name="google-site-verification" content="…" />' autoComplete="off" spellCheck="false" />
          <label className="adm-label" htmlFor="seo-bing">Bing</label>
          <input key={`b-${s.bing}`} id="seo-bing" name="bing" className="adm-input" defaultValue={s.bing} placeholder='<meta name="msvalidate.01" content="…" />' autoComplete="off" spellCheck="false" />
        </div>
        <button type="submit" className="adm-btn" disabled={busy === 'save'}>{busy === 'save' ? 'Saving…' : 'Save codes'}</button>
      </form>

      <section className="adm-panel">
        <h2>Tell Bing about every page now</h2>
        <p className="adm-muted">
          IndexNow sends every address in the sitemap to Bing (which also feeds ChatGPT search, Copilot and DuckDuckGo)
          straight away, instead of waiting for it to crawl. A product you add or change is sent by itself.
          Google does not take this; it reads the sitemap.
        </p>
        <div className="adm-row" style={{ marginTop: 10 }}>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={ping} disabled={busy === 'ping'}>{busy === 'ping' ? 'Sending…' : 'Send all pages now'}</button>
          {s.lastPing && <span className="adm-muted">Last sent {when(s.lastPing.at)}: {s.lastPing.count} addresses, answer {s.lastPing.status}</span>}
        </div>
      </section>
    </>
  );
}
