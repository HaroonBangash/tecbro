/**
 * A signed-in shopper's own things, over HTTP (logic in profile.js). Every
 * route needs the shopper's session cookie and only ever touches their rows.
 *
 *   GET    /api/account/addresses
 *   POST   /api/account/addresses             { ...address, isDefault? }
 *   PUT    /api/account/addresses/:id         { ...address, isDefault? }
 *   POST   /api/account/addresses/:id/default
 *   DELETE /api/account/addresses/:id
 *
 *   GET    /api/account/saved/:kind            sizes | wishlist | basket
 *   PUT    /api/account/saved/:kind            { data }
 *
 *   GET    /api/account/payment-methods        what the payment processor keeps
 *   PUT    /api/account/details                { name }
 *   PUT    /api/account/password               { current, password }
 */
import { Router } from 'express';
import { CUSTOMER_COOKIE, changePassword, customerFor } from '../customers.js';
import {
  KINDS, addAddress, addressesFor, checkAddress, checkSizes, cleanSaved, getSaved, putSaved,
  removeAddress, renameCustomer, setDefaultAddress, updateAddress,
} from '../profile.js';
import { provider } from '../payments/provider.js';

export const profileRouter = Router();

/* signed in, or 401; nothing here is ever cached */
profileRouter.use('/account', (req, res, next) => {
  if (['/addresses', '/saved', '/payment-methods', '/details', '/password'].some(p => req.path === p || req.path.startsWith(`${p}/`))) {
    res.set('Cache-Control', 'no-store');
    req.customer = customerFor(req.cookies?.[CUSTOMER_COOKIE]);
    if (!req.customer) return res.status(401).json({ error: 'Not signed in' });
  }
  next();
});

/* ------------------------------------------------------------ addresses */
profileRouter.get('/account/addresses', (req, res) => {
  res.json({ addresses: addressesFor(req.customer.id) });
});

profileRouter.post('/account/addresses', (req, res) => {
  const { value, errors } = checkAddress(req.body);
  if (Object.keys(errors).length) return res.status(400).json({ errors });
  const out = addAddress(req.customer.id, value, { isDefault: !!req.body?.isDefault });
  if (out.error) return res.status(409).json({ errors: { form: out.error } });
  res.status(out.existing ? 200 : 201).json({ address: out.address, addresses: addressesFor(req.customer.id) });
});

profileRouter.put('/account/addresses/:id', (req, res) => {
  const { value, errors } = checkAddress(req.body);
  if (Object.keys(errors).length) return res.status(400).json({ errors });
  const address = updateAddress(req.customer.id, req.params.id, value, { isDefault: !!req.body?.isDefault });
  if (!address) return res.status(404).json({ error: 'No such address' });
  res.json({ address, addresses: addressesFor(req.customer.id) });
});

profileRouter.post('/account/addresses/:id/default', (req, res) => {
  if (!setDefaultAddress(req.customer.id, req.params.id)) return res.status(404).json({ error: 'No such address' });
  res.json({ addresses: addressesFor(req.customer.id) });
});

profileRouter.delete('/account/addresses/:id', (req, res) => {
  if (!removeAddress(req.customer.id, req.params.id)) return res.status(404).json({ error: 'No such address' });
  res.json({ addresses: addressesFor(req.customer.id) });
});

/* ------------------------------------------------ sizes, wishlist, basket */
profileRouter.get('/account/saved/:kind', (req, res) => {
  if (!KINDS.includes(req.params.kind)) return res.status(404).json({ error: 'Unknown endpoint' });
  res.json(getSaved(req.customer.id, req.params.kind));
});

profileRouter.put('/account/saved/:kind', (req, res) => {
  const { kind } = req.params;
  if (!KINDS.includes(kind)) return res.status(404).json({ error: 'Unknown endpoint' });
  if (kind === 'sizes') {
    const { errors } = checkSizes(req.body?.data);
    if (Object.keys(errors).length) return res.status(400).json({ errors });
  }
  const data = cleanSaved(kind, req.body?.data);
  if (data === null) return res.status(400).json({ error: 'That is not a list.' });
  if (JSON.stringify(data).length > 60000) return res.status(413).json({ error: 'That is too much to keep.' });
  res.json(putSaved(req.customer.id, kind, data));
});

/* ------------------------------------------------------ payment methods */
profileRouter.get('/account/payment-methods', async (req, res, next) => {
  try {
    const methods = await provider.savedMethods?.(req.customer) || [];
    res.json({ live: provider.name !== 'demo', methods });
  } catch (e) { next(e); }
});

/* ------------------------------------------------------------- details */
profileRouter.put('/account/details', (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ errors: { name: 'Please enter your name.' } });
  renameCustomer(req.customer.id, name);
  res.json({ customer: customerFor(req.cookies?.[CUSTOMER_COOKIE]) });
});

profileRouter.put('/account/password', (req, res) => {
  const out = changePassword(req.customer.id, req.body?.current, req.body?.password, req.cookies?.[CUSTOMER_COOKIE]);
  if (out.error) return res.status(400).json({ errors: out.error });
  res.json({ ok: true, customer: customerFor(req.cookies?.[CUSTOMER_COOKIE]) });
});
