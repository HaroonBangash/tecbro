/**
 * Outreach › Inbox: the shop's connected mailboxes, read live over IMAP, the
 * way webmail shows them -- every email in the Inbox (not only the
 * businesses' replies) and the Sent folder, newest first. Nothing is kept in
 * the database: the mailbox itself is the record, so what is here is exactly
 * what Hostinger's webmail shows. Opening an email marks it read there too;
 * nothing is ever deleted or moved.
 *
 * A message is named by its mailbox, folder and IMAP uid: "sales@tecbro.co", "inbox", 1234.
 */
import { db } from '../db.js';
import { settings, connected, mailboxFor } from './store.js';
import { imapFor } from './mail.js';

const FOLDERS = ['inbox', 'sent'];
const MAX_LIST = 500;
const MAX_TEXT = 512 * 1024;

/** a logged-in IMAP client for one mailbox; always closed by `use` */
async function use(m, fn) {
  const client = imapFor(settings(), m);
  client.on('error', () => {});
  try {
    await client.connect();
    return await fn(client);
  } finally {
    await client.logout().catch(() => {});
  }
}

/** the real folder path: INBOX, or whichever folder the server marks as Sent */
async function folderPath(client, folder) {
  if (folder !== 'sent') return 'INBOX';
  const boxes = await client.list();
  const sent = boxes.find(b => b.specialUse === '\\Sent') || boxes.find(b => /^(inbox[./])?sent( items| messages)?$/i.test(b.path));
  return sent?.path || null;
}

const addr = a => ({ name: a?.name || '', address: (a?.address || '').toLowerCase() });

