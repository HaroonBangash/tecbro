'use client';

/**
 * The hover controls on a product card: wishlist and compare in a rail at the
 * top right, Quick View across the foot of the image.
 *
 * Matching the template's motion exactly -- the rail slides in from the right
 * (translateX(60px) -> 0) while Quick View only fades, and both are driven by
 * hovering the card, not these buttons.
 *
 * The modal is mounted lazily: keeping a QuickView per card would mean 12
 * hidden dialogs on the shop page, each holding its own variant state.
 */
import { useState } from 'react';
import Icon from './Icon';
import QuickView from './QuickView';
import { useShortlist } from '../lib/shortlist';

export default function CardActions({ product }) {
  const [open, setOpen] = useState(false);
  const { inWishlist, inCompare, toggleWishlist, toggleCompare } = useShortlist();

  const wished = inWishlist(product.id);
  const compared = inCompare(product.id);

  return (
    <>
      <div className="card-actions">
        <button
          type="button"
          className={`card-actions__btn${wished ? ' is-on' : ''}`}
          onClick={() => toggleWishlist(product.id, product.title)}
          aria-pressed={wished}
          aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}
          data-tip={wished ? 'In wishlist' : 'Add to wishlist'}
        >
          <Icon name="heart" size={20} filled={wished} />
        </button>
        <button
          type="button"
          className={`card-actions__btn${compared ? ' is-on' : ''}`}
          onClick={() => toggleCompare(product.id, product.title)}
          aria-pressed={compared}
          aria-label={compared ? 'Remove from compare' : 'Add to compare'}
          data-tip={compared ? 'In compare' : 'Compare'}
        >
          <Icon name="compare" size={20} />
        </button>
      </div>

      <button type="button" className="card-quickview" onClick={() => setOpen(true)}>
        Quick view
      </button>

      {open && <QuickView product={product} onClose={() => setOpen(false)} />}
    </>
  );
}
