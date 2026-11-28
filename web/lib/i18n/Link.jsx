'use client';

import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { forwardRef } from 'react';
import { localizeHref } from './config';
import { useLang } from './client';

/** next/link, keeping a link to one of the shop's pages in the page's language
 *  ("/shop" on a Spanish page goes to "/es/shop").
 *
 *  A page is fetched ahead when the pointer comes onto its link (or a finger
 *  touches it, or the keyboard reaches it), not as soon as the link is on the
 *  screen. Next's own default fetched every link in view at once -- on the
 *  homepage some 60 pages, the menu's and the footer's, several of them twice
 *  -- the moment a visitor arrived, all of it competing with the homepage's
 *  own photos on a slow connection. A hover comes a few hundred ms before the
 *  click, so the next page is usually there by the time it is asked for.
 *  A `prefetch` passed explicitly is left to Next. */
const Link = forwardRef(function Link({ href, prefetch, onMouseEnter, onTouchStart, onFocus, ...rest }, ref) {
  const lang = useLang();
  const router = useRouter();
  const to = typeof href === 'string' ? localizeHref(href, lang)
    : href && typeof href === 'object' && href.pathname ? { ...href, pathname: localizeHref(href.pathname, lang) } : href;
  const own = prefetch === undefined && typeof to === 'string' && to.startsWith('/') && !to.startsWith('//');
  if (!own) {
    return <NextLink ref={ref} href={to} prefetch={prefetch} onMouseEnter={onMouseEnter}
                     onTouchStart={onTouchStart} onFocus={onFocus} {...rest} />;
  }
  const ahead = () => { try { router.prefetch(to); } catch {} };
  return (
    <NextLink ref={ref} href={to} prefetch={false} {...rest}
      onMouseEnter={e => { ahead(); onMouseEnter?.(e); }}
      onTouchStart={e => { ahead(); onTouchStart?.(e); }}
      onFocus={e => { ahead(); onFocus?.(e); }} />
  );
});

export default Link;
