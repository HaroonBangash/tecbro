/**
 * The one place payments live.
 *
 * `demoProvider` records the order and marks it awaiting payment — no card is
 * taken and nothing leaves this machine. `stripeProvider` (stripe.js) takes
 * real payments on Stripe Checkout once a key is connected in the admin.
 * routes/orders.js only ever calls `provider.createPayment()` and
 * `provider.confirm()`.
 */

import { stripeProvider, stripeActive } from './stripe.js';

export const demoProvider = {
  name: 'demo',

  /**
   * @returns {{ reference: string, state: string, redirectUrl: string|null }}
   */
  async createPayment(order) {
    return {
      reference: `DEMO-${order.reference}`,
      state: 'awaiting_payment',
      redirectUrl: null,          // no hosted page: the app shows its own confirmation
    };
  },

  async confirm() {
    return { state: 'awaiting_payment' };
  },

  /** a shopper's saved cards: none -- the demo takes no card at all */
  async savedMethods() {
    return [];
  },
};

/**
 * The provider in use, decided on every call rather than at start-up: Stripe
 * while it is connected and switched on in the admin (Payments; stripe.js),
 * the demo otherwise -- so switching needs no restart.
 */
const current = () => (stripeActive() ? stripeProvider : demoProvider);
export const provider = {
  get name() { return current().name; },
  createPayment: order => current().createPayment(order),
  confirm: order => current().confirm(order),
  savedMethods: customer => current().savedMethods(customer),
};
