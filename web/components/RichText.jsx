import Link from '../lib/i18n/Link';

/**
 * Text from the admin with links in it, written [words](/path): the Journal's
 * paragraphs and the category guides (Dec 2026, for SEO -- a guide links to
 * the products and categories it talks about, and they link back).
 *
 * A link to one of the shop's own pages stays in the page's language (/es on
 * a Spanish page); a link to another site opens in a new tab. Anything that
 * is not a link is shown as plain text, never as HTML.
 */
const LINK = /\[([^\]\n]+)\]\(((?:\/|https?:\/\/)[^)\s]*)\)/g;

export default function RichText({ text }) {
  const s = String(text ?? '');
  const out = [];
  let at = 0;
  for (const m of s.matchAll(LINK)) {
    if (m.index > at) out.push(s.slice(at, m.index));
    const [, words, href] = m;
    out.push(href.startsWith('/')
      ? <Link key={m.index} href={href}>{words}</Link>
      : <a key={m.index} href={href} target="_blank" rel="noopener noreferrer">{words}</a>);
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push(s.slice(at));
  return out;
}

/** the same text with the links' markup taken out, for descriptions and alt text */
export const plainText = text => String(text ?? '').replace(LINK, '$1');
