'use client';

/**
 * The confirmation toast, anchored bottom-right.
 *
 * One component serves the basket, the wishlist and the compare tray so two
 * cannot stack on top of each other in the same corner. The basket wins when
 * both fire, because it is the one with money attached.
 */
import Link from 'next/link';
import Icon from './Icon';
import { useCart } from '../lib/cart';
import { useShortlist } from '../lib/shortlist';

export default function Toasts() {
  const { flash: cartFlash, dismissFlash: dismissCart, count } = useCart();
  const { flash: listFlash, dismissFlash: dismissList } = useShortlist();

  if (cartFlash) {
    return (
      <div className="toast" role="status" aria-live="polite">
        <Icon name="check" size={18} />
        <p>{cartFlash}</p>
        <Link href="/cart" className="toast__link">View basket ({count})</Link>
        <button type="button" onClick={dismissCart} aria-label="Dismiss">
          <Icon name="close" size={16} />
        </button>
      </div>
    );
  }

  if (listFlash) {
    return (
      <div className="toast" role="status" aria-live="polite">
        <Icon name="check" size={18} />
        <p>{listFlash}</p>
        <button type="button" onClick={dismissList} aria-label="Dismiss">
          <Icon name="close" size={16} />
        </button>
      </div>
    );
  }

  return null;
}
