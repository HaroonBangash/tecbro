'use client';

import { usePath } from '../lib/i18n/client';

/**
 * Nothing on a product's care page (app/[lang]/care): the sale pop-up, the
 * sign-up gift and the chat stay off it. The page is what a care-label QR
 * code opens, also on garments sold on Amazon, so it offers nothing to buy.
 */
export default function QuietOnCare({ children }) {
  return /^\/care(\/|$)/.test(usePath()) ? null : children;
}
