'use client';

/**
 * Analytics: the purchase, sent from the order confirmation page -- once per
 * order on this device, so a reload or a later visit to the same page does
 * not count it again (Google also drops a repeat with the same transaction ID).
 */
import { useEffect } from 'react';
import { track, gaItem, CURRENCY } from '../lib/analytics';

export default function TrackPurchase({ order }) {
  useEffect(() => {
    const key = `ga-purchase-${order.reference}`;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch { /* storage blocked: send anyway */ }
    track('purchase', {
      transaction_id: order.reference,
      currency: CURRENCY,
      value: order.total,
      shipping: (order.shipping || 0) + (order.urgentFee || 0),
      discount: (order.discount || 0) + (order.couponDiscount || 0),
      ...(order.couponCode ? { coupon: order.couponCode } : {}),
      items: (order.items || []).map(i => gaItem(i)),
    });
  }, [order]);
  return null;
}
