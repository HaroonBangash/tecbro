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
import { useCallback, useState } from 'react';
import Icon from './Icon';
import QuickView from './QuickView';
import { useShortlist } from '../lib/shortlist';
import { useT } from '../lib/i18n/client';

export default function CardActions({ product }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);

  /**
   * Closing runs the dismissal first, then unmounts.
   *
   * AnimatePresence was tried here and cannot do it: the dialog is portalled
   * to <body>, and a portalled child is not held alive through its exit, so it
   * vanished instantly however it was keyed. Holding it for one transition and
   * then dropping it is a few lines and always works.
   */
  const close = useCallback(() => {
    const reduced = typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) { setOpen(false); return; }
    setClosing(true);
    setTimeout(() => { setOpen(false); setClosing(false); }, 240);
  }, []);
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
          aria-label={wished ? t('Remove from wishlist') : t('Add to wishlist')}
          data-tip={wished ? t('In wishlist') : t('Add to wishlist')}
        >
          <Icon name="heart" size={20} filled={wished} />
        </button>
        <button
          type="button"
          className={`card-actions__btn${compared ? ' is-on' : ''}`}
          onClick={() => toggleCompare(product.id, product.title)}
          aria-pressed={compared}
          aria-label={compared ? t('Remove from compare') : t('Add to compare')}
          data-tip={compared ? t('In compare') : t('Compare')}
        >
          <Icon name="compare" size={20} />
        </button>
      </div>

      <button type="button" className="card-quickview" onClick={() => setOpen(true)}>
        {t('Quick view')}
      </button>

      {open && <QuickView product={product} closing={closing} onClose={close} />}
    </>
  );
}
