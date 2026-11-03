/** Google Analytics: the storefront's tag ID, and the admin's Analytics page (analytics.js). */
import { Router } from 'express';
import { requireAdmin } from '../auth.js';
import {
  analyticsReport, analyticsSettings, saveAnalyticsSettings, liveVisitors, testConnection,
  tagId, today, validDay, daysBetween,
} from '../analytics.js';

export const analyticsPublicRouter = Router();

// the storefront loads Google's tag only when an ID is set
analyticsPublicRouter.get('/analytics/tag', (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ measurementId: tagId() });
});

export const analyticsAdminRouter = Router();
analyticsAdminRouter.use(requireAdmin);

analyticsAdminRouter.get('/', async (req, res, next) => {
  try {
    const to = validDay(req.query.to) ? req.query.to : today();
    const from = validDay(req.query.from) ? req.query.from : to;
    if (from > to) return res.status(400).json({ error: 'The start date is after the end date.' });
    if (daysBetween(from, to) > 731) return res.status(400).json({ error: 'Pick two years or less.' });
    res.json(await analyticsReport(from, to));
  } catch (err) { next(err); }
});

analyticsAdminRouter.get('/live', async (req, res) => {
  try { res.json({ visitors: await liveVisitors() }); }
  catch (err) { res.json({ visitors: null, error: err.message }); }
});

analyticsAdminRouter.get('/settings', (req, res) => res.json(analyticsSettings()));

analyticsAdminRouter.put('/settings', async (req, res) => {
  let settings;
  try { settings = saveAnalyticsSettings(req.body || {}); }
  catch (err) { return res.status(400).json({ error: err.message }); }
  // say straight away whether Google will share the property with the key
  let check = null;
  if (settings.reporting) {
    try { await testConnection(); check = { ok: true }; }
    catch (err) { check = { ok: false, error: err.message }; }
  }
  res.json({ settings, check });
});
