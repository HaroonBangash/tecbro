'use client';

import { createContext, useContext, useMemo } from 'react';
import { usePathname, useRouter as useNextRouter } from 'next/navigation';
import { DEFAULT_LANG, LOCALES, localizeHref, makeT, stripLang } from './config';

const LangContext = createContext({ lang: DEFAULT_LANG, t: makeT({}) });

/** Given the page's language and its dictionary by the [lang] layout. */
export function LangProvider({ lang, dict, children }) {
  const value = useMemo(() => {
    const t = makeT(dict);
    t.lang = lang;
    t.href = href => localizeHref(href, lang);
    return { lang, t, locale: LOCALES[lang] || LOCALES.en };
  }, [lang, dict]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext).lang;
export const useLocale = () => useContext(LangContext).locale;
/** const t = useT(); t('Add to basket'); t.href('/shop') */
export const useT = () => useContext(LangContext).t;

/** the page's path without its language: "/es/shop" and "/shop" are both "/shop" */
export function usePath() {
  return stripLang(usePathname() || '/');
}

/** next/navigation's router, with push and replace kept in the page's language */
export function useRouter() {
  const router = useNextRouter();
  const lang = useLang();
  return useMemo(() => ({
    ...router,
    push: (href, opts) => router.push(localizeHref(href, lang), opts),
    replace: (href, opts) => router.replace(localizeHref(href, lang), opts),
    prefetch: (href, opts) => router.prefetch(localizeHref(href, lang), opts),
  }), [router, lang]);
}
