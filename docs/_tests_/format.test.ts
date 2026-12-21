import { formatTime, formatWhen, formatHours, totalDone, clamp } from '../src/health/format';

describe('format helpers', () => {
  test('formatTime', () => {
    expect(formatTime(new Date(2026, 10, 30, 22, 15))).toBe('10:15 pm');
    expect(formatTime(new Date(2026, 10, 30, 6, 5))).toBe('6:05 am');
    expect(formatTime(new Date(2026, 10, 30, 0, 0))).toBe('12:00 am');
    expect(formatTime(new Date(2026, 10, 30, 12, 30))).toBe('12:30 pm');
  });
  test('formatWhen says Today / Yesterday', () => {
    const now = new Date(2026, 10, 30, 16, 0);
    expect(formatWhen(new Date(2026, 10, 30, 15, 10), now)).toBe('Today, 3:10 pm');
    expect(formatWhen(new Date(2026, 10, 29, 21, 45), now)).toBe('Yesterday, 9:45 pm');
  });
  test('formatHours', () => {
    expect(formatHours(8)).toBe('8 h');
    expect(formatHours(7.5)).toBe('7.5 h');
  });
  test('totalDone matches the wireframe card', () => {
    expect(totalDone([{ done: 5, total: 8 }, { done: 9, total: 14 }]).text).toBe('14/22');
    expect(totalDone([]).text).toBe('0/0');
  });
  test('clamp', () => { expect(clamp(3, 5, 180)).toBe(5); expect(clamp(500, 5, 180)).toBe(180); });
});

import { formatHHmm, shiftTime } from '../src/health/format';
test('quiet hour helpers', () => {
  expect(formatHHmm('23:00')).toBe('11:00 pm');
  expect(shiftTime('23:30', 60)).toBe('00:30');
  expect(shiftTime('00:00', -30)).toBe('23:30');
});
