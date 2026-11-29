/**
 * Outreach: sending the emails and reading the replies, through the shop's
 * own mailbox (Hostinger's, or any other with SMTP and IMAP).
 *
 * Sending, every 30 seconds while it is switched on:
 *   - only on the chosen days and hours (New York time), when businesses read email;
 *   - at most the day's limit, which starts low and grows each day (a new mailbox
 *     sending hundreds at once is what spammers do, and gets blocked);
 *   - one email at a time, a couple of minutes apart, at slightly random gaps;
 *   - follow-ups first, so a sequence keeps its days; they go in the same thread
 *     ("Re: ..."), and a copy of each email is put in the mailbox's Sent folder.
 *
 * Reading, every 5 minutes: new mail in the inbox is matched to the businesses
 * -- by the thread it answers, or the address it came from. A reply stops that
 * business's emails and marks it Replied; "stop" unsubscribes it; an
 * out-of-office is noted and changes nothing; a bounce marks the address bad.
 * Nothing in the mailbox is changed or deleted.
 */
import nodemailer from 'nodemailer';
import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import { ImapFlow } from 'imapflow';
import { randomBytes } from 'node:crypto';
import { promises as dns } from 'node:dns';
import { db } from '../db.js';
import {
  settings, saveState, saveSettings, mailboxReady, getKit, getLead, fieldsFor, fill, footer, unsubscribeUrl,
  addEvent, setStatus, stopSequence, suppressed, now, nyDay, EMAIL,
} from './store.js';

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

/** today's limit: grows by stepPerDay each day since the first email went, up to maxPerDay */
export function capToday(s = settings()) {
  const g = s.sending;
  if (!s.firstSendDay) return Math.min(g.startPerDay, g.maxPerDay);
  const days = Math.max(0, Math.round((Date.parse(nyDay()) - Date.parse(s.firstSendDay)) / 864e5));
  return Math.min(g.maxPerDay, g.startPerDay + g.stepPerDay * days);
}

export function sentToday() {
  // sent_at is UTC; count those whose New York day is today
  const rows = db.prepare("SELECT sent_at FROM outreach_emails WHERE status = 'sent' AND sent_at >= ?")
    .all(new Date(Date.now() - 36 * 3600e3).toISOString());
  const today = nyDay();
  return rows.filter(r => nyDay(new Date(r.sent_at)) === today).length;
}

export function sendingState() {
  const s = settings();
  const q = db.prepare("SELECT status, COUNT(*) n FROM outreach_emails WHERE status IN ('draft', 'queued') GROUP BY status").all();
  const count = Object.fromEntries(q.map(r => [r.status, r.n]));
  return {
    ready: mailboxReady(s), on: s.sending.on, windowOpen: windowOpen(s),
    cap: capToday(s), sentToday: sentToday(), maxPerDay: s.sending.maxPerDay,
    drafts: count.draft || 0, queued: count.queued || 0,
    nextSendAt: nextSendAfter > Date.now() ? new Date(nextSendAfter).toISOString() : null,
    lastError: lastError || s.lastSendError || '',
    inbox: s.inbox || null,
  };
}

/* ---------------------------------------------------------------- sending */

const transportFor = s => nodemailer.createTransport({
  host: s.mailbox.smtpHost, port: s.mailbox.smtpPort, secure: s.mailbox.smtpPort === 465,
  auth: { user: s.mailbox.user, pass: s.mailbox.pass },
  connectionTimeout: 20000, greetingTimeout: 15000, socketTimeout: 45000,
});

const domainOf = addr => String(addr).split('@')[1] || 'tecbro.co';
const fromOf = s => ({ name: s.mailbox.fromName || s.sender.name || 'Tecbro', address: s.mailbox.user });

