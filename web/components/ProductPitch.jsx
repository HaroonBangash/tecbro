'use client';

import Image from 'next/image';
import Link from '../lib/i18n/Link';
import { imageUrl } from '../lib/format';
import { Money } from '../lib/currency';
import { useT } from '../lib/i18n/client';

/**
 * A product put forward inside a Journal article, at the end of the section
 * that talks about it (Dec 2026, after RefrigiWear's blog, which closes each
 * section on a product): its photo, name, price and a way to the product page.
 */
export default function ProductPitch({ product: p }) {
  const t = useT();
  if (!p) return null;
  const reduced = p.salePercent > 0 && p.saleMinPrice > 0;
  return (
    <aside className="jx-pitch">
      <Link href={`/product/${p.slug}`} className="jx-pitch__media" tabIndex={-1} aria-hidden="true">
        <Image src={imageUrl(p.images?.[0])} alt="" width={240} height={300} sizes="130px" />
      </Link>
      <div className="jx-pitch__body">
        <span className="jx-pitch__flag">{t('The gear for this')}</span>
        <Link href={`/product/${p.slug}`} className="jx-pitch__name">{p.title}</Link>
        {p.tagline && <span className="jx-pitch__line">{p.tagline}</span>}
        <span className="jx-pitch__price">
          {reduced
            ? <><s><Money usd={p.minPrice} /></s><b><Money usd={p.saleMinPrice} /></b><em>-{p.salePercent}%</em></>
            : <b><Money usd={p.minPrice} /></b>}
        </span>
      </div>
      <Link href={`/product/${p.slug}`} className="btn jx-pitch__btn" aria-label={`${t('Shop now')}: ${p.title}`}>{t('Shop now')}<span aria-hidden="true">→</span></Link>
    </aside>
  );
}
