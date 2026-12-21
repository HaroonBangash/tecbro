/** Outreach (admin › Outreach) and its one public page, unsubscribing. See outreach/store.js. */
import { Router } from 'express';
import { requireAdmin } from '../auth.js';
import { db } from '../db.js';
import {
  STATUSES, settings, publicSettings, saveSettings, getKit, saveKit, resetKit, defaultKit, draftFor, fill, fieldsFor,
  footer, listLeads, leadIds, statusCounts, allTags, leadDetail, createLead, updateLead, deleteLeads, importLeads,
  getLead, setStatus, stopSequence, addEvent, suppressed, tagList, matchIndustry, toCsv, leadForToken, now, nyDay,
  mailboxReady, saveMailbox, EMAIL, connected, senders, mailboxFor, signature,
} from '../outreach/store.js';
import { FIELDS, TEMPLATES } from '../outreach/kit.js';
import { DESIGNS, renderDesign } from '../outreach/designs.js';
import { industryOf, shopSite } from '../outreach/store.js';
import { aiAvailable, aiQueueState, kickAi, writeFirstEmail } from '../outreach/ai.js';
import { sendingState, sendTest, checkInbox, capToday, mailboxFigures, verifyMailbox, sendNow } from '../outreach/mail.js';
import { listMessages, unreadCounts, readMessage, markAnswered, markUnread, sendAttachment } from '../outreach/inbox.js';

export const outreachAdminRouter = Router();
outreachAdminRouter.use(requireAdmin);

const ids = v => (Array.isArray(v) ? v : []).map(Number).filter(n => Number.isInteger(n) && n > 0).slice(0, 10000);

/* --------------------------------------------------------------- overview */

outreachAdminRouter.get('/overview', (req, res) => {
  const counts = statusCounts();
  const sent = db.prepare("SELECT COUNT(*) n FROM outreach_emails WHERE status = 'sent'").get().n;
  const contactedLeads = db.prepare("SELECT COUNT(DISTINCT lead_id) n FROM outreach_emails WHERE status = 'sent'").get().n;
  const replied = db.prepare('SELECT COUNT(*) n FROM outreach_leads WHERE replied_at IS NOT NULL').get().n;
  const won = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(won_value), 0) v FROM outreach_leads WHERE status = 'won'").get();
  const days = [];
  for (let i = 13; i >= 0; i--) days.push(nyDay(new Date(Date.now() - i * 864e5)));
  const sentRows = db.prepare("SELECT sent_at FROM outreach_emails WHERE status = 'sent' AND sent_at >= ?")
    .all(new Date(Date.now() - 15 * 864e5).toISOString());
  const replyRows = db.prepare("SELECT at FROM outreach_events WHERE kind = 'reply' AND at >= datetime('now', '-15 days')").all();
  const perDay = Object.fromEntries(days.map(d => [d, { sent: 0, replies: 0 }]));
  for (const r of sentRows) { const d = nyDay(new Date(r.sent_at)); if (perDay[d]) perDay[d].sent++; }
  for (const r of replyRows) { const d = nyDay(new Date(`${r.at.replace(' ', 'T')}Z`)); if (perDay[d]) perDay[d].replies++; }
  const recent = db.prepare(`SELECT e.id, e.kind, e.summary, e.at, l.id lead_id, l.company FROM outreach_events e
                             JOIN outreach_leads l ON l.id = e.lead_id
                             WHERE e.kind IN ('reply', 'bounce', 'unsubscribe', 'call', 'autoreply')
                             ORDER BY e.at DESC, e.id DESC LIMIT 12`).all();
  const followups = db.prepare(`SELECT id, company, contact, phone, follow_up_on, status FROM outreach_leads
                                WHERE follow_up_on != '' AND follow_up_on <= ? ORDER BY follow_up_on LIMIT 20`).all(nyDay());
  const byIndustry = db.prepare(`SELECT industry, COUNT(*) n, SUM(CASE WHEN replied_at IS NOT NULL THEN 1 ELSE 0 END) replied,
                                 SUM(CASE WHEN status = 'won' THEN 1 ELSE 0 END) won FROM outreach_leads GROUP BY industry ORDER BY n DESC`).all();
  const kit = getKit();
  const pending = db.prepare("SELECT COUNT(*) n FROM outreach_leads WHERE status IN ('new', 'contacted') AND in_sequence = 1").get().n;
  const s = settings();
  res.json({
    counts, sent, contactedLeads, replied, won: { count: won.n, value: won.v },
    replyRate: contactedLeads ? replied / contactedLeads : null,
    perDay: days.map(d => ({ day: d, ...perDay[d] })),
    recent, followups,
    byIndustry: byIndustry.map(r => ({ ...r, label: kit.industries.find(i => i.key === r.industry)?.label || r.industry })),
    sending: sendingState(), ai: aiQueueState(),
    inSequence: pending,
    setup: {
      mailbox: mailboxReady(s), sender: Boolean(s.sender.name), address: Boolean(s.address),
      pricing: kit.pricing.some(t => t.discount > 0), leads: counts.all > 0, ai: aiAvailable(),
    },
  });
});

