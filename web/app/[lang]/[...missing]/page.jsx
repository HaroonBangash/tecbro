import { notFound } from 'next/navigation';

/* An address with no page under it, a level or more deep (/a/b): the shop's
   own "not found", in the page's language, rather than Next's bare one. */
export default function Missing() {
  notFound();
}
