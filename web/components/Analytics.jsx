'use client';

/**
 * Google Analytics 4 on the storefront (lib/analytics.js sends the events).
 *
 * Loaded only when the admin has set a measurement ID. The automatic page
 * view is off because Next changes pages without reloading; a page view is
 * sent here for the first page and every page after it instead. Google's
 * enhanced measurement adds scrolls, outbound clicks and site search on top.
 *
 * The queue Google's tag reads (dataLayer) is set up here, before the first
 * page view, so the order is always: set up, configure, page view -- whether
 * or not Google's script has arrived yet. It picks the queue up when it does.
 */
import { useEffect } from 'react';
import Script from 'next/script';
import { usePathname, useSearchParams } from 'next/navigation';

function setUp(measurementId) {
  if (window.__gaReady === measurementId) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };   // Google reads `arguments`, not an array
  window.gtag('js', new Date());
  window.gtag('config', measurementId, { send_page_view: false });
  window.__gaReady = measurementId;
}

export default function Analytics({ measurementId }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const query = search?.toString();

  useEffect(() => {
    if (!measurementId) return;
    setUp(measurementId);
    window.gtag('event', 'page_view', {
      page_location: window.location.href,
      page_path: pathname + (query ? `?${query}` : ''),
      page_title: document.title,
    });
    // events the page sent before this ran (lib/analytics.js)
    for (const [event, params] of (window.__gaWaiting || []).splice(0)) window.gtag('event', event, params);
  }, [measurementId, pathname, query]);

  if (!measurementId) return null;
  return <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`} strategy="afterInteractive" />;
}
