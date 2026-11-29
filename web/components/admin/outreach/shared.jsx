'use client';

/** Bits the Outreach screens share. */

export const STATUS = {
  new: ['Not contacted', 'draft'],
  contacted: ['Contacted', 'processing'],
  replied: ['Replied', 'pending'],
  interested: ['Interested', 'shipped'],
  quoted: ['Quote sent', 'processing'],
  won: ['Customer', 'completed'],
  lost: ['Not interested', 'cancelled'],
  unsubscribed: ['Unsubscribed', 'cancelled'],
  bounced: ['Bad address', 'cancelled'],
};
export const STATUS_KEYS = Object.keys(STATUS);

export function Pill({ status }) {
  const [label, tone] = STATUS[status] || [status, 'draft'];
  return <span className={`adm-pill adm-pill--${tone}`}>{label}</span>;
}

const dtf = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const df = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** an ISO time or SQLite's "YYYY-MM-DD HH:MM:SS" (UTC) */
export function when(v) {
  if (!v) return '';
  const d = new Date(/T/.test(v) ? v : `${v.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? '' : dtf.format(d);
}
/** a YYYY-MM-DD day, as written */
export const day = v => (v ? df.format(new Date(`${v}T12:00:00`)) : '');
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());

export const stepLabel = step => (step === 0 ? 'One-off email' : step === 1 ? 'First email' : `Follow-up ${step - 1}`);

export const EVENT_ICON = {
  sent: '✉', reply: '↩', autoreply: '⏱', bounce: '⚠', unsubscribe: '⛔', call: '☎', note: '✎', status: '•', import: '+',
};

/** copies text, quietly */
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
