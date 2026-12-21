/**
 * Outreach: sending the emails and reading the replies, through the shop's
 * own mailboxes (Hostinger's, or any other with SMTP and IMAP).
 *
 * Several mailboxes can be connected (sales@, info@ ...); those ticked
 * "Sends outreach" take turns sending. A business stays with the mailbox
 * that sent its first email, so its follow-ups are in the same thread and its
 * reply comes back to the same inbox. Each mailbox has its own daily limit.
 *
 * Sending, every 30 seconds while it is switched on:
 *   - only on the chosen days and hours (New York time), when businesses read email;
 *   - at most each mailbox's limit for the day, which starts low and grows each
 *     day (a new mailbox sending hundreds at once is what spammers do, and gets blocked);
 *   - one email at a time, a couple of minutes apart, at slightly random gaps;
 *   - follow-ups first, so a sequence keeps its days; a copy of each email is
 *     put in the mailbox's Sent folder.
 *
 * Reading, every 5 minutes, every connected mailbox: new mail is matched to
 * the businesses -- by the thread it answers, or the address it came from. A
 * reply stops that business's emails and marks it Replied; "stop"
 * unsubscribes it; an out-of-office is noted and changes nothing; a bounce
 * marks the address bad. Nothing in the mailboxes is changed or deleted.
 */
import nodemailer from 'nodemailer';
import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import { ImapFlow } from 'imapflow';
import { randomBytes } from 'node:crypto';
import { promises as dns } from 'node:dns';
import { db } from '../db.js';
import {
  settings, saveMailboxState, senders, connected, mailboxFor, getKit, getLead, fieldsFor, fill, footer,
  unsubscribeUrl, addEvent, setStatus, stopSequence, suppressed, now, nyDay, EMAIL, industryOf, shopSite,
} from './store.js';
import { renderDesign, DESIGNS } from './designs.js';

const TICK = 30e3;
const INBOX_EVERY = 5 * 60e3;
const MAX_TRIES = 5;

let lastError = '';
let nextSendAfter = 0;
let busy = false;

/* ---------------------------------------------------------------- limits */

function nyParts(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hourCycle: 'h23',
  }).formatToParts(d).map(x => [x.type, x.value]));
  return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), hour: Number(p.hour) };
}

export function windowOpen(s = settings(), d = new Date()) {
  const { day, hour } = nyParts(d);
  return s.sending.days.includes(day) && hour >= s.sending.startHour && hour < s.sending.endHour;
}

/** one mailbox's limit today: grows by stepPerDay each day since it first sent, up to maxPerDay */
export function capFor(m, s = settings()) {
  const g = s.sending;
  if (!m.firstSendDay) return Math.min(g.startPerDay, g.maxPerDay);
  const days = Math.max(0, Math.round((Date.parse(nyDay()) - Date.parse(m.firstSendDay)) / 864e5));
  return Math.min(g.maxPerDay, g.startPerDay + g.stepPerDay * days);
}

/** today's limit over every sending mailbox */
export const capToday = (s = settings()) => senders(s).reduce((a, m) => a + capFor(m, s), 0);

/** emails sent today (New York day), from one mailbox or from all */
export function sentToday(address) {
  const rows = db.prepare(`SELECT sent_at FROM outreach_emails WHERE status = 'sent' AND sent_at >= ?${address ? ' AND mailbox = ?' : ''}`)
    .all(new Date(Date.now() - 36 * 3600e3).toISOString(), ...(address ? [address] : []));
  const today = nyDay();
  return rows.filter(r => nyDay(new Date(r.sent_at)) === today).length;
}

/** per mailbox, for the Settings page */
export const mailboxFigures = (m, s) => ({ sentToday: sentToday(m.address), capToday: m.pass && m.outreach ? capFor(m, s) : 0 });

