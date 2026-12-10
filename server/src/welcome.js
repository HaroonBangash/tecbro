/**
 * The sign-up offer (Dec 2026): 10% off one order for anyone with an account.
 *
 * It is an ordinary coupon in admin › Coupons, ticked "Sign-up offer"
 * (coupons.signup_only): its percentage, minimum order, dates and on/off are
 * set there. A signed-in shopper who has not used it gets it at checkout by
 * itself -- no code to type or share -- unless they type another code; it
 * counts as used once an order with it is placed (a cancelled one gives it
 * back). The gift button on the site (SignupOffer.jsx) asks GET /api/welcome
 * what to say: sign up for it, it is waiting for you, or nothing.
 *
 * With no such coupon switched on there is no offer and no gift button.
 */
import { Router } from 'express';
import { db } from './db.js';
import { CUSTOMER_COOKIE, customerFor } from './customers.js';
import { checkCoupon, usedBy } from './coupons.js';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());

/** the sign-up coupon running today, or null; the newest if there are several */
export function welcomeCoupon() {
  const d = today();
  return db.prepare(`SELECT * FROM coupons WHERE signup_only = 1 AND active = 1
                     AND (starts_on = '' OR starts_on <= ?) AND (ends_on = '' OR ends_on >= ?)
                     ORDER BY created_at DESC, id DESC LIMIT 1`).get(d, d) || null;
}

/**
 * The offer, applied to an order whose products come to `goods`, for a
 * signed-in `customer` who has not had it: { coupon, amount } or null.
 */
export function autoWelcome(customer, goods, email = '') {
  if (!customer || !(goods > 0)) return null;
  const c = welcomeCoupon();
  if (!c) return null;
  const found = checkCoupon(c.code, goods, email, customer);
  return found.error ? null : found;
}

export const welcomeRouter = Router();

/** GET /api/welcome -- what the gift button says to this visitor */
welcomeRouter.get('/welcome', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const c = welcomeCoupon();
  if (!c) return res.json({ offer: null });
  const customer = customerFor(req.cookies?.[CUSTOMER_COOKIE]);
  res.json({
    offer: { kind: c.kind, value: c.value, minOrder: c.min_order },
    signedIn: !!customer,
    used: customer ? usedBy(c.code, customer) : false,
  });
});
