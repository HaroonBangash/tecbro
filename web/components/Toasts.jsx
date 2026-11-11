'use client';

/**
 * The confirmation toast, anchored bottom-right.
 *
 * Only the wishlist and compare tray use it. Adding to the basket opens the
 * cart drawer instead, which is a far better confirmation than a line of text
 * in a corner -- and showing both at once looked like two notifications for
 * one action.
 */
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { useShortlist } from '../lib/shortlist';
import { useT } from '../lib/i18n/client';

export default function Toasts() {
  const t = useT();
  const { flash: listFlash, dismissFlash: dismissList } = useShortlist();

  if (listFlash) {
    return (
      <div className="toast" role="status" aria-live="polite">
        <Icon name="check" size={18} />
        <p>{listFlash}</p>
        <button type="button" onClick={dismissList} aria-label={t('Dismiss')}>
          <Icon name="close" size={16} />
        </button>
      </div>
    );
  }

  return null;
}
