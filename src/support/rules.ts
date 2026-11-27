/**
 * Pure rules for the optional "someone you trust" contact and the crisis support card
 * (docs/AGENT.md, crisis route). No React, no storage: unit tested in __tests__/rules.test.ts.
 *
 * The contact lives on this phone only (src/support/contact.ts). It is never synced to the
 * account and never put in any model prompt, cloud or Nano.
 */

export type SosContact = { name: string; phone: string };

export type SupportRegion = 'eu' | 'other';

/** What the crisis support card needs, besides the contact. */
export type EmergencyInfo = {
  /** "112" where 112 works on mobiles; otherwise a phrase, and the card shows no call button. */
  emergency: string;
  region: SupportRegion;
};

/** A free directory of crisis lines by country. The only helpline link Lumi gives. */
export const HELPLINE_URL = 'https://findahelpline.com';

/** Shown instead of a number where Vera does not know which one to dial. */
export const LOCAL_EMERGENCY = 'your local emergency number';

/** The text the "Text {name}" button prefills. */
export const SOS_SMS_BODY = "I'm not okay right now. Can you call me?";

export const NAME_MAX = 40;
export const PHONE_MIN_DIGITS = 6;
export const PHONE_MAX_DIGITS = 15;

/**
 * Countries where 112 reaches emergency services from a mobile phone: the EU and EEA, the UK and
 * Switzerland, and the European countries that adopted 112 as well. Anywhere else the card says
 * "your local emergency number" and dials nothing, so Lumi never offers a wrong number.
 */
const REGION_112 = new Set([
  // EU
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT',
  'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  // EEA, UK, Switzerland
  'IS', 'LI', 'NO', 'GB', 'CH',
  // Other European countries with 112
  'AD', 'MC', 'SM', 'VA', 'AL', 'BA', 'ME', 'MK', 'MD', 'RS', 'TR', 'UA', 'GE',
]);

/** The region subtag of a locale ("de-DE", "en_GB", "sr-Latn-RS"), upper case, or null. */
export function regionFromLocale(locale: string | null | undefined): string | null {
  if (typeof locale !== 'string' || !locale.trim()) return null;
  const parts = locale.trim().split(/[-_]/);
  for (const p of parts.slice(1)) {
    if (p.length === 1) break; // Extensions ("-u-ca-...") follow; no region after them.
    if (/^[a-z]{2}$/i.test(p)) return p.toUpperCase();
  }
  return null;
}

/** 112 where it works on mobiles, otherwise "your local emergency number" (no number invented). */
export function emergencyFor(region: string | null | undefined): EmergencyInfo {
  const r = typeof region === 'string' ? region.toUpperCase() : '';
  if (r === 'UK') return { emergency: '112', region: 'eu' };
  return REGION_112.has(r) ? { emergency: '112', region: 'eu' } : { emergency: LOCAL_EMERGENCY, region: 'other' };
}

/** True when [emergency] is a number the card may dial. */
export function isDialable(emergency: string): boolean {
  return /^\d{2,4}$/.test(emergency);
}

export type ContactProblem = 'name_missing' | 'name_long' | 'phone_missing' | 'phone_chars' | 'phone_short' | 'phone_long';

/** Light phone check: digits and spaces, a + only at the start, 6 to 15 digits. */
export function phoneProblem(raw: string): ContactProblem | null {
  const p = (raw ?? '').trim();
  if (!p) return 'phone_missing';
  if (!/^\+?[\d ]+$/.test(p)) return 'phone_chars';
  const digits = p.replace(/\D/g, '').length;
  if (digits < PHONE_MIN_DIGITS) return 'phone_short';
  if (digits > PHONE_MAX_DIGITS) return 'phone_long';
  return null;
}

export function nameProblem(raw: string): ContactProblem | null {
  const n = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!n) return 'name_missing';
  if (n.length > NAME_MAX) return 'name_long';
  return null;
}

export const isValidPhone = (raw: string) => phoneProblem(raw) === null;

/** The contact as it is stored: single spaces, trimmed; null when it is not valid. */
export function cleanContact(name: string, phone: string): SosContact | null {
  if (nameProblem(name) || phoneProblem(phone)) return null;
  return { name: name.replace(/\s+/g, ' ').trim(), phone: phone.replace(/\s+/g, ' ').trim() };
}

/** Reads a stored contact, keeping it only when it is still valid. */
export function readContact(value: unknown): SosContact | null {
  let v = value;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  if (typeof r.name !== 'string' || typeof r.phone !== 'string') return null;
  return cleanContact(r.name, r.phone);
}

/** The number as a dialable string: digits and a leading +. */
export function dialString(phone: string): string {
  const p = phone.trim();
  return (p.startsWith('+') ? '+' : '') + p.replace(/\D/g, '');
}

export function telUrl(phone: string): string {
  return `tel:${dialString(phone)}`;
}

export function smsUrl(phone: string, body: string = SOS_SMS_BODY): string {
  return `sms:${dialString(phone)}?body=${encodeURIComponent(body)}`;
}
