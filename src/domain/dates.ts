import type { DayKey } from './types';

const DAY_MS = 86_400_000;
const SAME_WORKOUT_MS = 3 * 60 * 60 * 1000;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const pad = (n: number) => String(n).padStart(2, '0');

/** A calendar day as a UTC timestamp, so clock changes can't shift it. */
const utc = (day: DayKey) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

export function dayOf(ms: number): DayKey {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Whole calendar days from one day to another, negative if `to` is earlier. */
export function daysBetween(from: DayKey, to: DayKey): number {
  return Math.round((utc(to) - utc(from)) / DAY_MS);
}

/** The day a set saved now belongs to: within 3 hours of the last live set, that set's workout carries on. */
export function liveDay(now: number, lastLive: { savedAt: number; day: DayKey } | null): DayKey {
  if (lastLive && Math.abs(now - lastLive.savedAt) <= SAME_WORKOUT_MS) return lastLive.day;
  return dayOf(now);
}

export function agoLabel(day: DayKey, today: DayKey): string {
  const n = daysBetween(day, today);
  if (n <= 0) return 'Today';
  return n === 1 ? 'Yesterday' : `${n} days ago`;
}

/** '24 December', with the year when it isn't this year or when asked for. */
export function plainDate(day: DayKey, withYear = false): string {
  const d = new Date(utc(day));
  const year = d.getUTCFullYear();
  const text = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return withYear || year !== new Date().getFullYear() ? `${text} ${year}` : text;
}

/** 'Thursday 24 December', with the year when it isn't this year. */
export function longDate(day: DayKey): string {
  return `${WEEKDAYS[new Date(utc(day)).getUTCDay()]} ${plainDate(day)}`;
}
