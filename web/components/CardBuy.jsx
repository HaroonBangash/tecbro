'use client';

/**
 * The button on the foot of a product card.
 *
 * A product with exactly one variant can go straight into the basket, the way
 * WooCommerce treats a simple product. Anything with a size or a colour to pick
 * sends you to the product page instead -- adding a guessed size from a listing
 * is how people end up returning things.
 */
import Link from 'next/link';
import { useCart } from '../lib/cart';

export default function CardBuy({ product }) {
  const { add } = useCart();
  const only = product.variants?.length === 1 ? product.variants[0] : null;

  if (!product.inStock) {
    return <span className="pcard__cta pcard__cta--off">Out of stock</span>;
  }

  if (only) {
    return (
      <button
        type="button"
        className="pcard__cta"
        onClick={() => add(only.id, 1, `${product.title} added`)}
      >
        Add to cart
      </button>
    );
  }

  return (
    <Link href={`/product/${product.slug}`} className="pcard__cta">
      Select options
    </Link>
  );
}