export function sendingState() {
  const s = settings();
  const q = db.prepare("SELECT status, COUNT(*) n FROM outreach_emails WHERE status IN ('draft', 'queued') GROUP BY status").all();
  const count = Object.fromEntries(q.map(r => [r.status, r.n]));
  const boxes = connected(s);
  const inboxError = boxes.map(m => m.inbox?.error && `${m.address}: ${m.inbox.error}`).filter(Boolean).join('; ');
  const checked = boxes.map(m => m.inbox?.checkedAt).filter(Boolean).sort().at(-1);
  return {
    ready: senders(s).length > 0, senders: senders(s).map(m => m.address), on: s.sending.on, windowOpen: windowOpen(s),
    cap: capToday(s), sentToday: sentToday(), maxPerDay: s.sending.maxPerDay,
    drafts: count.draft || 0, queued: count.queued || 0,
    nextSendAt: nextSendAfter > Date.now() ? new Date(nextSendAfter).toISOString() : null,
    lastError: lastError || boxes.map(m => m.error).filter(Boolean)[0] || '',
    inbox: { checkedAt: checked || null, error: inboxError },
  };
}

/* ---------------------------------------------------------------- sending */

export const transportFor = (s, m) => nodemailer.createTransport({
  host: s.servers.smtpHost, port: s.servers.smtpPort, secure: s.servers.smtpPort === 465,
  auth: { user: m.address, pass: m.pass },
  connectionTimeout: 20000, greetingTimeout: 15000, socketTimeout: 45000,
});

export const domainOf = addr => String(addr).split('@')[1] || 'tecbro.co';
const fromOf = (s, m) => ({ name: s.sender.name ? `${s.sender.name} at Tecbro` : 'Tecbro', address: m.address });

