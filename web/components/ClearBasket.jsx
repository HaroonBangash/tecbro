'use client';

import { useEffect } from 'react';
import { useCart } from '../lib/cart';

/**
 * Empties the basket once an order paid on Stripe comes back to its order
 * page (the demo checkout empties it itself; a shopper sent to Stripe still
 * has it, in case they cancel and come back).
 */
export default function ClearBasket({ when }) {
  const { clear, lines } = useCart();
  useEffect(() => { if (when && lines.length) clear(); }, [when, lines.length, clear]);
  return null;
}
