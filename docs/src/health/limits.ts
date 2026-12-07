// Single source of truth for the rules in reminder-rules.md and database-tables.md.
// The server, the screens and the notification code all read from here.
export const LIMITS = {
  eyeRestIntervalMin: { min: 15, max: 60, step: 5, default: 20 },
  stretchIntervalMin: { min: 30, max: 90, step: 5, default: 45 },
  waterIntervalMin: { min: 30, max: 90, step: 5, default: 45 },
  sleepHoursNeeded: { min: 5, max: 10, step: 0.5, default: 8 },
  morningPrepMin: { min: 15, max: 120, step: 5, default: 60 },
  commuteMin: { min: 0, max: 120, step: 5, default: 45 },
  bedtimeAlertLeadMin: { min: 10, max: 60, step: 5, default: 30 },
} as const;
export type LimitKey = keyof typeof LIMITS;

export const SNOOZE_MIN = 5;            // a snoozed reminder returns after 5 minutes
export const MAX_SNOOZES = 2;           // after 2 snoozes only Done and Skip are offered
export const IGNORE_AFTER_MIN = 10;     // no answer for 10 minutes -> "ignored"
export const COMBINE_WINDOW_MIN = 5;    // reminders due within 5 minutes become one notification
export const NO_REMINDER_LAST_MIN = 2;  // no session reminder in the last 2 minutes
export const DEFAULT_BEDTIME = { hour: 23, minute: 0 }; // used when there is no class tomorrow
export const DEFAULT_QUIET = { start: '23:00', end: '06:00' };
export const DEFAULT_COMMUTE = { dayScholar: 45, hostel: 15 };
