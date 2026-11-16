/** Local calendar day helpers. Day keys are YYYY-MM-DD in the phone's local time. */

export type DayKey = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function dayKey(d: Date | number): DayKey {
  const date = typeof d === 'number' ? new Date(d) : d;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parts(key: DayKey): [number, number, number] {
  const [y, m, d] = key.split('-').map(Number);
  return [y, m, d];
}

/** Calendar arithmetic through UTC so daylight saving shifts never move a day. */
export function addDays(key: DayKey, n: number): DayKey {
  const [y, m, d] = parts(key);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function diffDays(a: DayKey, b: DayKey): number {
  const [ay, am, ad] = parts(a);
  const [by, bm, bd] = parts(b);
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86400000);
}

/** Local midnight at the start of the day, as epoch ms. */
export function startOfDayMs(key: DayKey): number {
  const [y, m, d] = parts(key);
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}

/** Local epoch ms for a day plus minutes after midnight. */
export function atMinutesMs(key: DayKey, minutes: number): number {
  const [y, m, d] = parts(key);
  return new Date(y, m - 1, d, Math.floor(minutes / 60), minutes % 60, 0, 0).getTime();
}

export function minutesOfDay(ms: number): number {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

/** The weekday's full name for a day key, in the phone's language ("Thursday"). */
export function weekdayLong(key: DayKey): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long' });
}
