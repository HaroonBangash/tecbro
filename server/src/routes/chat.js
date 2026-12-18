/**
 * The shop assistant's endpoints (assistant.js does the answering).
 *
 *   GET  /api/chat/status   whether the chat shows, and its greeting
 *   POST /api/chat          a multipart form: `messages`, the conversation as
 *                           JSON [{ role: 'user' | 'model', text }], newest
 *                           last, and up to three `files` for the newest one
 *
 * Anyone can post here and every answer spends the shop's free Gemini
 * allowance, so it is guarded: a few questions a minute and a day's worth
 * per address, a ceiling for the whole site, short messages, a short
 * history, and attachments checked by their bytes, not their names.
 */
import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { answer, chatSettings } from '../assistant.js';
import { getContent } from '../db.js';

export const chatRouter = Router();

const PER_MINUTE = 8;
const PER_DAY = 80;
const SITE_PER_DAY = () => Number(process.env.CHAT_DAILY_LIMIT) || 1500;
const HISTORY = 14;          // messages sent to the model, the newest one included
const MAX_TEXT = 1000;       // characters in what a shopper sends
const FILE_MAX = 5 * 1024 * 1024;

/* the shop's email as admin › Settings has it */
const shopEmail = () => getContent('site')?.email || 'info@tecbro.co';
const BUSY = () => `I am getting a lot of questions right now and cannot answer this one. You can leave the team a message below, or email ${shopEmail()}, and they will come back to you, usually the same business day.`;

chatRouter.get('/chat/status', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(chatSettings());
});

/* ----------------------------------------------------------------- limits */
const seen = new Map();      // address -> times of its questions today
let site = { day: '', count: 0 };

function allowed(who) {
  const now = Date.now();
  const times = (seen.get(who) || []).filter(t => t > now - 86400e3);
  if (times.filter(t => t > now - 60e3).length >= PER_MINUTE) return 'Too many questions at once. Give it a minute and ask again.';
  if (times.length >= PER_DAY) return `That is all the questions I can take from here today. The team can help by email at ${shopEmail()}.`;
  const day = new Date().toISOString().slice(0, 10);
  if (site.day !== day) site = { day, count: 0 };
  if (site.count >= SITE_PER_DAY()) return BUSY();
  times.push(now);
  seen.set(who, times);
  site.count++;
  if (seen.size > 5000) for (const [k, v] of seen) if (v[v.length - 1] < now - 86400e3) seen.delete(k);
  return null;
}

/* nginx sets X-Real-IP from the connection, which a visitor cannot forge */
const addressOf = req => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();

/* -------------------------------------------------------- personal details
   Blanked before anything is sent to Google. Orders have their own form, so
   nothing the assistant does needs these. */
const SCRUB = [
  [/[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/gi, '[email removed]'],
  [/\b(?:\d[ -]?){12,18}\d\b/g, '[card number removed]'],
  [/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '[phone removed]'],
];
export const scrub = text => SCRUB.reduce((t, [re, to]) => t.replace(re, to), text);

/* ------------------------------------------------------------ attachments */
const TYPES = [
  { mime: 'application/pdf', test: b => b.subarray(0, 5).toString('latin1') === '%PDF-' },
  { mime: 'image/png', test: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/jpeg', test: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/webp', test: b => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
];
const FILE_ERROR = 'Attach photos (JPG, PNG or WebP) or one PDF, up to 5MB each.';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: FILE_MAX, files: 3, fields: 4, fieldSize: 64 * 1024 },
});

/**
 * Photos are shrunk and re-encoded: smaller to send and cheaper to read, and
 * re-encoding drops what the camera wrote into the file -- the place it was
 * taken among it.
 */
async function prepare(files) {
  const out = [];
  let pdfs = 0;
  for (const f of files) {
    const type = TYPES.find(t => t.test(f.buffer));
    if (!type) throw new Error(FILE_ERROR);
    if (type.mime === 'application/pdf') {
      if (++pdfs > 1) throw new Error('One PDF at a time, please.');
      out.push({ inlineData: { mimeType: type.mime, data: f.buffer.toString('base64') } });
      continue;
    }
    const jpeg = await sharp(f.buffer, { limitInputPixels: 50e6 }).rotate()
      .resize(1280, 1280, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer()
      .catch(() => { throw new Error(FILE_ERROR); });
    out.push({ inlineData: { mimeType: 'image/jpeg', data: jpeg.toString('base64') } });
  }
  return out;
}

/** the conversation as Gemini wants it: alternating turns, a shopper first */
function toContents(messages) {
  const list = (Array.isArray(messages) ? messages : [])
    .filter(m => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string')
    .slice(-HISTORY)
    .map(m => ({ role: m.role, text: m.text.slice(0, m.role === 'user' ? MAX_TEXT : 4000) }));
  while (list.length && list[0].role !== 'user') list.shift();
  const out = [];
  for (const m of list) {
    const text = m.role === 'user' ? scrub(m.text) : m.text;
    const prev = out[out.length - 1];
    if (prev && prev.role === m.role) prev.parts[0].text += `\n\n${text}`;
    else out.push({ role: m.role, parts: [{ text }] });
  }
  return out;
}

chatRouter.post('/chat', (req, res, next) => {
  upload.array('files', 3)(req, res, err => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' || err.code === 'LIMIT_FILE_COUNT' ? FILE_ERROR : 'That could not be sent.' });
    next();
  });
}, async (req, res) => {
  if (!chatSettings().enabled) return res.status(503).json({ error: 'The assistant is switched off.' });

  let messages;
  try { messages = JSON.parse(req.body?.messages || '[]'); } catch { messages = null; }
  const contents = toContents(messages);
  const last = contents[contents.length - 1];
  if (!last || last.role !== 'user' || !last.parts[0].text.trim()) {
    return res.status(400).json({ error: 'Type a question first.' });
  }

  const limit = allowed(addressOf(req));
  if (limit) return res.status(429).json({ error: limit, reply: limit, actions: [{ type: 'contact', topic: '' }] });

  try {
    if (req.files?.length) last.parts.push(...await prepare(req.files));
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  try {
    const out = await answer(contents, { lang: req.body?.lang === 'es' ? 'es' : 'en' });
    res.json({ reply: out.text, products: out.products, actions: out.actions });
  } catch (err) {
    console.warn('assistant: no answer:', err.message?.slice(0, 200));
    res.status(503).json({ error: BUSY(), reply: BUSY(), actions: [{ type: 'contact', topic: '' }] });
  }
});
