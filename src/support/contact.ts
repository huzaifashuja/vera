import { I18nManager } from 'react-native';

import { kvGet, kvSet } from '../db/settings';
import { emergencyFor, HELPLINE_URL, readContact, regionFromLocale, type EmergencyInfo, type SosContact } from './rules';

/**
 * The optional "someone you trust" contact, on this phone only: SQLite kv `sos_contact` (JSON) and
 * `sos_answered` (the setup step was answered, saved or skipped). Never in Settings (so it is never
 * synced to the account) and never in a model prompt. kv is emptied on log out, so
 * src/auth/phoneMemory.ts keeps both per account in phone_memory and brings them back, like the
 * other phone-only settings.
 */

export const SOS_CONTACT_KEY = 'sos_contact';
export const SOS_ANSWERED_KEY = 'sos_answered';

type Listener = (c: SosContact | null) => void;
const listeners = new Set<Listener>();

/** Called when the contact changes (the chat's support card and Settings refresh). */
export function onSosContactChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit(c: SosContact | null) {
  for (const fn of listeners) {
    try {
      fn(c);
    } catch {
      // A listener's error never stops the others.
    }
  }
}

export async function loadSosContact(): Promise<SosContact | null> {
  try {
    return readContact(await kvGet(SOS_CONTACT_KEY));
  } catch {
    return null;
  }
}

/** Saves a contact that passed cleanContact(); also marks the setup step as answered. */
export async function saveSosContact(contact: SosContact): Promise<void> {
  await kvSet(SOS_CONTACT_KEY, JSON.stringify({ name: contact.name, phone: contact.phone }));
  await kvSet(SOS_ANSWERED_KEY, '1');
  emit(contact);
}

export async function removeSosContact(): Promise<void> {
  await kvSet(SOS_CONTACT_KEY, '');
  await kvSet(SOS_ANSWERED_KEY, '1');
  emit(null);
}

/** "Not now" in setup: the step does not come back, and the contact can be added in Settings. */
export async function markSosAnswered(): Promise<void> {
  await kvSet(SOS_ANSWERED_KEY, '1');
}

export async function sosAnswered(): Promise<boolean> {
  try {
    return (await kvGet(SOS_ANSWERED_KEY)) === '1';
  } catch {
    return false;
  }
}

/** The phone's locale ("de-DE", "en_GB"), from Android's I18nManager or Intl. */
export function deviceLocale(): string | null {
  try {
    const getConstants = (I18nManager as unknown as { getConstants?: () => { localeIdentifier?: string } }).getConstants;
    const id = getConstants?.().localeIdentifier;
    if (id && regionFromLocale(id)) return id;
  } catch {
    // Fall back to Intl.
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale ?? null;
  } catch {
    return null;
  }
}

/** The emergency number for this phone's region: 112 where it works, else no number. */
export function deviceEmergency(): EmergencyInfo {
  return emergencyFor(regionFromLocale(deviceLocale()));
}

/** Everything Lumi's crisis reply needs, read fresh each time. */
export async function supportInfo(): Promise<EmergencyInfo & { contact: SosContact | null; helplineUrl: string }> {
  return { ...deviceEmergency(), contact: await loadSosContact(), helplineUrl: HELPLINE_URL };
}
