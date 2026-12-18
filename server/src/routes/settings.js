/**
 * admin › Settings and the admin helper (settings.js, admin-helper.js).
 *
 *   GET  /api/admin/settings               the groups, the fields and their values
 *   PUT  /api/admin/settings               { patch: { fieldId: value } } -- saved everywhere it shows
 *   GET  /api/admin/settings/find?q=       where some text shows on the website
 *   POST /api/admin/settings/replace       { find, replace, keys? } -- change it there
 *   GET  /api/admin/helper                 whether the helper can use AI, and its starting suggestions
 *   POST /api/admin/helper                 { messages: [{ role, text }] } -- its answer and any Apply cards
 */
import { Router } from 'express';
import { requireAdmin } from '../auth.js';
import { GROUPS, FIELDS, currentSettings, saveSettings, findText, replaceText } from '../settings.js';
import { helperAnswer, helperStatus } from '../admin-helper.js';

export const settingsAdminRouter = Router();
settingsAdminRouter.use(requireAdmin);

const fail = (res, err) => {
  if (!err.status) console.error('settings:', err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Saving failed. Nothing was changed.' });
};

settingsAdminRouter.get('/', (req, res) => {
  res.json({
    groups: GROUPS,
    fields: FIELDS.map(({ id, group, kind, label, help }) => ({ id, group, kind, label, help: help || '' })),
    values: currentSettings(),
  });
});

settingsAdminRouter.put('/', (req, res) => {
  try { res.json(saveSettings(req.body?.patch)); } catch (err) { fail(res, err); }
});

settingsAdminRouter.get('/find', (req, res) => {
  res.json(findText(req.query.q));
});

settingsAdminRouter.post('/replace', (req, res) => {
  try { res.json(replaceText(req.body?.find, req.body?.replace, req.body?.keys)); } catch (err) { fail(res, err); }
});

export const helperAdminRouter = Router();
helperAdminRouter.use(requireAdmin);

/* a ceiling, so a stuck page cannot spend the day's free AI allowance */
let today = { day: '', count: 0 };
const PER_DAY = 300;

helperAdminRouter.get('/', (req, res) => res.json(helperStatus()));

helperAdminRouter.post('/', async (req, res) => {
  const list = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const messages = list.slice(-12)
    .map(m => ({ role: m?.role === 'model' ? 'model' : 'user', text: String(m?.text || '').slice(0, 1500).trim() }))
    .filter(m => m.text);
  if (!messages.length || messages[messages.length - 1].role !== 'user') return res.status(400).json({ error: 'Ask a question first.' });
  const day = new Date().toISOString().slice(0, 10);
  if (today.day !== day) today = { day, count: 0 };
  const ai = today.count < PER_DAY;
  if (ai) today.count++;
  try {
    res.json(await helperAnswer(messages, { ai }));
  } catch (err) {
    console.error('helper:', err);
    res.status(500).json({ error: 'The helper could not answer just now. Try again in a minute.' });
  }
});
