import { NextResponse } from 'next/server';

/**
 * Languages in the URL. English pages keep their addresses (/shop) and are
 * served from app/[lang] as /en/shop, out of sight; Spanish ones are /es/...
 * as they stand. /en/... typed out is sent to the plain address, so each
 * page has one English URL.
 *
 * Every page answer also names its other-language twin (a Link header with
 * hreflang), which is how a search engine pairs /shop with /es/shop.
 */
const SITE = process.env.SITE_URL || '';

/* Pages that are someone's own -- basket, checkout, account, an order -- or
   tools rather than content, and the care pages a garment's QR code opens
   (the product page is the one to find): kept out of search results (links on them are
   still followed). Most are client pages that cannot set their own robots
   meta, so the header says it. */
const PRIVATE = /^\/(cart|checkout|account|login|signup|wishlist|compare|order|order-tracking|custom-size|care)(\/|$)/;

export function proxy(request) {
  const url = request.nextUrl;
  const { pathname } = url;

  /* rewrites and redirects on the request's own origin: nextUrl can carry a
     different host name (localhost for 127.0.0.1), which Next would take for
     another site and fetch from over the network */
  const at = path => new URL(path + url.search, request.url);

  if (pathname === '/en' || pathname.startsWith('/en/')) {
    return NextResponse.redirect(at(pathname.slice(3) || '/'), 308);
  }

  const es = pathname === '/es' || pathname.startsWith('/es/');
  const plain = es ? pathname.slice(3) || '/' : pathname;
  const origin = SITE || new URL(request.url).origin;
  const twin = `<${origin}${plain === '/' ? '' : plain}>; rel="alternate"; hreflang="en", <${origin}/es${plain === '/' ? '' : plain}>; rel="alternate"; hreflang="es", <${origin}${plain === '/' ? '' : plain}>; rel="alternate"; hreflang="x-default"`;

  /* someone who chose Spanish (LanguageSwitcher's cookie) opening an English
     address: the Spanish page. Page loads only -- not Next's own requests. */
  if (!es && request.cookies.get('tb_lang')?.value === 'es' && request.headers.get('sec-fetch-dest') === 'document') {
    return NextResponse.redirect(at(`/es${pathname === '/' ? '' : pathname}`), 307);
  }

  let res;
  if (es) res = NextResponse.next();
  else {
    res = NextResponse.rewrite(at(`/en${pathname === '/' ? '' : pathname}`));
  }
  res.headers.set('Link', twin);
  if (PRIVATE.test(plain)) res.headers.set('X-Robots-Tag', 'noindex, follow');
  return res;
}

export const config = {
  /* pages only: not the API, the admin, Next's own files or anything with an
     extension (images, fonts, the film) */
  matcher: ['/((?!api|admin|uploads|_next|img|video|fonts|favicon|.*\\..*).*)'],
};
