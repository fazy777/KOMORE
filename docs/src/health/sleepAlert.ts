import { DEFAULT_BEDTIME, SNOOZE_MIN } from './limits';

export interface SleepPrefs {
  sleepHoursNeeded: number;
  morningPrepMin: number;
  commuteMin: number;
  alertLeadMin: number;
}
export interface SleepPlan {
  firstClassAt: Date | null;   // null = no class tomorrow, so the default bedtime is used
  wakeUpAt: Date | null;
  bedtimeAt: Date;
  alertAt: Date;
}
const MIN = 60_000;

/**
 * reminder-rules.md section 5:
 *  wake = class - prep - commute; bedtime = wake - sleep hours; alert = bedtime - lead.
 *  No class tomorrow (or no timetable): bedtime is 11:00 pm tonight.
 */
export function computeSleepPlan(firstClassAt: Date | null, p: SleepPrefs, today: Date = new Date()): SleepPlan {
  let wakeUpAt: Date | null = null;
  let bedtimeAt: Date;
  if (firstClassAt) {
    wakeUpAt = new Date(firstClassAt.getTime() - (p.commuteMin + p.morningPrepMin) * MIN);
    bedtimeAt = new Date(wakeUpAt.getTime() - p.sleepHoursNeeded * 60 * MIN);
  } else {
    bedtimeAt = new Date(today.getFullYear(), today.getMonth(), today.getDate(), DEFAULT_BEDTIME.hour, DEFAULT_BEDTIME.minute);
  }
  const alertAt = new Date(bedtimeAt.getTime() - p.alertLeadMin * MIN);
  return { firstClassAt, wakeUpAt, bedtimeAt, alertAt };
}

/** If the alert time has already passed, send it in the next 5 minutes. */
export function effectiveAlertTime(plan: SleepPlan, now: Date = new Date()): Date {
  return plan.alertAt.getTime() > now.getTime() ? plan.alertAt : new Date(now.getTime() + SNOOZE_MIN * MIN);
}
