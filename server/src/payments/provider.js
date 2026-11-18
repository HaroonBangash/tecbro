/**
 * The one place payments live.
 *
 * `demoProvider` records the order and marks it awaiting payment — no card is
 * taken and nothing leaves this machine. When you have Stripe keys, fill in
 * `stripeProvider` below and set PAYMENT_PROVIDER=stripe; nothing else in the
 * codebase needs to change, because routes/orders.js only ever calls
 * `provider.createPayment()` and `provider.confirm()`.
 */

import { customSummary } from '../custom-size.js';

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
 * Stripe, for when keys exist. To switch on:
 *   1. npm install stripe --prefix server
 *   2. set STRIPE_SECRET_KEY and PAYMENT_PROVIDER=stripe in server/.env
 *   3. uncomment the body below
 *   4. point a webhook at POST /api/orders/webhook to flip orders to `paid`
 */
export const stripeProvider = {
  name: 'stripe',

  async createPayment(order) {
    throw new Error(
      'Stripe is not wired up yet. Install the stripe package, set STRIPE_SECRET_KEY ' +
      'and uncomment the implementation in server/src/payments/provider.js.');

    /*
    const Stripe = (await import('stripe')).default;
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    // Before this goes live: order.discount (sale, bundles and coupon) must come
    // off too -- e.g. as one Stripe coupon of that amount in `discounts` -- or
    // Stripe would charge the full prices. order.shipping is regular + urgent delivery.
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: order.email,
      client_reference_id: order.reference,
      line_items: order.items.map(item => ({
        quantity: item.quantity,
        price_data: {
          currency: 'usd',
          unit_amount: Math.round(item.price * 100),
          product_data: {
            name: item.title,
            description: [item.size, item.color, item.custom && customSummary(item.custom)].filter(Boolean).join(' / '),
          },
        },
      })),
      shipping_options: order.shipping > 0
        ? [{ shipping_rate_data: {
              type: 'fixed_amount',
              fixed_amount: { amount: Math.round(order.shipping * 100), currency: 'usd' },
              display_name: 'Shipping',
            } }]
        : undefined,
      success_url: `${process.env.PUBLIC_WEB_URL}${order.lang === 'es' ? '/es' : ''}/order/${order.reference}?paid=1`,
      cancel_url: `${process.env.PUBLIC_WEB_URL}${order.lang === 'es' ? '/es' : ''}/checkout?cancelled=1`,
    });
    return { reference: session.id, state: 'awaiting_payment', redirectUrl: session.url };
    */
  },

  async confirm(order) {
    throw new Error('Stripe confirm() is not implemented yet.');
  },

  /**
   * A shopper's saved cards, for their account page: brand, last four and
   * expiry only -- the card itself never reaches this server. Cards are saved
   * by Stripe when a signed-in shopper ticks "save this card" at checkout: in
   * createPayment, pass `customer` (a Stripe customer found or made by the
   * shopper's email) and `payment_intent_data: { setup_future_usage: 'off_session' }`.
   */
  async savedMethods(customer) {
    return [];
    /*
    const Stripe = (await import('stripe')).default;
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const found = await stripe.customers.list({ email: customer.email, limit: 1 });
    if (!found.data.length) return [];
    const cards = await stripe.paymentMethods.list({ customer: found.data[0].id, type: 'card' });
    return cards.data.map(m => ({ id: m.id, brand: m.card.brand, last4: m.card.last4, expMonth: m.card.exp_month, expYear: m.card.exp_year }));
    */
  },
};

export const provider =
  process.env.PAYMENT_PROVIDER === 'stripe' ? stripeProvider : demoProvider;
