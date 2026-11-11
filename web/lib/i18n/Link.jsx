'use client';

import NextLink from 'next/link';
import { forwardRef } from 'react';
import { localizeHref } from './config';
import { useLang } from './client';

/** next/link, keeping a link to one of the shop's pages in the page's language
 *  ("/shop" on a Spanish page goes to "/es/shop") */
const Link = forwardRef(function Link({ href, ...rest }, ref) {
  const lang = useLang();
  const to = typeof href === 'string' ? localizeHref(href, lang)
    : href && typeof href === 'object' && href.pathname ? { ...href, pathname: localizeHref(href.pathname, lang) } : href;
  return <NextLink ref={ref} href={to} {...rest} />;
});

export default Link;
