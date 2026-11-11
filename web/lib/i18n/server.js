import { lang as rootLang } from 'next/root-params';
import { DEFAULT_LANG, isLang, localizeHref, makeT } from './config';
import { dictFor } from './dict';

/** The page's language, in a server component (the [lang] segment). */
export async function getLang() {
  try {
    const l = await rootLang();
    return isLang(l) ? l : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;   // outside the storefront (admin, a build step)
  }
}

/** t('Add to basket') in a server component, plus the language and a link maker */
export async function getT() {
  const lang = await getLang();
  const t = makeT(dictFor(lang));
  t.lang = lang;
  t.href = href => localizeHref(href, lang);
  return t;
}