/** the whole message as bytes, so the same thing is sent and filed in Sent */
export async function compose({ s, m, to, subject, text, html, messageId, inReplyTo, references, unsubscribe, fromName }) {
  const mail = new MailComposer({
    from: fromName ? { name: fromName, address: m.address } : fromOf(s, m), to, subject, text, messageId, date: new Date(),
    ...(html ? { html } : {}),
    inReplyTo: inReplyTo || undefined, references: references?.length ? references : undefined,
    headers: unsubscribe ? {
      'List-Unsubscribe': `<${unsubscribe}>, <mailto:${m.address}?subject=unsubscribe>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    } : {},
    textEncoding: 'quoted-printable',
  });
  return new Promise((ok, fail) => mail.compile().build((err, raw) => (err ? fail(err) : ok(raw))));
}

export function imapFor(s, m) {
  return new ImapFlow({
    host: s.servers.imapHost, port: s.servers.imapPort, secure: s.servers.imapPort === 993,
    auth: { user: m.address, pass: m.pass }, logger: false,
    connectionTimeout: 20000, greetingTimeout: 15000, socketTimeout: 60000,
  });
}

/** a copy in the mailbox's Sent folder, so the conversation reads whole in webmail; best effort */
export async function fileInSent(s, m, raw) {
  const client = imapFor(s, m);
  client.on('error', () => {});
  try {
    await client.connect();
    const boxes = await client.list();
    const sent = boxes.find(b => b.specialUse === '\\Sent') || boxes.find(b => /^(inbox[./])?sent( items| messages)?$/i.test(b.path));
    if (sent) await client.append(sent.path, raw, ['\\Seen']);
  } catch (err) {
    console.warn(`outreach: could not file a copy in ${m.address}'s Sent:`, err.message);
  } finally {
    await client.logout().catch(() => {});
  }
}

/**
 * Checks a mailbox's address and password by logging in to send (nothing is
 * sent) and to read. Throws with the server's answer when either fails.
 */
export async function verifyMailbox(address, pass) {
  const s = settings();
  const m = { address, pass };
  try { await transportFor(s, m).verify(); }
  catch (err) { throw new Error(err.responseCode === 535 || err.code === 'EAUTH' ? 'Hostinger refused the password for this mailbox. Check it, or reset it in Hostinger.' : `Could not reach the mail server: ${err.message}`); }
  const client = imapFor(s, m);
  client.on('error', () => {});
  try { await client.connect(); }
  catch (err) { throw new Error(`The password works for sending, but reading the inbox failed: ${err.responseText || err.message}`); }
  finally { await client.logout().catch(() => {}); }
}

/** the earlier emails of this business's sequence: the thread a follow-up belongs to */
function thread(leadId) {
  return db.prepare("SELECT message_id, subject FROM outreach_emails WHERE lead_id = ? AND status = 'sent' AND message_id != '' ORDER BY sent_at")
    .all(leadId);
}

/** why an email may not go to this business now, or '' */
function blockedFor(email, lead) {
  if (!lead) return 'the business was deleted';
  if (!lead.email || !EMAIL.test(lead.email)) return 'the business has no valid email address';
  if (suppressed(lead.email)) return 'this address unsubscribed or bounced before';
  if (lead.mail_ok === 'none') return "the address's domain cannot receive email";
  if (['unsubscribed', 'bounced'].includes(lead.status)) return `the business is marked ${lead.status}`;
  if (email.step > 0 && !['new', 'contacted'].includes(lead.status)) return `the business is marked ${lead.status}`;
  return '';
}

/**
 * The mailbox an email goes from: the business's own (so the thread stays in
 * one inbox) while it is connected, else the sending mailbox with the most
 * room left today. null when the right one has used its day.
 */
function mailboxForEmail(lead, s) {
  const own = lead.mailbox ? mailboxFor(lead.mailbox, s) : null;
  if (own?.pass) return sentToday(own.address) < capFor(own, s) ? own : null;
  const free = senders(s).map(m => ({ m, room: capFor(m, s) - sentToday(m.address) })).filter(x => x.room > 0);
  free.sort((a, b) => b.room - a.room);
  return free[0]?.m || null;
}

/**
 * Sends one email row from mailbox `m`. Throws for a failure worth retrying;
 * a permanent problem with the address marks the business bounced instead.
 */
async function deliver(email, lead, m, s) {
  const earlier = email.step > 1 ? thread(lead.id) : [];
  const messageId = `<tb-${email.id}-${randomBytes(6).toString('hex')}@${domainOf(m.address)}>`;
  /* the design chosen for this email of the sequence (Sales kit); plain: none */
  const kitNow = getKit();
  const html = email.step > 0 ? renderDesign(kitNow.sequence[email.step - 1]?.design, email.body, {
    lead, s, kit: kitNow, subject: email.subject, headline: String(email.subject || '').replace(/^re:\s*/i, ''),
    industry: industryOf(kitNow, lead.industry), base: shopSite(),
  }) : null;
  const raw = await compose({
    s, m, to: { name: lead.contact || lead.company, address: lead.email }, subject: email.subject,
    text: `${email.body}\n\n${footer(lead, s)}`, html, messageId,
    inReplyTo: earlier.at(-1)?.message_id, references: earlier.map(e => e.message_id),
    unsubscribe: unsubscribeUrl(lead.id),
  });
  try {
    await transportFor(s, m).sendMail({ envelope: { from: m.address, to: [lead.email] }, raw });
  } catch (err) {
    const code = err.responseCode || 0;
    // the server refused this address for good: a bad address, not a bad day
    if (code >= 550 && code < 560 && /RCPT/i.test(err.command || '')) {
      db.prepare("UPDATE outreach_emails SET status = 'failed', error = ?, tries = tries + 1, mailbox = ? WHERE id = ?").run(`Refused: ${err.response || err.message}`, m.address, email.id);
      setStatus(lead.id, 'bounced', 'the mail server refused the address');
      return { bounced: true };
    }
    throw err;
  }
  const at = now();
  db.prepare("UPDATE outreach_emails SET status = 'sent', sent_at = ?, message_id = ?, error = '', mailbox = ? WHERE id = ?").run(at, messageId, m.address, email.id);
  addEvent(lead.id, 'sent', `${email.step > 0 ? `Email ${email.step}` : 'Email'} sent from ${m.address}: ${email.subject}`, email.body);

  // where the business stands now
  const kit = getKit();
  const sets = { last_contact_at: at, updated_at: at, mailbox: m.address };
  if (lead.status === 'new') sets.status = 'contacted';
  if (email.step > 0) {
    sets.step = Math.max(lead.step, email.step);
    const next = kit.sequence[email.step];
    if (lead.in_sequence && next) sets.next_at = new Date(Date.now() + next.delayDays * 864e5).toISOString();
    else if (lead.in_sequence) { sets.in_sequence = 0; sets.next_at = null; addEvent(lead.id, 'status', 'Sequence finished with no reply'); }
  }
  const keys = Object.keys(sets);
  db.prepare(`UPDATE outreach_leads SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map(k => sets[k]), lead.id);
  if (sets.status) addEvent(lead.id, 'status', 'Status: Contacted');
  if (!m.firstSendDay) saveMailboxState(m.address, { firstSendDay: nyDay() });
  fileInSent(s, m, raw);   // not awaited: the next email does not wait on it
  return { sent: true };
}

/** follow-ups that have come due become emails: queued, or drafts to approve */
export function makeFollowups(s = settings()) {
  const kit = getKit();
  const due = db.prepare(`SELECT l.* FROM outreach_leads l WHERE l.in_sequence = 1 AND l.next_at IS NOT NULL AND l.next_at <= ?
      AND l.status IN ('new', 'contacted')
      AND NOT EXISTS (SELECT 1 FROM outreach_emails e WHERE e.lead_id = l.id AND e.status IN ('draft', 'queued'))
      LIMIT 200`).all(now());
  for (const lead of due) {
    const step = lead.step + 1;
    const t = kit.sequence[step - 1];
    if (!t) {
      db.prepare('UPDATE outreach_leads SET in_sequence = 0, next_at = NULL WHERE id = ?').run(lead.id);
      continue;
    }
    const f = fieldsFor(lead, { kit, s });
    const first = thread(lead.id)[0];
    const subject = t.subject.trim() ? fill(t.subject, f) : `Re: ${String(first?.subject || fill(kit.sequence[0].subject, f)).replace(/^(re:\s*)+/i, '')}`;
    db.prepare(`INSERT INTO outreach_emails (lead_id, step, subject, body, status, approved_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(lead.id, step, subject, fill(t.body, f), s.sending.autoFollowups ? 'queued' : 'draft', s.sending.autoFollowups ? now() : null);
    db.prepare('UPDATE outreach_leads SET next_at = NULL WHERE id = ?').run(lead.id);
  }
  return due.length;
}

async function sendNext() {
  const s = settings();
  if (!s.sending.on || !senders(s).length || !windowOpen(s)) return;
  if (Date.now() < nextSendAfter) return;
  // the first waiting email whose mailbox still has room today
  const queue = db.prepare(`SELECT * FROM outreach_emails WHERE status = 'queued' AND ai != 'pending'
                            ORDER BY CASE WHEN step > 1 THEN 0 ELSE 1 END, COALESCE(approved_at, created_at), id LIMIT 300`).all();
  for (const email of queue) {
    const lead = getLead(email.lead_id);
    const why = blockedFor(email, lead);
    if (why) {
      db.prepare("UPDATE outreach_emails SET status = 'cancelled', error = ? WHERE id = ?").run(`Not sent: ${why}`, email.id);
      if (lead) { addEvent(lead.id, 'status', `Email not sent: ${why}`); stopSequence(lead.id, why); }
      continue;
    }
    const m = mailboxForEmail(lead, s);
    if (!m) continue;   // its mailbox has used today's limit: it waits for tomorrow
    try {
      await deliver(email, lead, m, s);
      lastError = '';
    } catch (err) {
      const tries = email.tries + 1;
      const msg = String(err.response || err.message).slice(0, 300);
      db.prepare('UPDATE outreach_emails SET tries = ?, error = ?, status = ? WHERE id = ?')
        .run(tries, msg, tries >= MAX_TRIES ? 'failed' : 'queued', email.id);
      lastError = `${m.address}: ${msg}`;
      // a wrong password will not come right by itself: that mailbox stops sending, and the admin says so
      if (err.responseCode === 535 || err.code === 'EAUTH') {
        saveMailboxState(m.address, { outreach: false, error: `Stopped sending: Hostinger refused the password (${msg}). Connect it again in Settings.` });
      }
      nextSendAfter = Date.now() + 10 * 60e3;
      return;
    }
    nextSendAfter = Date.now() + s.sending.gapSeconds * 1000 * (1 + Math.random() * 0.5);
    return;
  }
}

export async function sendTest(address, to) {
  const s = settings();
  const m = mailboxFor(address, s);
  if (!m?.pass) throw new Error('Connect this mailbox first.');
  if (!EMAIL.test(String(to || ''))) throw new Error('Enter the address to send the test to.');
  const raw = await compose({
    s, m, to, subject: 'Tecbro outreach: test email',
    text: `This is a test from Admin › Outreach. If it arrived, sending from ${m.address} works.`,
    messageId: `<tb-test-${randomBytes(6).toString('hex')}@${domainOf(m.address)}>`,
  });
  await transportFor(s, m).sendMail({ envelope: { from: m.address, to: [to] }, raw });
  return { ok: true };
}

/**
 * An email written by hand -- a reply from the Inbox, or from a business's
 * page -- sent now (not in the outreach queue: it is a conversation, not a
 * pitch) from mailbox `from`, with a copy filed in its Sent folder. When it
 * goes to a business on the list it joins that business's history, so the
 * answer to it is matched to the business. A business that has never replied
 * gets the unsubscribe footer, as every pitch does.
 */
export async function sendNow({ from, to, subject, text, html, design = '', inReplyTo, references = [], leadId, pitch = false, fromName }) {
  const s = settings();
  const m = mailboxFor(from, s);
  if (!m?.pass) throw new Error(`${from || 'That mailbox'} is not connected: connect it in Outreach › Settings.`);
  to = String(to || '').trim().toLowerCase();
  if (!EMAIL.test(to)) throw new Error('That email address does not look right.');
  subject = String(subject || '').trim().slice(0, 200);
  text = String(text || '').replace(/\r/g, '').trim().slice(0, 20000);
  if (!subject) throw new Error('Write a subject.');
  if (!text) throw new Error('Write the message first.');
  const lead = leadId ? getLead(leadId) : db.prepare('SELECT * FROM outreach_leads WHERE email = ?').get(to);
  const cold = !!(lead && pitch && !lead.replied_at);
  const messageId = `<tb-m${randomBytes(8).toString('hex')}@${domainOf(m.address)}>`;
  const refs = [...new Set([...(references || []), inReplyTo].filter(Boolean))].slice(-20);
  const raw = await compose({
    s, m, to: lead ? { name: lead.contact || lead.company, address: to } : to, subject,
    text: cold ? `${text}\n\n${footer(lead, s)}` : text, ...(html ? { html } : {}), messageId,
    inReplyTo, references: refs, unsubscribe: cold ? unsubscribeUrl(lead.id) : undefined, fromName,
  });
  await transportFor(s, m).sendMail({ envelope: { from: m.address, to: [to] }, raw });
  fileInSent(s, m, raw);   // best effort, not awaited
  if (lead) {
    const at = now();
    const shown = html ? design : '';
    db.prepare(`INSERT INTO outreach_emails (lead_id, step, subject, body, status, approved_at, sent_at, message_id, mailbox, design)
                VALUES (?, 0, ?, ?, 'sent', ?, ?, ?, ?, ?)`).run(lead.id, subject, text, at, at, messageId, m.address, shown);
    addEvent(lead.id, 'sent', `Email sent from ${m.address}: ${subject}${shown ? ` (${DESIGNS.find(d => d.key === shown)?.label || shown} design)` : ''}`, text);
    db.prepare(`UPDATE outreach_leads SET last_contact_at = ?, updated_at = ?, mailbox = CASE WHEN mailbox = '' THEN ? ELSE mailbox END WHERE id = ?`)
      .run(at, at, m.address, lead.id);
    if (lead.status === 'new') setStatus(lead.id, 'contacted', 'emailed by you');
  }
  return { messageId, leadId: lead?.id || null };
}

/* ---------------------------------------------------------------- reading */

const ADDR = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const BOUNCE_FROM = /mailer-daemon|postmaster|mail delivery/i;
const BOUNCE_SUBJECT = /undeliver|delivery status notification|returned mail|delivery fail|failure notice|address not found|could not be delivered|delivery has failed|non.?delivery/i;
const AUTO_SUBJECT = /out of (the )?office|automatic reply|auto(matic)?[- ]?(reply|response)|autoreply|away from (the )?(office|desk)|on (vacation|holiday|leave)|abwesenheit/i;
const STOP = /^\s*(stop|unsubscribe|remove( me)?|opt[- ]?out|take me off|not interested,? (please )?remove)/i;

/** the new words of a reply, without the quoted email under it */
export function replyText(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const out = [];
  for (const line of lines) {
    if (/^\s*>/.test(line)) break;
    if (/^\s*On .+wrote:\s*$/i.test(line) || /^-{2,}\s*Original Message/i.test(line) || (/^\s*From:\s.+/i.test(line) && out.length)) break;
    if (/^__+\s*$/.test(line)) break;
    out.push(line);
  }
  return out.join('\n').trim();
}

/**
 * One message from an inbox: { from, subject, refs[], auto, failed[], text }.
 * Returns what it was taken for, or null when it is not about a business.
 */
export function handleInbound(m, s = settings()) {
  const own = new Set(s.mailboxes.map(x => x.address));
  const from = String(m.from || '').toLowerCase();
  if (!from || own.has(from)) return null;
  const refs = (m.refs || []).filter(Boolean);
  const byRef = refs.length
    ? db.prepare(`SELECT lead_id FROM outreach_emails WHERE message_id IN (${refs.map(() => '?').join(',')}) LIMIT 1`).get(...refs)
    : null;

  if (BOUNCE_FROM.test(from) || BOUNCE_SUBJECT.test(m.subject || '')) {
    let lead = byRef ? getLead(byRef.lead_id) : null;
    if (!lead) {
      const addrs = [...new Set([...(m.failed || []), ...(String(m.text || '').match(ADDR) || [])].map(a => a.toLowerCase()))]
        .filter(a => !own.has(a)).slice(0, 50);
      if (addrs.length) {
        lead = db.prepare(`SELECT l.* FROM outreach_leads l WHERE l.email IN (${addrs.map(() => '?').join(',')})
                           AND EXISTS (SELECT 1 FROM outreach_emails e WHERE e.lead_id = l.id AND e.status = 'sent') LIMIT 1`).get(...addrs);
      }
    }
    if (!lead || lead.status === 'bounced') return lead ? 'bounce' : null;
    addEvent(lead.id, 'bounce', `Email bounced: ${m.subject || 'undelivered'}`, String(m.text || '').slice(0, 3000));
    setStatus(lead.id, 'bounced', 'the email came back undelivered');
    return 'bounce';
  }

  const lead = byRef ? getLead(byRef.lead_id) : db.prepare('SELECT * FROM outreach_leads WHERE email = ?').get(from);
  if (!lead) return null;
  const words = replyText(m.text);
  const to = m.mailbox ? ` to ${m.mailbox}` : '';
  if (m.auto || AUTO_SUBJECT.test(m.subject || '')) {
    addEvent(lead.id, 'autoreply', `Automatic reply: ${m.subject || ''}`, words.slice(0, 2000));
    return 'autoreply';
  }
  if (STOP.test(words) || /^\s*unsubscribe\s*$/i.test(m.subject || '')) {
    addEvent(lead.id, 'unsubscribe', `Asked to stop (${from}${to})`, words.slice(0, 2000));
    setStatus(lead.id, 'unsubscribed', 'replied asking to stop');
    return 'unsubscribe';
  }
  db.prepare('UPDATE outreach_leads SET replied_at = ?, updated_at = ? WHERE id = ?').run(now(), now(), lead.id);
  addEvent(lead.id, 'reply', `Reply from ${from}${to}: ${m.subject || ''}`, words.slice(0, 6000) || String(m.text || '').slice(0, 6000), m.messageId);
  stopSequence(lead.id, 'they replied');
  if (['new', 'contacted'].includes(lead.status)) setStatus(lead.id, 'replied', 'they replied by email');
  return 'reply';
}

const header = (buf, name) => {
  const m = String(buf || '').replace(/\r?\n[ \t]+/g, ' ').match(new RegExp(`^${name}:\\s*(.*)$`, 'im'));
  return m ? m[1].trim() : '';
};
const msgIds = v => String(v || '').match(/<[^<>\s]+>/g) || [];

function textPart(node) {
  if (!node) return null;
  if (node.childNodes?.length) {
    for (const c of node.childNodes) { const p = textPart(c); if (p && p.type === 'text/plain') return p; }
    for (const c of node.childNodes) { const p = textPart(c); if (p) return p; }
    return null;
  }
  if (node.type === 'text/plain' || node.type === 'text/html' || node.type === 'message/delivery-status') return { type: node.type, part: node.part || '1' };
  return null;
}

async function readPart(client, uid, part) {
  const { content } = await client.download(String(uid), part.part, { uid: true, maxBytes: 64 * 1024 });
  let s = '';
  for await (const chunk of content) { s += chunk.toString('utf8'); if (s.length > 64 * 1024) break; }
  if (part.type === 'text/html') s = s.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, '').replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  return s;
}

/** reads new mail in one mailbox's inbox */
async function checkOneInbox(s, m, found) {
  const client = imapFor(s, m);
  client.on('error', () => {});
  let checked = 0;
  const state = { ...(m.inbox || {}) };
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
      const validity = String(client.mailbox.uidValidity);
      let uids;
      if (state.uidValidity === validity && state.lastUid) {
        uids = await client.search({ uid: `${state.lastUid + 1}:*` }, { uid: true });
        uids = (uids || []).filter(u => u > state.lastUid);
      } else {
        // first look at this mailbox: the last 3 days
        uids = await client.search({ since: new Date(Date.now() - 3 * 864e5) }, { uid: true }) || [];
      }
      let maxUid = state.uidValidity === validity ? state.lastUid || 0 : 0;
      const known = new Set(db.prepare("SELECT email FROM outreach_leads WHERE email != ''").all().map(r => r.email.toLowerCase()));
      for (const uid of uids.slice(0, 500)) {
        const msg = await client.fetchOne(String(uid), {
          uid: true, envelope: true, bodyStructure: true,
          headers: ['references', 'in-reply-to', 'auto-submitted', 'x-autoreply', 'x-autorespond', 'precedence', 'x-failed-recipients'],
        }, { uid: true });
        maxUid = Math.max(maxUid, uid);
        if (!msg) continue;
        checked++;
        const from = msg.envelope?.from?.[0]?.address || '';
        const subject = msg.envelope?.subject || '';
        const refs = [...msgIds(msg.envelope?.inReplyTo), ...msgIds(header(msg.headers, 'references'))];
        const ours = refs.some(r => r.startsWith('<tb-'));
        const bounceLike = BOUNCE_FROM.test(from) || BOUNCE_SUBJECT.test(subject);
        if (!ours && !bounceLike && !known.has(from.toLowerCase())) continue;   // not about a business: not even opened
        const part = textPart(msg.bodyStructure);
        const text = part ? await readPart(client, uid, part).catch(() => '') : '';
        const autoHdr = header(msg.headers, 'auto-submitted');
        const r = handleInbound({
          from, subject, refs, text, mailbox: m.address, messageId: msg.envelope?.messageId || '',
          auto: (autoHdr && !/^no$/i.test(autoHdr)) || !!header(msg.headers, 'x-autoreply') || !!header(msg.headers, 'x-autorespond')
            || /auto_reply/i.test(header(msg.headers, 'precedence')),
          failed: header(msg.headers, 'x-failed-recipients').split(/[,\s]+/).filter(Boolean),
        }, s);
        if (r) found[r] = (found[r] || 0) + 1;
      }
      Object.assign(state, { uidValidity: validity, lastUid: maxUid });
    } finally {
      lock.release();
    }
    Object.assign(state, { checkedAt: now(), error: '' });
  } catch (err) {
    state.error = String(err.responseText || err.message).slice(0, 300);
    state.errorAt = now();
  } finally {
    saveMailboxState(m.address, { inbox: state });
    await client.logout().catch(() => {});
  }
  return { checked, error: state.error };
}

