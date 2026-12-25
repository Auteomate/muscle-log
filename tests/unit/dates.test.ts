import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { agoLabel, dayOf, daysBetween, liveDay, longDate, plainDate } from '../../src/domain/dates';

const at = (s: string) => new Date(s).getTime(); // no zone suffix means local time

beforeEach(() => void vi.useFakeTimers({ now: at('2026-12-25T12:00') }));
afterEach(() => void vi.useRealTimers());

test('dayOf uses the local date', () => expect(dayOf(at('2026-12-25T00:10'))).toBe('2026-12-25'));

test('daysBetween ignores clock changes', () => expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2));

test('daysBetween is negative when the second day is earlier', () =>
  expect(daysBetween('2027-01-01', '2026-12-31')).toBe(-1));

test('a set within 3 hours stays with the workout past midnight', () =>
  expect(liveDay(at('2026-12-25T00:30'), { savedAt: at('2026-12-24T23:50'), day: '2026-12-24' })).toBe('2026-12-24'));

test('after more than 3 hours it is a new day', () =>
  expect(liveDay(at('2026-12-25T03:01'), { savedAt: at('2026-12-25T00:00'), day: '2026-12-24' })).toBe('2026-12-25'));

test('no earlier live set means today', () => expect(liveDay(at('2026-12-25T18:00'), null)).toBe('2026-12-25'));

test('labels', () =>
  expect(['2026-12-25', '2026-12-24', '2026-12-22', '2026-12-26'].map((d) => agoLabel(d, '2026-12-25'))).toEqual([
    'Today', 'Yesterday', '3 days ago', 'Today',
  ]));

test('long dates name the year only when it is not this year', () => {
  expect(longDate('2026-12-24')).toBe('Thursday 24 December');
  expect(longDate('2025-12-24')).toBe('Wednesday 24 December 2025');
});

test('plain dates', () => {
  expect(plainDate('2026-12-25')).toBe('25 December');
  expect(plainDate('2025-11-03')).toBe('3 November 2025');
  expect(plainDate('2026-12-25', true)).toBe('25 December 2026');
});
