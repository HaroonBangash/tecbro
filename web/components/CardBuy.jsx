'use client';

/**
 * The button on the foot of a product card: "Select options" on every card,
 * to the product page. It used to put a one-variant product straight into the
 * basket as "Add to cart", so a row of cards read two different ways.
 */
import Link from '../lib/i18n/Link';
import { useT } from '../lib/i18n/client';

export default function CardBuy({ product }) {
  const t = useT();
  if (!product.inStock) {
    return <span className="pcard__cta pcard__cta--off">{t('Out of stock')}</span>;
  }

  return (
    <Link href={`/product/${product.slug}`} className="pcard__cta">
      {t('Select options')}
    </Link>
  );
}