/** has the message a part that is a file, not its text? */
function hasFiles(node) {
  if (!node) return false;
  if (node.childNodes?.length) return node.childNodes.some(hasFiles);
  return node.disposition === 'attachment' || (!!(node.dispositionParameters?.filename || node.parameters?.name) && !/^text\//.test(node.type || ''));
}

/** the businesses on the list, by address: { email -> { id, company } } */
function leadsFor(emails) {
  const list = [...new Set(emails.filter(Boolean))];
  if (!list.length) return {};
  const out = {};
  for (let i = 0; i < list.length; i += 400) {
    const chunk = list.slice(i, i + 400);
    for (const r of db.prepare(`SELECT id, company, lower(email) email FROM outreach_leads WHERE lower(email) IN (${chunk.map(() => '?').join(',')})`).all(...chunk)) {
      out[r.email] = { id: r.id, company: r.company };
    }
  }
  return out;
}

const pickBoxes = box => {
  const all = connected(settings());
  return box ? all.filter(m => m.address === String(box).toLowerCase()) : all;
};

/**
 * The newest emails of one folder, over one mailbox or all of them:
 * { items[], boxes: [{ address, unread, error }], more }.
 */
export async function listMessages({ box = '', folder = 'inbox', limit = 50, q = '' } = {}) {
  if (!FOLDERS.includes(folder)) folder = 'inbox';
  limit = Math.min(MAX_LIST, Math.max(10, Number(limit) || 50));
  q = String(q || '').trim().slice(0, 100);
  const boxes = pickBoxes(box);
  if (!boxes.length) return { items: [], boxes: [], more: false, none: true };

  const results = await Promise.all(boxes.map(m => use(m, async client => {
    const path = await folderPath(client, folder);
    if (!path) return { address: m.address, unread: 0, items: [], total: 0 };
    const status = await client.status('INBOX', { unseen: true });
    const lock = await client.getMailboxLock(path, { readOnly: true });
    try {
      const total = client.mailbox.exists || 0;
      let range = null;
      let matched = total;
      if (q) {
        const uids = (await client.search({ or: [{ from: q }, { to: q }, { subject: q }] }, { uid: true })) || [];
        matched = uids.length;
        range = uids.slice(-limit).join(',');
      } else if (total) {
        range = `${Math.max(1, total - limit + 1)}:*`;
      }
      const items = [];
      if (range) {
        for await (const msg of client.fetch(range, { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true }, q ? { uid: true } : {})) {
          const env = msg.envelope || {};
          items.push({
            mailbox: m.address, folder, uid: msg.uid,
            from: addr(env.from?.[0]), to: (env.to || []).map(addr),
            subject: env.subject || '', date: (msg.internalDate || env.date || new Date()).toISOString(),
            unread: !msg.flags?.has('\\Seen'), answered: !!msg.flags?.has('\\Answered'), files: hasFiles(msg.bodyStructure),
          });
        }
      }
      return { address: m.address, unread: status.unseen || 0, items, total: matched };
    } finally {
      lock.release();
    }
  }).catch(err => ({ address: m.address, unread: 0, items: [], total: 0, error: String(err.responseText || err.message).slice(0, 200) }))));

  const items = results.flatMap(r => r.items).sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
  const own = new Set(settings().mailboxes.map(x => x.address));
  const leads = leadsFor(items.flatMap(i => [i.from.address, ...i.to.map(t => t.address)]).filter(a => !own.has(a)));
  for (const i of items) {
    const other = folder === 'sent' ? i.to.find(t => leads[t.address])?.address : i.from.address;
    i.lead = leads[other] || null;
  }
  return {
    items,
    boxes: results.map(r => ({ address: r.address, unread: r.unread, error: r.error || '' })),
    more: results.some(r => r.total > r.items.length) || results.reduce((a, r) => a + r.items.length, 0) > items.length,
  };
}

/** unread emails in each connected Inbox (cheap: one STATUS per mailbox); kept a minute */
let unreadCache = { at: 0, value: null };
export async function unreadCounts() {
  if (unreadCache.value && Date.now() - unreadCache.at < 60e3) return unreadCache.value;
  const boxes = pickBoxes('');
  const counts = await Promise.all(boxes.map(m => use(m, c => c.status('INBOX', { unseen: true })).then(st => st.unseen || 0).catch(() => 0)));
  const value = { total: counts.reduce((a, n) => a + n, 0), boxes: boxes.map((m, i) => ({ address: m.address, unread: counts[i] })) };
  unreadCache = { at: Date.now(), value };
  return value;
}
const forgetUnread = () => { unreadCache = { at: 0, value: null }; };

/* ------------------------------------------------------------ one email */

function walk(node, out = []) {
  if (!node) return out;
  if (node.childNodes?.length) { for (const c of node.childNodes) walk(c, out); return out; }
  out.push(node);
  return out;
}

async function download(client, uid, part, max = MAX_TEXT) {
  const { content } = await client.download(String(uid), part, { uid: true, maxBytes: max });
  const chunks = [];
  let n = 0;
  for await (const c of content) { chunks.push(c); n += c.length; if (n > max) break; }
  return Buffer.concat(chunks).toString('utf8');
}

/** an email as text, for quoting under a reply */
export function htmlToText(html) {
  return String(html || '')
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|h\d|li|blockquote)>/gi, '\n').replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * One email in full: { from, to, cc, subject, date, text, html, files[], messageId, references[], lead }.
 * Opening it marks it read in the mailbox, as webmail does.
 */
