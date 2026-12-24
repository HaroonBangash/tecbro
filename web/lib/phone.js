/**
 * The checkout's phone number (Dec 2026: required, so the shop can call a
 * customer who does not answer email). The same rule as the server's
 * (server/src/phone.js): keep the two in step.
 *
 *   - only digits, spaces, + ( ) - . : letters cannot be typed or pasted in;
 *   - a US number (the country is the US, or it starts with +1): 10 digits,
 *     a real area code and exchange (they do not start with 0 or 1);
 *   - another country's: its country code (+44 ...) and 8 to 15 digits.
 *
 * checkPhone gives { ok, value } (a US number tidied to "+1 (212) 555-0147")
 * or { ok: false, error } in words the checkout shows (and translates).
 */

/** what the field keeps of what is typed or pasted: no letters, + only first */
export function cleanPhoneInput(v) {
  const s = String(v ?? '').replace(/[^0-9+()\-.\s]/g, '').trimStart();
  return (s.startsWith('+') ? '+' : '') + s.replace(/\+/g, '').replace(/\s{2,}/g, ' ').slice(0, 24);
}

const US = /^(us|usa|unitedstates(ofamerica)?|america|estadosunidos(deam[eé]rica)?|eeuu)?$/i;   // spaces and dots taken out first
export const isUsCountry = c => US.test(String(c ?? '').replace(/[.\s]+/g, ' ').trim().replace(/ /g, ''));

const usOk = d => /^[2-9]\d{2}[2-9]\d{6}$/.test(d) && !/^\d11/.test(d) && !/^(\d)\1{9}$/.test(d);
const usFormat = d => `+1 (${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;

export const PHONE_MESSAGES = {
  required: 'Phone is required.',
  letters: 'Use only numbers in the phone number.',
  usLength: 'Enter a 10-digit US phone number, like (212) 555-0147.',
  usWrong: 'That phone number does not look right. Check the area code and the number.',
  intl: 'Enter the full number with the country code, like +44 20 7946 0958.',
};

export function checkPhone(raw, country = 'United States') {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: false, error: PHONE_MESSAGES.required };
  if (/[^0-9+()\-.\s]/.test(s)) return { ok: false, error: PHONE_MESSAGES.letters };
  const d = s.replace(/\D/g, '');
  const plus = s.startsWith('+');
  /* the US (and +1): 10 digits after an optional 1 */
  if ((plus && d.startsWith('1')) || (!plus && isUsCountry(country))) {
    const ten = d.length === 11 && d.startsWith('1') ? d.slice(1) : d;
    if (ten.length !== 10) return { ok: false, error: PHONE_MESSAGES.usLength };
    if (!usOk(ten)) return { ok: false, error: PHONE_MESSAGES.usWrong };
    return { ok: true, value: usFormat(ten) };
  }
  /* elsewhere: the country code and the number */
  if (d.length < 8 || d.length > 15 || (plus && d.startsWith('0'))) return { ok: false, error: PHONE_MESSAGES.intl };
  if (!plus) {
    if (d.length > 10 && !d.startsWith('0')) return { ok: true, value: `+${d}` };  // typed without the +
    return { ok: false, error: PHONE_MESSAGES.intl };
  }
  return { ok: true, value: s.replace(/\s+/g, ' ') };
}