/** the whole message as bytes, so the same thing is sent and filed in Sent */
async function compose({ s, to, subject, text, messageId, inReplyTo, references, unsubscribe }) {
  const mail = new MailComposer({
    from: fromOf(s), to, subject, text, messageId, date: new Date(),
    inReplyTo: inReplyTo || undefined, references: references?.length ? references : undefined,
    headers: unsubscribe ? {
      'List-Unsubscribe': `<${unsubscribe}>, <mailto:${s.mailbox.user}?subject=unsubscribe>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    } : {},
    textEncoding: 'quoted-printable',
  });
  return new Promise((ok, fail) => mail.compile().build((err, raw) => (err ? fail(err) : ok(raw))));
}

function imapFor(s) {
  return new ImapFlow({
    host: s.mailbox.imapHost, port: s.mailbox.imapPort, secure: s.mailbox.imapPort === 993,
    auth: { user: s.mailbox.user, pass: s.mailbox.pass }, logger: false,
    connectionTimeout: 20000, greetingTimeout: 15000, socketTimeout: 60000,
  });
}

/** a copy in the mailbox's Sent folder, so the conversation reads whole in webmail; best effort */
async function fileInSent(s, raw) {
  if (!s.mailbox.imapHost) return;
  const client = imapFor(s);
  client.on('error', () => {});
  try {
    await client.connect();
    const boxes = await client.list();
    const sent = boxes.find(b => b.specialUse === '\\Sent') || boxes.find(b => /^(inbox[./])?sent( items| messages)?$/i.test(b.path));
    if (sent) await client.append(sent.path, raw, ['\\Seen']);
  } catch (err) {
    console.warn('outreach: could not file a copy in Sent:', err.message);
  } finally {
    await client.logout().catch(() => {});
  }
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
 * Sends one email row. Throws for a failure worth retrying; a permanent
 * problem with the address marks the business bounced instead.
 */
async function deliver(email, s = settings()) {
  const lead = getLead(email.lead_id);
  const why = blockedFor(email, lead);
  if (why) {
    db.prepare("UPDATE outreach_emails SET status = 'cancelled', error = ? WHERE id = ?").run(`Not sent: ${why}`, email.id);
    if (lead) {
      addEvent(lead.id, 'status', `Email not sent: ${why}`);
      stopSequence(lead.id, why);
    }
    return { skipped: why };
  }
  const earlier = email.step > 1 ? thread(lead.id) : [];
  const messageId = `<tb-${email.id}-${randomBytes(6).toString('hex')}@${domainOf(s.mailbox.user)}>`;
  const raw = await compose({
    s, to: { name: lead.contact || lead.company, address: lead.email }, subject: email.subject,
    text: `${email.body}\n\n${footer(lead, s)}`, messageId,
    inReplyTo: earlier.at(-1)?.message_id, references: earlier.map(e => e.message_id),
    unsubscribe: unsubscribeUrl(lead.id),
  });
  try {
    await transportFor(s).sendMail({ envelope: { from: s.mailbox.user, to: [lead.email] }, raw });
  } catch (err) {
    const code = err.responseCode || 0;
    // the server refused this address for good: a bad address, not a bad day
    if (code >= 550 && code < 560 && /RCPT/i.test(err.command || '')) {
      db.prepare("UPDATE outreach_emails SET status = 'failed', error = ?, tries = tries + 1 WHERE id = ?").run(`Refused: ${err.response || err.message}`, email.id);
      setStatus(lead.id, 'bounced', 'the mail server refused the address');
      return { bounced: true };
    }
    throw err;
  }
  const at = now();
  db.prepare("UPDATE outreach_emails SET status = 'sent', sent_at = ?, message_id = ?, error = '' WHERE id = ?").run(at, messageId, email.id);
  addEvent(lead.id, 'sent', email.step > 0 ? `Email ${email.step} sent: ${email.subject}` : `Email sent: ${email.subject}`, email.body);

  // where the business stands now
  const kit = getKit();
  const sets = { last_contact_at: at, updated_at: at };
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
  if (!s.firstSendDay) saveState({ firstSendDay: nyDay() });
  fileInSent(s, raw);   // not awaited: the next email does not wait on it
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
  if (!s.sending.on || !mailboxReady(s) || !windowOpen(s)) return;
  if (Date.now() < nextSendAfter) return;
  if (sentToday() >= capToday(s)) return;
  const email = db.prepare(`SELECT * FROM outreach_emails WHERE status = 'queued' AND ai != 'pending'
                            ORDER BY CASE WHEN step > 1 THEN 0 ELSE 1 END, COALESCE(approved_at, created_at), id LIMIT 1`).get();
  if (!email) return;
  try {
    const r = await deliver(email, s);
    if (r.skipped) return;   // nothing went out: try the next one straight away
    lastError = '';
    if (s.lastSendError) saveState({ lastSendError: '' });
  } catch (err) {
    const tries = email.tries + 1;
    const msg = String(err.response || err.message).slice(0, 300);
    db.prepare('UPDATE outreach_emails SET tries = ?, error = ?, status = ? WHERE id = ?')
      .run(tries, msg, tries >= MAX_TRIES ? 'failed' : 'queued', email.id);
    lastError = msg;
    // a wrong password will not come right by itself: stop, and say so in the admin
    if (err.responseCode === 535 || err.code === 'EAUTH') {
      saveSettings({ sending: { ...s.sending, on: false } });
      saveState({ lastSendError: `Sending was switched off: the mailbox refused the login (${msg}). Check the password in Settings.` });
    }
    nextSendAfter = Date.now() + 10 * 60e3;
    return;
  }
  nextSendAfter = Date.now() + s.sending.gapSeconds * 1000 * (1 + Math.random() * 0.5);
}

/** a one-off email from a business's page; it goes with the next send, inside the limits */
export function queueOneOff(leadId, subject, body) {
  const lead = getLead(leadId);
  if (!lead) return { error: 'No such business' };
  if (!lead.email) return { error: 'This business has no email address.' };
  if (!String(subject).trim() || !String(body).trim()) return { error: 'Write a subject and a message.' };
  const r = db.prepare(`INSERT INTO outreach_emails (lead_id, step, subject, body, status, approved_at) VALUES (?, 0, ?, ?, 'queued', ?)`)
    .run(lead.id, String(subject).slice(0, 200), String(body).slice(0, 10000), now());
  return { id: Number(r.lastInsertRowid) };
}

export async function sendTest(to) {
  const s = settings();
  if (!mailboxReady(s)) throw new Error('Fill in the mailbox address and password first.');
  if (!EMAIL.test(String(to || ''))) throw new Error('Enter the address to send the test to.');
  const raw = await compose({
    s, to, subject: 'Tecbro outreach: test email',
    text: `This is a test from Admin › Outreach. If it arrived, sending works.\n\nSent through ${s.mailbox.smtpHost} as ${s.mailbox.user}.`,
    messageId: `<tb-test-${randomBytes(6).toString('hex')}@${domainOf(s.mailbox.user)}>`,
  });
  await transportFor(s).sendMail({ envelope: { from: s.mailbox.user, to: [to] }, raw });
  return { ok: true };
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
    if (/^\s*On .+wrote:\s*$/i.test(line) || /^-{2,}\s*Original Message/i.test(line) || /^\s*From:\s.+/i.test(line) && out.length) break;
    if (/^__+\s*$/.test(line)) break;
    out.push(line);
  }
  return out.join('\n').trim();
}

/**
 * One message from the inbox: { from, subject, refs[], auto, failed[], text }.
 * Returns what it was taken for, or null when it is not about a business.
 */
export function handleInbound(m, s = settings()) {
  const from = String(m.from || '').toLowerCase();
  if (!from || from === String(s.mailbox.user).toLowerCase()) return null;
  const refs = (m.refs || []).filter(Boolean);
  const byRef = refs.length
    ? db.prepare(`SELECT lead_id FROM outreach_emails WHERE message_id IN (${refs.map(() => '?').join(',')}) LIMIT 1`).get(...refs)
    : null;

  if (BOUNCE_FROM.test(from) || BOUNCE_SUBJECT.test(m.subject || '')) {
    let lead = byRef ? getLead(byRef.lead_id) : null;
    if (!lead) {
      const addrs = [...new Set([...(m.failed || []), ...(String(m.text || '').match(ADDR) || [])].map(a => a.toLowerCase()))]
        .filter(a => a !== String(s.mailbox.user).toLowerCase()).slice(0, 50);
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
  if (m.auto || AUTO_SUBJECT.test(m.subject || '')) {
    addEvent(lead.id, 'autoreply', `Automatic reply: ${m.subject || ''}`, words.slice(0, 2000));
    return 'autoreply';
  }
  if (STOP.test(words) || /^\s*unsubscribe\s*$/i.test(m.subject || '')) {
    addEvent(lead.id, 'unsubscribe', `Asked to stop (${from})`, words.slice(0, 2000));
    setStatus(lead.id, 'unsubscribed', 'replied asking to stop');
    return 'unsubscribe';
  }
  db.prepare('UPDATE outreach_leads SET replied_at = ?, updated_at = ? WHERE id = ?').run(now(), now(), lead.id);
  addEvent(lead.id, 'reply', `Reply from ${from}: ${m.subject || ''}`, words.slice(0, 6000) || String(m.text || '').slice(0, 6000));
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

let inboxRunning = false;

/** reads new mail in the inbox; { checked, found: {reply: n, ...} } */
export async function checkInbox() {
  const s = settings();
  if (!mailboxReady(s) || !s.mailbox.imapHost) return { skipped: 'The mailbox is not connected.' };
  if (inboxRunning) return { skipped: 'Already checking.' };
  inboxRunning = true;
  const client = imapFor(s);
  client.on('error', () => {});
  const found = {};
  let checked = 0;
  const state = { ...(s.inbox || {}) };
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
        // first look at this mailbox: the last 3 days (or since the first email went)
        const since = new Date(Math.max(Date.now() - 3 * 864e5, s.firstSendDay ? Date.parse(s.firstSendDay) - 864e5 : 0));
        uids = await client.search({ since }, { uid: true }) || [];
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
          from, subject, refs, text,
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
    return { checked, found };
  } catch (err) {
    state.error = String(err.responseText || err.message).slice(0, 300);
    state.errorAt = now();
    throw err;
  } finally {
    saveState({ inbox: state });
    await client.logout().catch(() => {});
    inboxRunning = false;
  }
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
    if (mailboxReady(s) && s.firstSendDay && Date.now() - lastInbox > INBOX_EVERY) {
      lastInbox = Date.now();
      await checkInbox().catch(err => console.warn('outreach: inbox check failed:', err.message));
    }
    if (s.sending.on && mailboxReady(s)) {
      // after the inbox, so a business that has just answered gets no follow-up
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
