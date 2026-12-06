'use client';

/**
 * Google Analytics 4 and Microsoft Clarity on the storefront
 * (lib/analytics.js sends the shop events to both). Each is loaded only when
 * the admin has set its ID.
 *
 * Google: the automatic page view is off because Next changes pages without
 * reloading; a page view is sent here for the first page and every page
 * after it instead. Google's enhanced measurement adds scrolls, outbound
 * clicks and site search on top.
 *
 * Clarity records sessions and follows the page changes itself. Each session
 * is tagged here -- the kinds of page seen, the product and category, whether
 * the shopper is signed in, the currency they browse in -- so recordings and
 * heatmaps can be filtered by them in Clarity. A signed-in shopper is
 * identified by account number only (Clarity hashes it before storing); no
 * name or email is ever sent. Personal details on the page are masked
 * (data-clarity-mask) where they appear: checkout, the order confirmation,
 * the account page and the shop assistant.
 *
 * Both tags' queues are set up here, before anything is sent, and the events
 * a page sent before this ran are passed on, so nothing is lost or out of
 * order whether or not the scripts have arrived yet.
 */
import { useEffect } from 'react';
import Script from 'next/script';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAccount } from '../lib/account';
import { useCurrency } from '../lib/currency';

function setUpGoogle(measurementId) {
  if (window.__gaReady === measurementId) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };   // Google reads `arguments`, not an array
  window.gtag('js', new Date());
  window.gtag('config', measurementId, { send_page_view: false });
  window.__gaReady = measurementId;
}

function setUpClarity() {
  // Clarity's own stub: calls queue up until its script arrives and reads them
  window.clarity = window.clarity || function clarity() { (window.clarity.q = window.clarity.q || []).push(arguments); };
  for (const args of (window.__clarityWaiting || []).splice(0)) window.clarity(...args);
}

/** What kind of page this is, and what it is about, as Clarity tags. */
function pageTags(pathname, query) {
  const [, first, second] = pathname.split('/');
  if (!first) return { page_type: 'home' };
  if (first === 'shop') return { page_type: /(^|&)sale=1/.test(query || '') ? 'sale' : 'shop' };
  if (first === 'product') return { page_type: 'product', product: second };
  if (first === 'category') return { page_type: 'category', category: second };
  if (first === 'bundle') return { page_type: 'bundle', bundle: second };
  if (first === 'checkout') return { page_type: 'checkout' };
  if (first === 'order') return { page_type: 'order_confirmation' };
  if (first === 'journal') return { page_type: second ? 'article' : 'journal' };
  if (['account', 'login', 'signup'].includes(first)) return { page_type: 'account' };
  return { page_type: 'page' };
}

export default function Analytics({ measurementId, clarityId }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const query = search?.toString();
  const { customer, ready } = useAccount();
  const { code } = useCurrency();
  // the admin shows shop pages in a frame (its click heatmap): count nothing there
  const framed = typeof window !== 'undefined' && window.self !== window.top;

  useEffect(() => {
    if (framed || !measurementId) return;
    setUpGoogle(measurementId);
    window.gtag('event', 'page_view', {
      page_location: window.location.href,
      page_path: pathname + (query ? `?${query}` : ''),
      page_title: document.title,
    });
    for (const [event, params] of (window.__gaWaiting || []).splice(0)) window.gtag('event', event, params);
  }, [measurementId, pathname, query]);

  useEffect(() => {
    if (framed || !clarityId) return;
    setUpClarity();
    for (const [key, value] of Object.entries(pageTags(pathname, query))) if (value) window.clarity('set', key, value);
  }, [clarityId, pathname, query]);

  useEffect(() => {
    if (framed || !clarityId || !ready) return;
    setUpClarity();
    window.clarity('set', 'signed_in', customer ? 'yes' : 'no');
    if (customer?.id) window.clarity('identify', `customer-${customer.id}`);
  }, [clarityId, ready, customer?.id]);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (framed || !clarityId || !code) return;
    setUpClarity();
    window.clarity('set', 'currency', code);
  }, [clarityId, code]);

  if (framed) return null;
  return (
    <>
      {measurementId && <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`} strategy="afterInteractive" />}
      {clarityId && <Script src={`https://www.clarity.ms/tag/${encodeURIComponent(clarityId)}`} strategy="afterInteractive" />}
    </>
  );
}
