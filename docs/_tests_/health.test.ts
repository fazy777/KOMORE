import { computeSleepPlan, effectiveAlertTime } from '../src/health/sleepAlert';
import { groupDue, isInQuietHours, planSessionReminders, sessionReminderTimes } from '../src/health/reminderSchedule';

const prefs = { sleepHoursNeeded: 8, morningPrepMin: 60, commuteMin: 45, alertLeadMin: 30 };

test('matches the wireframe example: 8:00 class -> wake 6:15, bed 10:15 pm, alert 9:45 pm', () => {
  const p = computeSleepPlan(new Date(2026, 11, 1, 8, 0), prefs);
  expect([p.wakeUpAt!.getHours(), p.wakeUpAt!.getMinutes()]).toEqual([6, 15]);
  expect([p.bedtimeAt.getDate(), p.bedtimeAt.getHours(), p.bedtimeAt.getMinutes()]).toEqual([30, 22, 15]);
  expect([p.alertAt.getHours(), p.alertAt.getMinutes()]).toEqual([21, 45]);
});

test('no class tomorrow: bedtime is 11:00 pm tonight (reminder-rules.md section 5)', () => {
  const p = computeSleepPlan(null, prefs, new Date(2026, 11, 1, 18, 0));
  expect(p.wakeUpAt).toBeNull();
  expect([p.bedtimeAt.getDate(), p.bedtimeAt.getHours(), p.bedtimeAt.getMinutes()]).toEqual([1, 23, 0]);
  expect([p.alertAt.getHours(), p.alertAt.getMinutes()]).toEqual([22, 30]);
});

test('an alert time that already passed is sent within 5 minutes', () => {
  const p = computeSleepPlan(new Date(2026, 11, 1, 8, 0), prefs);
  const late = new Date(2026, 11, 1, 3, 0);
  // alert was 9:45 pm on Nov 30; at 3:00 am it has passed
  expect(effectiveAlertTime(p, late).getTime()).toBe(late.getTime() + 5 * 60_000);
  expect(effectiveAlertTime(p, new Date(2026, 10, 30, 20, 0))).toEqual(p.alertAt);
});

test('quiet hours cross midnight', () => {
  const q = { start: '23:00', end: '06:00' };
  expect(isInQuietHours(new Date(2026, 11, 1, 23, 30), q)).toBe(true);
  expect(isInQuietHours(new Date(2026, 11, 1, 5, 59), q)).toBe(true);
  expect(isInQuietHours(new Date(2026, 11, 1, 6, 0), q)).toBe(false);
});

test('90 min session, 20 min eye-rest -> 4 reminders', () => {
  const s = new Date(2026, 11, 1, 15, 0);
  expect(sessionReminderTimes(s, new Date(s.getTime() + 90 * 60000), 20)).toHaveLength(4);
});

test('a session shorter than the interval gets no reminder', () => {
  const s = new Date(2026, 11, 1, 15, 0);
  expect(sessionReminderTimes(s, new Date(s.getTime() + 15 * 60000), 20)).toHaveLength(0);
});

test('no reminder when less than 2 minutes remain', () => {
  const s = new Date(2026, 11, 1, 15, 0);
  expect(sessionReminderTimes(s, new Date(s.getTime() + 21 * 60000), 20)).toHaveLength(0); // 20 min leaves 1 min
  expect(sessionReminderTimes(s, new Date(s.getTime() + 22 * 60000), 20)).toHaveLength(1); // leaves exactly 2 min
});

test('reminders inside quiet hours are skipped', () => {
  const s = new Date(2026, 11, 1, 22, 30);
  const times = sessionReminderTimes(s, new Date(s.getTime() + 90 * 60000), 20, { start: '23:00', end: '06:00' });
  expect(times).toHaveLength(1); // only 22:50
});

test('stretch and water due within 5 minutes become one notification', () => {
  const t = (h: number, m: number) => new Date(2026, 11, 1, h, m);
  const g = groupDue([{ type: 'water', at: t(15, 45) }, { type: 'stretch', at: t(15, 47) }, { type: 'eye_rest', at: t(16, 0) }]);
  expect(g.map(x => x.map(d => d.type))).toEqual([['water', 'stretch'], ['eye_rest']]);
});

test('planSessionReminders: 45 min stretch + 45 min water in a 100 min session are combined', () => {
  const s = new Date(2026, 11, 1, 15, 0);
  const plan = planSessionReminders(s, new Date(s.getTime() + 100 * 60000), { stretch: 45, water: 45 });
  expect(plan).toHaveLength(2);
  expect(plan[0].map(d => d.type).sort()).toEqual(['stretch', 'water']);
});