export async function readMessage({ box, folder = 'inbox', uid }) {
  const m = mailboxFor(String(box || '').toLowerCase());
  if (!m?.pass) throw Object.assign(new Error('That mailbox is not connected.'), { status: 404 });
  uid = Number(uid);
  if (!Number.isInteger(uid) || uid < 1) throw Object.assign(new Error('No such email.'), { status: 404 });
  return use(m, async client => {
    const path = await folderPath(client, FOLDERS.includes(folder) ? folder : 'inbox');
    if (!path) throw Object.assign(new Error('This mailbox has no Sent folder.'), { status: 404 });
    const lock = await client.getMailboxLock(path);
    try {
      const msg = await client.fetchOne(String(uid), { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true, headers: ['references'] }, { uid: true });
      if (!msg) throw Object.assign(new Error('That email is no longer in the mailbox.'), { status: 404 });
      const env = msg.envelope || {};
      const leaves = walk(msg.bodyStructure);
      const isFile = n => n.disposition === 'attachment' || (!!(n.dispositionParameters?.filename || n.parameters?.name) && !/^text\/(plain|html)$/.test(n.type || ''));
      const plain = leaves.find(n => n.type === 'text/plain' && !isFile(n));
      const html = leaves.find(n => n.type === 'text/html' && !isFile(n));
      const out = {
        mailbox: m.address, folder, uid,
        from: addr(env.from?.[0]), to: (env.to || []).map(addr), cc: (env.cc || []).map(addr),
        replyTo: addr(env.replyTo?.[0] || env.from?.[0]),
        subject: env.subject || '', date: (msg.internalDate || env.date || new Date()).toISOString(),
        messageId: env.messageId || '',
        references: (String(msg.headers || '').replace(/\r?\n[ \t]+/g, ' ').match(/<[^<>\s]+>/g) || []).slice(-20),
        text: plain ? await download(client, uid, plain.part || '1').catch(() => '') : '',
        html: html ? await download(client, uid, html.part || '1').catch(() => '') : '',
        files: leaves.filter(isFile).map(n => ({
          part: n.part, name: n.dispositionParameters?.filename || n.parameters?.name || 'file', type: n.type, size: n.size || 0,
        })),
      };
      if (!out.text && out.html) out.text = htmlToText(out.html);
      if (!msg.flags?.has('\\Seen') && folder !== 'sent') {
        await client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true }).catch(() => {});
        forgetUnread();
      }
      const other = folder === 'sent' ? out.to[0]?.address : out.from.address;
      out.lead = leadsFor([other])[other] || null;
      return out;
    } finally {
      lock.release();
    }
  });
}

/** marks an email answered (the curved arrow in webmail), after a reply went */
export async function markAnswered({ box, folder = 'inbox', uid }) {
  const m = mailboxFor(String(box || '').toLowerCase());
  if (!m?.pass) return;
  await use(m, async client => {
    const lock = await client.getMailboxLock(await folderPath(client, folder) || 'INBOX');
    try { await client.messageFlagsAdd(String(uid), ['\\Answered', '\\Seen'], { uid: true }); }
    finally { lock.release(); }
  }).catch(() => {});
  forgetUnread();
}

/** marks an email unread again */
export async function markUnread({ box, folder = 'inbox', uid }) {
  const m = mailboxFor(String(box || '').toLowerCase());
  if (!m?.pass) throw Object.assign(new Error('That mailbox is not connected.'), { status: 404 });
  await use(m, async client => {
    const lock = await client.getMailboxLock(await folderPath(client, folder) || 'INBOX');
    try { await client.messageFlagsRemove(String(uid), ['\\Seen'], { uid: true }); }
    finally { lock.release(); }
  });
  forgetUnread();
}

/** an attached file, streamed to `res` */
export async function sendAttachment({ box, folder = 'inbox', uid, part }, res) {
  const m = mailboxFor(String(box || '').toLowerCase());
  if (!m?.pass) throw Object.assign(new Error('That mailbox is not connected.'), { status: 404 });
  if (!/^[0-9.]{1,40}$/.test(String(part || ''))) throw Object.assign(new Error('No such file.'), { status: 404 });
  await use(m, async client => {
    const lock = await client.getMailboxLock(await folderPath(client, folder) || 'INBOX', { readOnly: true });
    try {
      const { meta, content } = await client.download(String(uid), String(part), { uid: true });
      const name = String(meta?.filename || 'file').replace(/["\\\r\n]/g, '_');
      res.set('Content-Type', meta?.contentType || 'application/octet-stream');
      res.set('Content-Disposition', `attachment; filename="${name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`);
      res.set('X-Content-Type-Options', 'nosniff');
      res.set('Cache-Control', 'private, no-store');
      for await (const chunk of content) res.write(chunk);
      res.end();
    } finally {
      lock.release();
    }
  });
}
