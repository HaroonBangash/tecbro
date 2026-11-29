/**
 * Outreach: first emails written by Gemini for each business, from the sales
 * kit -- the same key and models as the shop's chat assistant (assistant.js).
 *
 * A first email is made at once from the kit's template, marked ai=pending,
 * and this rewrites it in the background, one at a time, so starting 300
 * businesses never waits on the model. If the model fails, or writes
 * something that breaks the rules below, the template's text stays and the
 * draft says why. A draft edited by hand is not touched again.
 *
 * What the model is told about a business: its name, trade, city, crew size
 * and website -- nothing about the person (no name, address or notes). The
 * free tier's prompts may be read by Google; contact details stay out.
 *
 * The chat assistant shares the daily allowance, so drafts stop at
 * sending.aiPerDay a day (settings) and the rest wait for tomorrow.
 */
import { db } from '../db.js';
import { assistantKey } from '../assistant.js';
import {
  getKit, settings, saveState, industryOf, fieldsFor, fill, nyDay, addEvent,
} from './store.js';

const API = () => (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
const MODELS = () => (process.env.GEMINI_MODELS || 'gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-2.5-flash-lite')
  .split(',').map(s => s.trim()).filter(Boolean);
const TIMEOUT = 30000;
const GAP = 4500;          // between two drafts: well inside the free tier's requests a minute
const MAX_TRIES = 3;

export const aiAvailable = () => Boolean(assistantKey());

const resting = new Map();   // model -> time it may be tried again

const SYSTEM = `You write the first cold email from Tecbro to one business.
Tecbro is a New York supplier of cold-weather workwear (the CHILL-BLOC® line) that sells to crews in bulk.

Rules:
- Plain text. 90 to 150 words in the body. No emojis, no exclamation marks, no ALL CAPS, no markdown, no bullet symbols other than "• ".
- Start the body with exactly "Hi {{first_name}}," on its own line, and end it with "{{signature}}" on its own line. Write those two placeholders exactly like that; never write a person's name.
- Open with one specific, plausible sentence about the cold-weather problems of this kind of business in its city or region. Never claim to know facts about the business that you were not given; do not say you visited their website.
- Name two or three of the given products, only from the list given, with their ratings where given.
- Use only the facts given about Tecbro. Do not invent discounts, prices, delivery times, certifications, customers or free samples.
- No links. Do not mention unsubscribing; that is added below the email.
- End with one simple question asking whether a quote for their crew would help.
- The subject: under 60 characters, specific to the business or its trade, sentence case, not salesy, no question marks.
Answer as JSON: {"subject": "...", "body": "..."}`;

function facts(lead, kit) {
  const ind = industryOf(kit, lead.industry);
  const f = fieldsFor(lead, { kit });
  const site = (lead.website || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return [
    'The business:',
    `- Name: ${lead.company}`,
    `- Trade: ${ind.label}`,
    lead.city || lead.state ? `- Location: ${[lead.city, lead.state].filter(Boolean).join(', ')}` : '',
    lead.crew_size ? `- Crew size: about ${lead.crew_size} people` : '',
    site ? `- Website: ${site}` : '',
    '',
    `What usually matters to this trade: ${ind.pain}`,
    '',
    'Products to choose from for this trade:',
    f.products,
    '',
    'About Tecbro:',
    kit.elevator,
    ...kit.valueProps.map(v => `- ${v}`),
    f.pricing_short ? `Volume pricing: ${f.pricing_short.replace(/^\s*\(|\)$/g, '')}` : 'Volume pricing: on request (do not give numbers).',
    '',
    'The usual template, for tone and length (do not copy it word for word):',
    kit.sequence[0].body,
  ].filter(l => l !== null).join('\n');
}

class ModelError extends Error {
  constructor(message, { retryable = false, rest = 0 } = {}) { super(message); Object.assign(this, { retryable, rest }); }
}

async function ask(model, lead, kit) {
  let res;
  try {
    res = await fetch(`${API()}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': assistantKey() },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: facts(lead, kit) }] }],
        generationConfig: {
          temperature: 0.8, maxOutputTokens: 4096, responseMimeType: 'application/json',
          responseSchema: { type: 'OBJECT', properties: { subject: { type: 'STRING' }, body: { type: 'STRING' } }, required: ['subject', 'body'] },
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT),
    });
  } catch (err) {
    throw new ModelError(`unreachable: ${err.message}`, { retryable: true, rest: 5 * 60e3 });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.error?.message || `HTTP ${res.status}`;
    if (res.status === 429) {
      const daily = (data.error?.details || []).some(d => (d.violations || []).some(v => /PerDay/i.test(v.quotaId || '')));
      throw new ModelError(msg, { retryable: true, rest: daily ? 3600e3 : 60e3 });
    }
    if (res.status === 404) throw new ModelError(msg, { retryable: true, rest: 6 * 3600e3 });
    if (res.status >= 500) throw new ModelError(msg, { retryable: true, rest: 2 * 60e3 });
    throw new ModelError(msg);
  }
  const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  let out;
  try { out = JSON.parse(text); } catch { throw new ModelError('the answer was not JSON', { retryable: true }); }
  return out;
}

/** the model's email, checked against the rules; throws when it breaks one */
export function checkDraft(out) {
  let subject = String(out?.subject || '').replace(/^["'\s]+|["'\s]+$/g, '').replace(/\s+/g, ' ');
  let body = String(out?.body || '').replace(/\r/g, '').trim();
  if (subject.length < 4 || subject.length > 90) throw new Error('the subject was missing or too long');
  if (/https?:\/\/|www\./i.test(body)) throw new Error('it put a link in');
  if (/\{\{(?!\s*(first_name|signature)\s*\}\})/.test(body + subject)) throw new Error('it used an unknown placeholder');
  if (!/\{\{\s*first_name\s*\}\}/.test(body)) body = `Hi {{first_name}},\n\n${body}`;
  if (!/\{\{\s*signature\s*\}\}/.test(body)) body = `${body}\n\n{{signature}}`;
  const words = body.replace(/\{\{[^}]+\}\}/g, '').split(/\s+/).filter(Boolean).length;
  if (words < 40 || words > 260) throw new Error(`it was ${words} words long`);
  subject = subject.replace(/[?!]+$/, '');
  return { subject, body };
}

/** asks each model in turn; { subject, body, model } with the placeholders filled */
export async function writeFirstEmail(lead, kit = getKit()) {
  let last = null;
  for (const model of MODELS()) {
    if ((resting.get(model) || 0) > Date.now()) continue;
    try {
      const raw = await ask(model, lead, kit);
      const { subject, body } = checkDraft(raw);
      const f = fieldsFor(lead, { kit });
      return { subject: fill(subject, f), body: fill(body, f), model };
    } catch (err) {
      console.warn(`outreach ai: ${model} failed: ${String(err.message).slice(0, 160)}`);
      if (err.rest) resting.set(model, Date.now() + err.rest);
      // a rule broken is worth another try (the next model, or later); a bad key or request is not
      if (err instanceof ModelError && !err.retryable) throw err;
      last = err instanceof ModelError ? err : new ModelError(err.message, { retryable: true });
    }
  }
  throw last || new ModelError('every model is resting', { retryable: true });
}

/* -------------------------------------------------------------- the queue */

let running = false;
let timer = null;

function usedToday() {
  const s = settings();
  return s.aiDay === nyDay() ? (s.aiCount || 0) : 0;
}
function countOne() {
  const s = settings();
  const day = nyDay();
  saveState({ aiDay: day, aiCount: (s.aiDay === day ? s.aiCount || 0 : 0) + 1 });
}

export function aiQueueState() {
  const s = settings();
  return {
    available: aiAvailable(),
    pending: db.prepare("SELECT COUNT(*) n FROM outreach_emails WHERE ai = 'pending' AND status IN ('draft', 'queued')").get().n,
    usedToday: usedToday(),
    perDay: s.sending.aiPerDay,
  };
}

/** wakes the queue (after new drafts are made); safe to call any time */
export function kickAi(delay = 200) {
  if (timer || running) return;
  timer = setTimeout(() => { timer = null; runAi(); }, delay);
}

async function runAi() {
  if (running) return;
  running = true;
  let next = GAP;
  try {
    const s = settings();
    const row = db.prepare(`SELECT e.id, e.lead_id, e.tries FROM outreach_emails e
                            WHERE e.ai = 'pending' AND e.status = 'draft' ORDER BY e.id LIMIT 1`).get();
    if (!row) { next = 0; return; }
    if (!aiAvailable()) {
      db.prepare("UPDATE outreach_emails SET ai = 'failed', ai_note = 'No AI key is set up; the template was used.' WHERE ai = 'pending'").run();
      next = 0; return;
    }
    if (usedToday() >= s.sending.aiPerDay) { next = 15 * 60e3; return; }   // the day's allowance is used; look again later
    const lead = db.prepare('SELECT * FROM outreach_leads WHERE id = ?').get(row.lead_id);
    try {
      const out = await writeFirstEmail(lead);
      countOne();
      // only if nobody has edited it (or cancelled it) meanwhile
      const r = db.prepare(`UPDATE outreach_emails SET subject = ?, body = ?, ai = 'done', ai_note = ?
                            WHERE id = ? AND ai = 'pending' AND status = 'draft'`).run(out.subject, out.body, `Written by ${out.model}`, row.id);
      if (r.changes) addEvent(lead.id, 'note', 'AI wrote the first email (waiting for your approval)');
    } catch (err) {
      const tries = row.tries + 1;
      const giveUp = !err.retryable || tries >= MAX_TRIES;
      db.prepare(`UPDATE outreach_emails SET tries = ?, ai = ?, ai_note = ? WHERE id = ? AND ai = 'pending'`)
        .run(tries, giveUp ? 'failed' : 'pending', giveUp ? `AI could not write it (${String(err.message).slice(0, 140)}); the template was used.` : '', row.id);
      if (!giveUp) next = MODELS().every(m => (resting.get(m) || 0) > Date.now()) ? 60e3 : GAP;
    }
  } catch (err) {
    console.error('outreach ai:', err);
    next = 60e3;
  } finally {
    running = false;
    if (next) { timer = setTimeout(() => { timer = null; runAi(); }, next); }
  }
}

/** starts the queue on boot, for drafts left pending by a restart */
export function startAi() { kickAi(5000); }
