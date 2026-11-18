'use client';

/**
 * The size/colour picker logic, shared by the product page and Quick View.
 *
 * It lives here rather than in either component because the two must agree
 * exactly: a combination that the product page refuses to add must also be
 * refused in the modal, or a visitor can buy something that was never made.
 *
 * The option lists are derived from the variants that actually exist, so an
 * unmanufactured combination can never be selected. Options that exist but are
 * out of stock stay visible and disabled rather than disappearing, which is how
 * the template behaves.
 */
import { useCallback, useMemo, useState } from 'react';
import { useCart } from './cart';
import { useT } from './i18n/client';

export function useVariantPicker(product) {
  const { variants, sizes: allSizes, colors: allColors } = product;
  const { add } = useCart();
  const t = useT();

  const sizes = useMemo(
    () => allSizes.filter(s => variants.some(v => v.size === s)),
    [allSizes, variants]);
  const colors = useMemo(
    () => allColors.filter(c => variants.some(v => v.color === c.name)),
    [allColors, variants]);

  const [size, setSize] = useState(sizes.length === 1 ? sizes[0] : '');
  const [color, setColor] = useState(colors.length === 1 ? colors[0].name : '');
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState('');

  const needsSize = sizes.length > 1;
  const needsColor = colors.length > 1;

  const variant = useMemo(() => variants.find(v =>
    (!sizes.length || v.size === (size || sizes[0])) &&
    (!colors.length || v.color === (color || colors[0]?.name))
  ), [variants, size, color, sizes, colors]);

  const chosen = (!needsSize || size) && (!needsColor || color) ? variant : null;

  const sizeAvailable = useCallback(
    s => variants.some(v => v.size === s && (!color || v.color === color) && v.inStock),
    [variants, color]);
  const colorAvailable = useCallback(
    c => variants.some(v => v.color === c && (!size || v.size === size) && v.inStock),
    [variants, size]);

  const pickSize = useCallback(s => { setSize(cur => (cur === s ? '' : s)); setError(''); }, []);
  const pickColor = useCallback(c => { setColor(cur => (cur === c ? '' : c)); setError(''); }, []);

  const clear = useCallback(() => {
    setSize(sizes.length === 1 ? sizes[0] : '');
    setColor(colors.length === 1 ? colors[0].name : '');
    setError('');
  }, [sizes, colors]);

  const hasChoice = (needsSize && size) || (needsColor && color);

  /** Returns true when the line was actually added, so callers can close a modal. */
  /* urgent: the delivery chosen on the product page (undefined from Quick
     View, which leaves a line already in the basket as it was) */
  const addToCart = useCallback(({ drawer = true, urgent } = {}) => {
    if (needsSize && !size) { setError(t('Choose a size first.')); return false; }
    if (needsColor && !color) { setError(t('Choose a colour first.')); return false; }
    if (!chosen) { setError(t('That combination is not available.')); return false; }
    if (!chosen.inStock) { setError(t('That option is out of stock.')); return false; }
    setError('');
    add(chosen.id, quantity,
      t('{item} added', { item: `${product.title} (${[chosen.size, chosen.color && t(chosen.color)].filter(Boolean).join(' / ')})` }), { drawer, urgent });
    return true;
  }, [needsSize, size, needsColor, color, chosen, quantity, add, product.title, t]);

  return {
    sizes, colors, size, color, quantity, setQuantity,
    needsSize, needsColor, chosen, error, setError,
    sizeAvailable, colorAvailable, pickSize, pickColor, clear, hasChoice, addToCart,
  };
}