/* ------------------------------------------------------------------ leads */

outreachAdminRouter.get('/leads', (req, res) => {
  res.json({
    ...listLeads(req.query), counts: statusCounts(), tags: allTags(), statuses: STATUSES,
    industries: getKit().industries.map(i => ({ key: i.key, label: i.label })),
  });
});

outreachAdminRouter.get('/leads/ids', (req, res) => res.json(leadIds(req.query)));

outreachAdminRouter.get('/leads/export.csv', (req, res) => {
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="tecbro-businesses-${nyDay()}.csv"`);
  res.send(`﻿${toCsv()}`);
});

outreachAdminRouter.post('/leads', (req, res) => {
  const r = createLead(req.body || {});
  if (r.errors) return res.status(400).json({ error: Object.values(r.errors)[0], errors: r.errors });
  res.status(201).json(leadDetail(r.lead.id));
});

outreachAdminRouter.post('/leads/import', (req, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : null;
  if (!rows) return res.status(400).json({ error: 'No rows were sent.' });
  res.json(importLeads(rows, { update: !!req.body.update, source: String(req.body.source || '').slice(0, 80) }));
});

outreachAdminRouter.post('/leads/bulk', (req, res) => {
  const list = ids(req.body?.ids);
  const { action, value } = req.body || {};
  if (!list.length) return res.status(400).json({ error: 'Pick at least one business.' });
  let n = 0;
  switch (action) {
    case 'status':
      for (const id of list) if (!setStatus(id, value, 'by you').error) n++;
      break;
    case 'tag': case 'untag': {
      const tags = tagList(value);
      if (!tags.length) return res.status(400).json({ error: 'Type a tag.' });
      const upd = db.prepare('UPDATE outreach_leads SET tags = ?, updated_at = ? WHERE id = ?');
      for (const id of list) {
        const l = getLead(id); if (!l) continue;
        const now_ = tagList(l.tags);
        const next = action === 'tag' ? tagList([...now_, ...tags]) : now_.filter(t => !tags.includes(t));
        upd.run(next.join(', '), now(), id); n++;
      }
      break;
    }
    case 'industry': {
      const key = matchIndustry(value);
      n = list.reduce((a, id) => a + db.prepare('UPDATE outreach_leads SET industry = ?, updated_at = ? WHERE id = ?').run(key, now(), id).changes, 0);
      break;
    }
    case 'start': return res.json(startLeads(list));
    case 'stop':
      for (const id of list) { stopSequence(id, 'stopped by you'); n++; }
      break;
    case 'delete':
      n = deleteLeads(list);
      break;
    default:
      return res.status(400).json({ error: 'Unknown action' });
  }
  res.json({ done: n });
});

outreachAdminRouter.get('/leads/:id', (req, res) => {
  const d = leadDetail(req.params.id);
  if (!d) return res.status(404).json({ error: 'No such business' });
  res.json({ ...d, industries: getKit().industries.map(i => ({ key: i.key, label: i.label })) });
});

outreachAdminRouter.put('/leads/:id', (req, res) => {
  const r = updateLead(req.params.id, req.body || {});
  if (r.missing) return res.status(404).json({ error: 'No such business' });
  if (r.errors) return res.status(400).json({ error: Object.values(r.errors)[0], errors: r.errors });
  res.json(leadDetail(r.lead.id));
});

outreachAdminRouter.delete('/leads/:id', (req, res) => {
  deleteLeads([Number(req.params.id)]);
  res.status(204).end();
});

outreachAdminRouter.post('/leads/:id/note', (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) return res.status(404).json({ error: 'No such business' });
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Write the note first.' });
  addEvent(lead.id, 'note', text.split('\n')[0].slice(0, 120), text);
  res.json(leadDetail(lead.id));
});

const CALL_OUTCOMES = {
  talked: 'Talked', voicemail: 'Left a voicemail', 'no-answer': 'No answer', 'call-back': 'Asked to call back',
  interested: 'Interested', 'not-interested': 'Not interested', 'wrong-number': 'Wrong number',
};

outreachAdminRouter.post('/leads/:id/call', (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) return res.status(404).json({ error: 'No such business' });
  const outcome = CALL_OUTCOMES[req.body?.outcome] ? req.body.outcome : 'talked';
  const note = String(req.body?.note || '').trim();
  addEvent(lead.id, 'call', `Call: ${CALL_OUTCOMES[outcome]}`, note);
  db.prepare('UPDATE outreach_leads SET last_contact_at = ?, updated_at = ? WHERE id = ?').run(now(), now(), lead.id);
  if (outcome === 'interested') setStatus(lead.id, 'interested', 'on a call');
  else if (outcome === 'not-interested') setStatus(lead.id, 'lost', 'on a call');
  else if (lead.status === 'new') setStatus(lead.id, 'contacted', 'called');
  const followUpOn = String(req.body?.followUpOn || '');
  db.prepare('UPDATE outreach_leads SET follow_up_on = ? WHERE id = ?').run(/^\d{4}-\d{2}-\d{2}$/.test(followUpOn) ? followUpOn : '', lead.id);
  res.json(leadDetail(lead.id));
});

/** "On Dec 5, 2026, 10:46 AM, Harry <x@y> wrote:" and the email under it, each line with "> " */
function quote(text, at, who) {
  if (!String(text || '').trim()) return '';
  const date = new Date(at).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' });
  const lines = String(text).replace(/\r/g, '').trim().slice(0, 8000).split('\n').map(l => `> ${l}`.trimEnd());
  return `\n\nOn ${date}, ${who} wrote:\n${lines.join('\n')}`;
}

const sqlTime = v => (/T/.test(v) ? v : `${String(v).replace(' ', 'T')}Z`);

/** the mailbox a business is written from: its own, else a sending one, else any connected */
function fromFor(lead) {
  const s = settings();
  const own = lead.mailbox && mailboxFor(lead.mailbox, s);
  return (own?.pass && own) || senders(s)[0] || connected(s)[0] || null;
}

/**
 * What the business page's email box needs: who it goes from, the subject and
 * the signature, and everything to start an email from (Dec 2026, so the
 * sales kit is used where the email is written): the kit's own emails and the
 * ready-made ones, already filled in for this business, and the designs.
 */
outreachAdminRouter.get('/leads/:id/compose', (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) return res.status(404).json({ error: 'No such business' });
  const first = db.prepare("SELECT subject FROM outreach_emails WHERE lead_id = ? AND status = 'sent' ORDER BY sent_at LIMIT 1").get(lead.id);
  const replied = db.prepare("SELECT 1 FROM outreach_events WHERE lead_id = ? AND kind = 'reply' LIMIT 1").get(lead.id);
  const kit = getKit();
  const f = fieldsFor(lead, { kit });
  const thread = first ? `Re: ${first.subject.replace(/^(re:\s*)+/i, '')}` : '';
  /* a follow-up has no subject of its own: it answers the first email (or, when
     nothing has gone yet, takes the kit's first subject) */
  const subjectOf = (subject, opener) => (opener || !thread ? fill(subject || kit.sequence[0].subject, f) : thread);
  const starts = [
    ...kit.sequence.map((t, i) => ({
      key: `kit-${i + 1}`, group: 'kit', first: i === 0, design: t.design || 'plain',
      name: i === 0 ? 'Your first email' : `Your follow-up ${i}`,
      style: i === 0 ? 'The first email of your sales kit, as the automatic emails send it.' : `Follow-up ${i} of your sales kit (sent ${t.delayDays} days after the one before).`,
      subject: subjectOf(t.subject, i === 0 || !!t.subject?.trim()), body: fill(t.body, f),
    })),
    ...TEMPLATES.map(t => ({
      key: t.key, group: t.first ? 'first' : 'follow', first: t.first, design: t.design, name: t.name, style: t.style,
      subject: subjectOf(t.subject, t.first), body: fill(t.body, f),
    })),
  ];
  res.json({
    from: fromFor(lead)?.address || '',
    subject: thread,
    signature: signature(),
    reply: !!replied,
    emailed: !!first,
    starts,
    designs: DESIGNS,
    ai: aiAvailable(),
  });
});

/** the designed email for this business ('plain': none), and the lines added under it */
function designedFor(lead, { subject, body, design }, base = shopSite()) {
  const kit = getKit();
  const f = fieldsFor(lead, { kit });
  const words = fill(body, f);
  const html = renderDesign(design, words, {
    lead, s: settings(), kit, subject, headline: String(subject || '').replace(/^(re:\s*)+/i, ''),
    industry: industryOf(kit, lead.industry), base,
  });
  return { body: words, html };
}
const baseOf = v => (/^https?:\/\/[a-z0-9.:-]+$/i.test(String(v || '')) ? v : shopSite());

/** the email being written, as this business will see it */
outreachAdminRouter.post('/leads/:id/preview', (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) return res.status(404).json({ error: 'No such business' });
  const subject = String(req.body?.subject || '').slice(0, 200);
  const design = String(req.body?.design || 'plain');
  const { body, html } = designedFor(lead, { subject, body: String(req.body?.body || '').slice(0, 20000), design }, baseOf(req.body?.base));
  const replied = db.prepare("SELECT 1 FROM outreach_events WHERE lead_id = ? AND kind = 'reply' LIMIT 1").get(lead.id);
  res.json({ subject, body, html, footer: replied ? '' : footer(lead) });
});

/* the AI writing one business's email from its page: a few a day is plenty */
const aiUse = { day: '', n: 0 };
outreachAdminRouter.post('/leads/:id/write', async (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) return res.status(404).json({ error: 'No such business' });
  if (!aiAvailable()) return res.status(400).json({ error: 'The AI is not set up: there is no AI key.' });
  if (aiUse.day !== nyDay()) Object.assign(aiUse, { day: nyDay(), n: 0 });
  if (aiUse.n >= 60) return res.status(429).json({ error: 'The AI has written 60 emails today. Start from a ready-made email instead, or try tomorrow.' });
  aiUse.n++;
  try {
    const out = await writeFirstEmail(lead);
    res.json({ subject: out.subject, body: out.body, design: 'letter' });
  } catch {
    res.status(503).json({ error: 'The AI could not write it just now. Try again in a minute, or start from a ready-made email.' });
  }
});

/**
 * An email to the business from its page, sent now from its mailbox. When it
 * has replied, this answers its last reply (threaded, with it quoted under).
 */
outreachAdminRouter.post('/leads/:id/email', async (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) return res.status(404).json({ error: 'No such business' });
  if (!lead.email) return res.status(400).json({ error: 'This business has no email address.' });
  if (['unsubscribed', 'bounced'].includes(lead.status)) return res.status(400).json({ error: `This business is marked ${lead.status}: it is not emailed again.` });
  const m = fromFor(lead);
  if (!m) return res.status(400).json({ error: 'Connect a mailbox first, in Outreach › Settings.' });
  const sent = db.prepare("SELECT message_id FROM outreach_emails WHERE lead_id = ? AND status = 'sent' AND message_id != '' ORDER BY sent_at").all(lead.id).map(r => r.message_id);
  const last = db.prepare("SELECT body, ref, at FROM outreach_events WHERE lead_id = ? AND kind = 'reply' ORDER BY at DESC, id DESC LIMIT 1").get(lead.id);
  const design = DESIGNS.some(d => d.key === req.body?.design) ? req.body.design : 'plain';
  /* {{first_name}} and the like still in the text are filled for this business */
  const { body, html } = designedFor(lead, { subject: req.body?.subject, body: String(req.body?.body || '').trim(), design });
  try {
    await sendNow({
      from: m.address, to: lead.email, subject: req.body?.subject, leadId: lead.id, html, design,
      text: body && last ? body + quote(last.body, sqlTime(last.at), lead.contact ? `${lead.contact} <${lead.email}>` : lead.email) : body,
      inReplyTo: last?.ref || sent.at(-1) || undefined, references: sent, pitch: !last,
    });
    res.json(leadDetail(lead.id));
  } catch (err) {
    res.status(400).json({ error: err.status ? err.message : `Sending failed: ${err.response || err.message}` });
  }
});

/* ------------------------------------------------- starting the sequence */

/** puts businesses on the email sequence: their next email becomes a draft for you to approve */
function startLeads(list) {
  const s = settings();
  const kit = getKit();
  const useAi = s.sending.useAi && s.sending.aiPerDay > 0 && aiAvailable();
  const out = { started: 0, skipped: [] };
  const skip = (l, why) => out.skipped.push({ id: l.id, company: l.company, why });
  const insert = db.prepare(`INSERT INTO outreach_emails (lead_id, step, subject, body, status, ai) VALUES (?, ?, ?, ?, 'draft', ?)`);
  for (const id of list) {
    const l = getLead(id);
    if (!l) continue;
    if (!l.email || !EMAIL.test(l.email)) { skip(l, 'no email address'); continue; }
    if (suppressed(l.email) || ['unsubscribed', 'bounced'].includes(l.status)) { skip(l, 'unsubscribed or bounced'); continue; }
    if (!['new', 'contacted'].includes(l.status)) { skip(l, `already ${l.status}`); continue; }
    if (l.mail_ok === 'none') { skip(l, 'the email domain cannot receive mail'); continue; }
    if (db.prepare("SELECT 1 FROM outreach_emails WHERE lead_id = ? AND status IN ('draft', 'queued')").get(l.id)) { skip(l, 'already has an email waiting'); continue; }
    if (l.in_sequence) { skip(l, 'already in the sequence'); continue; }
    const step = l.step + 1;
    if (!kit.sequence[step - 1]) { skip(l, 'has had every email in the sequence'); continue; }
    const d = draftFor(l, step, { kit, s });
    insert.run(l.id, step, d.subject, d.body, useAi && step === 1 ? 'pending' : '');
    db.prepare('UPDATE outreach_leads SET in_sequence = 1, next_at = NULL, updated_at = ? WHERE id = ?').run(now(), l.id);
    addEvent(l.id, 'status', `Added to the email sequence (email ${step} waiting for your approval)`);
    out.started++;
  }
  if (out.started && useAi) kickAi();
  return out;
}

/* ------------------------------------------------------------------ emails */

outreachAdminRouter.get('/emails', (req, res) => {
  const status = ['draft', 'queued', 'sent', 'failed', 'cancelled'].includes(req.query.status) ? req.query.status : 'draft';
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100));
  const page = Math.max(1, Number(req.query.page) || 1);
  const order = status === 'sent' ? 'e.sent_at DESC' : status === 'draft' ? 'e.id ASC' : 'e.id DESC';
  const total = db.prepare('SELECT COUNT(*) n FROM outreach_emails WHERE status = ?').get(status).n;
  const rows = db.prepare(`SELECT e.*, l.company, l.contact, l.email, l.industry, l.city, l.status lead_status
                           FROM outreach_emails e JOIN outreach_leads l ON l.id = e.lead_id
                           WHERE e.status = ? ORDER BY ${order} LIMIT ? OFFSET ?`).all(status, limit, (page - 1) * limit);
  const counts = Object.fromEntries(db.prepare('SELECT status, COUNT(*) n FROM outreach_emails GROUP BY status').all().map(r => [r.status, r.n]));
  const s = settings();
  res.json({
    items: rows.map(r => ({ ...r, footer: footer({ id: r.lead_id }, s) })),
    total, page, pages: Math.max(1, Math.ceil(total / limit)), counts, ai: aiQueueState(),
  });
});

outreachAdminRouter.put('/emails/:id', (req, res) => {
  const e = db.prepare('SELECT * FROM outreach_emails WHERE id = ?').get(Number(req.params.id));
  if (!e) return res.status(404).json({ error: 'No such email' });
  if (!['draft', 'queued'].includes(e.status)) return res.status(400).json({ error: 'This email has already gone.' });
  const subject = String(req.body?.subject ?? e.subject).trim().slice(0, 200);
  const body = String(req.body?.body ?? e.body).replace(/\r/g, '').trim().slice(0, 10000);
  if (!subject || !body) return res.status(400).json({ error: 'The email needs a subject and some text.' });
  // edited by hand: the AI must not write over it
  db.prepare(`UPDATE outreach_emails SET subject = ?, body = ?, ai = CASE WHEN ai = 'pending' THEN '' ELSE ai END,
              ai_note = CASE WHEN ai = 'pending' THEN 'Edited by you' ELSE ai_note END WHERE id = ?`).run(subject, body, e.id);
  res.json(db.prepare('SELECT * FROM outreach_emails WHERE id = ?').get(e.id));
});

outreachAdminRouter.post('/emails/approve', (req, res) => {
  const all = req.body?.all === true;
  const list = ids(req.body?.ids);
  if (!all && !list.length) return res.status(400).json({ error: 'Pick the emails to approve.' });
  const where = all ? "status = 'draft'" : `status = 'draft' AND id IN (${list.map(() => '?').join(',')})`;
  const args = all ? [] : list;
  const writing = db.prepare(`SELECT COUNT(*) n FROM outreach_emails WHERE ${where} AND ai = 'pending'`).get(...args).n;
  const n = db.prepare(`UPDATE outreach_emails SET status = 'queued', approved_at = ? WHERE ${where} AND ai != 'pending'`).run(now(), ...args).changes;
  res.json({ approved: n, stillWriting: writing, sending: sendingState() });
});

outreachAdminRouter.post('/emails/:id/redraft', (req, res) => {
  const e = db.prepare('SELECT * FROM outreach_emails WHERE id = ?').get(Number(req.params.id));
  if (!e || e.status !== 'draft') return res.status(400).json({ error: 'Only a draft can be rewritten.' });
  if (!aiAvailable()) return res.status(400).json({ error: 'There is no AI key set up.' });
  if (e.step !== 1) return res.status(400).json({ error: 'The AI writes first emails only; follow-ups come from the sales kit.' });
  db.prepare("UPDATE outreach_emails SET ai = 'pending', ai_note = '', tries = 0 WHERE id = ?").run(e.id);
  kickAi();
  res.json({ ok: true });
});

/** back to the sales kit's text (drops the AI's or your edits) */
outreachAdminRouter.post('/emails/:id/template', (req, res) => {
  const e = db.prepare('SELECT * FROM outreach_emails WHERE id = ?').get(Number(req.params.id));
  if (!e || !['draft', 'queued'].includes(e.status) || e.step < 1) return res.status(400).json({ error: 'Only an unsent sequence email can be reset.' });
  const d = draftFor(getLead(e.lead_id), e.step);
  if (!d) return res.status(400).json({ error: 'The sales kit no longer has this email.' });
  const subject = e.step > 1 && !getKit().sequence[e.step - 1].subject.trim() ? e.subject : d.subject;
  db.prepare("UPDATE outreach_emails SET subject = ?, body = ?, ai = '', ai_note = 'Sales kit text' WHERE id = ?").run(subject, d.body, e.id);
  res.json(db.prepare('SELECT * FROM outreach_emails WHERE id = ?').get(e.id));
});

outreachAdminRouter.post('/emails/:id/cancel', (req, res) => {
  const e = db.prepare('SELECT * FROM outreach_emails WHERE id = ?').get(Number(req.params.id));
  if (!e || !['draft', 'queued'].includes(e.status)) return res.status(400).json({ error: 'This email is not waiting to go.' });
  db.prepare("UPDATE outreach_emails SET status = 'cancelled', error = 'Cancelled by you' WHERE id = ?").run(e.id);
  if (e.step > 0) stopSequence(e.lead_id, 'its email was cancelled');
  res.json({ ok: true });
});

outreachAdminRouter.post('/emails/cancel-all', (req, res) => {
  const status = req.body?.status === 'queued' ? 'queued' : 'draft';
  const leads = db.prepare('SELECT DISTINCT lead_id FROM outreach_emails WHERE status = ? AND step > 0').all(status).map(r => r.lead_id);
  for (const id of leads) stopSequence(id, 'its email was cancelled');
  db.prepare("UPDATE outreach_emails SET status = 'cancelled', error = 'Cancelled by you' WHERE status = ?").run(status);
  res.json({ ok: true, leads: leads.length });
});

/** retry a failed email */
outreachAdminRouter.post('/emails/:id/retry', (req, res) => {
  const e = db.prepare('SELECT * FROM outreach_emails WHERE id = ?').get(Number(req.params.id));
  if (!e || e.status !== 'failed') return res.status(400).json({ error: 'Only a failed email can be tried again.' });
  db.prepare("UPDATE outreach_emails SET status = 'queued', tries = 0, error = '' WHERE id = ?").run(e.id);
  res.json({ ok: true });
});

/* -------------------------------------------------------------------- kit */

outreachAdminRouter.get('/kit', (req, res) => {
  res.json({ kit: getKit(), defaults: defaultKit(), fields: fieldsList(), ai: aiAvailable() });
});

outreachAdminRouter.put('/kit', (req, res) => {
  try { res.json({ kit: saveKit(req.body?.kit || {}) }); }
  catch (err) { res.status(400).json({ error: err.message }); }
});

outreachAdminRouter.post('/kit/reset', (req, res) => res.json({ kit: resetKit() }));

const fieldsList = () => FIELDS.map(([key, about]) => ({ key, about }));

/** an email of the kit as one business would get it (the kit being edited, unsaved) */
outreachAdminRouter.post('/preview', (req, res) => {
  const kit = req.body?.kit ? { ...getKit(), ...req.body.kit } : getKit();
  const step = Math.max(1, Math.min(kit.sequence.length, Number(req.body?.step) || 1));
  const lead = req.body?.leadId ? getLead(req.body.leadId) : null;
  /* a made-up business of the chosen trade */
  const SAMPLE = {
    'cold-storage': 'Northside Cold Storage', 'food-processing': 'Garden State Meats', logistics: 'Hudson Freight Lines',
    construction: 'Keystone Builders', 'road-utilities': 'Metro Line Utilities', 'oil-gas': 'Ridgeline Energy Services',
    'ports-airports': 'Harbor Ground Services', 'snow-landscaping': 'Clearway Snow & Landscape', agriculture: 'Maple Hill Dairy',
  };
  const ind = req.body?.industry || 'cold-storage';
  const sample = lead || {
    id: 0, company: SAMPLE[ind] || 'Summit Field Services', contact: 'Alex Rivera', industry: ind,
    city: 'Newark', state: 'NJ', crew_size: 35,
  };
  const f = fieldsFor(sample, { kit });
  const t = kit.sequence[step - 1];
  const subject = t.subject?.trim() ? fill(t.subject, f) : `Re: ${fill(kit.sequence[0].subject, f)}`;
  const body = fill(t.body, f);
  /* the designed email too, its pictures from the site the admin is open on */
  const base = /^https?:\/\/[a-z0-9.:-]+$/i.test(String(req.body?.base || '')) ? req.body.base : shopSite();
  const ctx = { lead: sample, s: settings(), kit, subject, headline: fill(kit.sequence[0].subject, f), industry: industryOf(kit, sample.industry), base };
  if (req.body?.all) {
    return res.json({ subject, business: sample.company, designs: DESIGNS.map(d => ({ ...d, html: renderDesign(d.key, body, ctx), body, footer: footer(sample) })) });
  }
  const design = req.body?.design ?? t.design ?? 'plain';
  res.json({ subject, body, footer: footer(sample), business: sample.company, design, html: renderDesign(design, body, ctx) });
});

/* the designs and the ready-made emails (kit.js TEMPLATES) */
outreachAdminRouter.get('/library', (req, res) => res.json({ designs: DESIGNS, templates: TEMPLATES }));

/* --------------------------------------------------------------- settings */

const settingsOut = () => ({ ...publicSettings(mailboxFigures), cap: capToday(), ai: aiAvailable() });

outreachAdminRouter.get('/settings', (req, res) => res.json(settingsOut()));

outreachAdminRouter.put('/settings', (req, res) => {
  try { saveSettings(req.body || {}); res.json(settingsOut()); }
  catch (err) { res.status(400).json({ error: err.message }); }
});

/** connects a mailbox: its password is checked with Hostinger before it is saved */
outreachAdminRouter.post('/mailboxes', async (req, res) => {
  const address = String(req.body?.address || '').trim().toLowerCase();
  const pass = String(req.body?.pass || '');
  if (!EMAIL.test(address)) return res.status(400).json({ error: 'Type the whole email address, e.g. sales@tecbro.co.' });
  try {
    if (pass) await verifyMailbox(address, pass);
    saveMailbox(address, { pass, ...(req.body?.outreach !== undefined ? { outreach: req.body.outreach } : {}) });
    res.json(settingsOut());
  } catch (err) { res.status(400).json({ error: err.message }); }
});

/** { outreach } ticks or unticks it; { disconnect } forgets its password; { remove } takes it off the list */
outreachAdminRouter.put('/mailboxes/:address', (req, res) => {
  try {
    const { outreach, disconnect, remove } = req.body || {};
    saveMailbox(req.params.address, { outreach, disconnect, remove });
    res.json(settingsOut());
  } catch (err) { res.status(400).json({ error: err.message }); }
});

outreachAdminRouter.post('/settings/test', async (req, res) => {
  try { await sendTest(String(req.body?.from || ''), String(req.body?.to || '').trim()); res.json({ ok: true }); }
  catch (err) { res.status(400).json({ error: `Sending failed: ${err.response || err.message}` }); }
});

outreachAdminRouter.post('/settings/inbox', async (req, res) => {
  try {
    const r = await checkInbox();
    if (r.skipped) return res.status(400).json({ error: r.skipped });
    res.json(r);
  } catch (err) {
    res.status(400).json({ error: `Reading the inbox failed: ${err.responseText || err.message}` });
  }
});

/* ------------------------------------------------------------------ inbox */

const inboxError = (res, err) => res.status(err.status || 400).json({ error: err.status ? err.message : `Reading the mailbox failed: ${err.responseText || err.message}` });

outreachAdminRouter.get('/inbox', async (req, res) => {
  try { res.json(await listMessages(req.query)); } catch (err) { inboxError(res, err); }
});
outreachAdminRouter.get('/inbox/unread', async (req, res) => {
  try { res.json(await unreadCounts()); } catch (err) { inboxError(res, err); }
});
outreachAdminRouter.get('/inbox/message', async (req, res) => {
  try { const m = await readMessage(req.query); res.json({ ...m, signature: signatureFor(m.mailbox) }); } catch (err) { inboxError(res, err); }
});
outreachAdminRouter.post('/inbox/unread', async (req, res) => {
  try { await markUnread(req.body || {}); res.json({ ok: true }); } catch (err) { inboxError(res, err); }
});
outreachAdminRouter.get('/inbox/file', async (req, res) => {
  try { await sendAttachment(req.query, res); }
  catch (err) { if (!res.headersSent) inboxError(res, err); else res.end(); }
});

/* ------------------------------------------------------------------- mail
   Admin › Mail: each mailbox with what it is for, and a plain new email to
   anyone from any of them -- no business needed. sales@ writes as the person
   (Outreach › Settings › Your name); the others as "Tecbro". */
const PURPOSE = {
  sales: ['Sales', 'Emails to businesses: outreach, quotes, bulk orders.'],
  info: ['General', 'Questions from anyone: the address on the website.'],
  support: ['Customer help', 'Problems with an order, sizes, returns.'],
  orders: ['Orders', 'Order confirmations, shipping and delivery emails go out from here.'],
};
const local = a => String(a).split('@')[0].toLowerCase();
const nameFor = address => (local(address) === 'sales' ? undefined : 'Tecbro');
function signatureFor(address, s = settings()) {
  if (local(address) === 'sales') return signature(s);
  return ['The Tecbro team', s.sender.phone, 'tecbro.co'].filter(Boolean).join('\n');
}

outreachAdminRouter.get('/mail/boxes', (req, res) => {
  const s = settings();
  res.json({
    boxes: connected(s).map(m => {
      const [label, about] = PURPOSE[local(m.address)] || [m.address, ''];
      return { address: m.address, label, about, signature: signatureFor(m.address, s) };
    }),
  });
});

/** a new email, from one of the shop's mailboxes to any address */
outreachAdminRouter.post('/mail/send', async (req, res) => {
  const { from, to, subject, body } = req.body || {};
  try {
    if (settings().mailboxes.some(x => x.address === String(to || '').trim().toLowerCase())) {
      return res.status(400).json({ error: 'That is one of your own mailboxes.' });
    }
    await sendNow({ from, to, subject, text: body, fromName: nameFor(from) });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.response || err.responseText || err.message });
  }
});

/** answers an email in the Inbox: from the mailbox it came to, threaded, with it quoted under */
outreachAdminRouter.post('/inbox/reply', async (req, res) => {
  const { box, folder = 'inbox', uid } = req.body || {};
  const body = String(req.body?.body || '').trim();
  if (!body) return res.status(400).json({ error: 'Write the reply first.' });
  try {
    const msg = await readMessage({ box, folder, uid });
    const to = msg.replyTo.address || msg.from.address;
    if (settings().mailboxes.some(x => x.address === to)) return res.status(400).json({ error: 'That email came from one of your own mailboxes.' });
    const who = msg.from.name ? `${msg.from.name} <${msg.from.address}>` : msg.from.address;
    await sendNow({
      from: msg.mailbox, to, subject: `Re: ${msg.subject.replace(/^(re:\s*)+/i, '')}`.slice(0, 200),
      text: body + quote(msg.text, msg.date, who),
      inReplyTo: msg.messageId || undefined, references: msg.references, fromName: nameFor(msg.mailbox),
    });
    await markAnswered({ box, folder, uid });
    res.json({ ok: true });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.status ? err.message : `Sending failed: ${err.response || err.responseText || err.message}` });
  }
});

/* ------------------------------------------------------ public: unsubscribe */

export const outreachPublicRouter = Router();

const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${title} · Tecbro</title>
<style>body{margin:0;font:16px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f5f7;color:#1d2125}
main{max-width:460px;margin:12vh auto;padding:32px 28px;background:#fff;border-radius:12px;box-shadow:0 2px 14px rgba(0,0,0,.07)}
h1{font-size:22px;margin:0 0 10px}p{margin:0 0 16px;color:#4b5563}button{font:inherit;font-weight:600;padding:12px 20px;border:0;border-radius:8px;background:#1d2125;color:#fff;cursor:pointer}
a{color:inherit}</style></head><body><main>${body}</main></body></html>`;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* The link shows a button rather than unsubscribing on sight: mail filters
   open every link in an email to check it, and would unsubscribe everyone.
   A mail app's own "Unsubscribe" (List-Unsubscribe-Post) posts straight here. */
outreachPublicRouter.get('/outreach/unsubscribe/:token', (req, res) => {
  const lead = leadForToken(req.params.token);
  res.set('Cache-Control', 'no-store');
  if (!lead) return res.status(404).send(page('Link not recognised', '<h1>This link is not recognised</h1><p>To stop our emails, reply to one with the word "stop" and we will take you off the list.</p>'));
  if (lead.status === 'unsubscribed') return res.send(page('Unsubscribed', '<h1>You are unsubscribed</h1><p>You will not get any more emails from us.</p>'));
  res.send(page('Unsubscribe', `<h1>Stop emails from Tecbro?</h1>
<p>We will not email ${esc(lead.email || 'this address')} again.</p>
<form method="post"><button type="submit">Unsubscribe</button></form>`));
});

outreachPublicRouter.post('/outreach/unsubscribe/:token', (req, res) => {
  const lead = leadForToken(req.params.token);
  res.set('Cache-Control', 'no-store');
  if (!lead) return res.status(404).send(page('Link not recognised', '<h1>This link is not recognised</h1><p>Reply "stop" to any of our emails and we will take you off the list.</p>'));
  if (lead.status !== 'unsubscribed') {
    addEvent(lead.id, 'unsubscribe', 'Unsubscribed with the link in an email');
    setStatus(lead.id, 'unsubscribed', 'used the unsubscribe link');
  }
  res.send(page('Unsubscribed', '<h1>You are unsubscribed</h1><p>You will not get any more emails from us. Sorry for the bother.</p>'));
});