let inboxRunning = false;

/** reads new mail in every connected mailbox; { checked, found: {reply: n, ...}, errors[] } */
export async function checkInbox() {
  const s = settings();
  const boxes = connected(s);
  if (!boxes.length) return { skipped: 'No mailbox is connected.' };
  if (inboxRunning) return { skipped: 'Already checking.' };
  inboxRunning = true;
  const found = {};
  let checked = 0;
  const errors = [];
  try {
    for (const m of boxes) {
      const r = await checkOneInbox(s, m, found);
      checked += r.checked;
      if (r.error) errors.push(`${m.address}: ${r.error}`);
    }
  } finally {
    inboxRunning = false;
  }
  return { checked, found, errors };
}

/* ------------------------------------------------------ address checking */

/** does each address's domain accept email at all? (a domain with no mail server bounces every time) */
export async function checkDomains(limit = 40) {
  const rows = db.prepare("SELECT id, email FROM outreach_leads WHERE email != '' AND mail_ok = '' LIMIT ?").all(limit);
  const byDomain = new Map();
  for (const r of rows) {
    const d = r.email.split('@')[1];
    if (!byDomain.has(d)) {
      let ok = 'ok';
      try { const mx = await dns.resolveMx(d); if (!mx.length) ok = 'none'; }
      catch (err) {
        if (['ENOTFOUND', 'ENODATA', 'NXDOMAIN'].includes(err.code)) {
          // no MX: a domain may still take mail on its own address
          try { await dns.resolve4(d); ok = err.code === 'ENOTFOUND' ? 'none' : 'ok'; } catch { ok = 'none'; }
        } else ok = '';   // the lookup itself failed (no network): try again later
      }
      byDomain.set(d, ok);
    }
    const ok = byDomain.get(d);
    if (ok) db.prepare('UPDATE outreach_leads SET mail_ok = ? WHERE id = ?').run(ok, r.id);
  }
  return rows.length;
}

/* ----------------------------------------------------------------- worker */

let lastInbox = 0;

async function tick() {
  if (busy) return;
  busy = true;
  try {
    const s = settings();
    await checkDomains().catch(() => {});
    // replies are read once anything has been sent, even with sending paused
    const sentAny = s.mailboxes.some(m => m.firstSendDay);
    if (connected(s).length && sentAny && Date.now() - lastInbox > INBOX_EVERY) {
      lastInbox = Date.now();
      await checkInbox().catch(err => console.warn('outreach: inbox check failed:', err.message));
    }
    if (s.sending.on && senders(s).length) {
      // after the inboxes, so a business that has just answered gets no follow-up
      makeFollowups(s);
      await sendNext();
    }
  } catch (err) {
    console.error('outreach worker:', err);
  } finally {
    busy = false;
  }
}

export function startOutreach() {
  if (process.env.OUTREACH_WORKER === 'off') return;
  setTimeout(tick, 15e3);
  setInterval(tick, TICK).unref();
}

/** for tests: one round now */
export const runOnce = tick;
export const _resetPace = () => { nextSendAfter = 0; lastInbox = 0; };
