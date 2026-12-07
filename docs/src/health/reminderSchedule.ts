import { COMBINE_WINDOW_MIN, NO_REMINDER_LAST_MIN } from './limits';

export interface QuietHours { start: string; end: string } // "HH:mm", may cross midnight
export type SessionType = 'eye_rest' | 'stretch' | 'water';
export interface Due { type: SessionType; at: Date }

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export function isInQuietHours(d: Date, q: QuietHours): boolean {
  const m = d.getHours() * 60 + d.getMinutes();
  const s = toMin(q.start), e = toMin(q.end);
  return s <= e ? m >= s && m < e : m >= s || m < e;
}

/**
 * Fire times for one reminder type during a focus session (reminder-rules.md section 3).
 * Counted from the session start; none if the session is shorter than the interval;
 * none in the last 2 minutes; none inside quiet hours (never used for sleep).
 */
export function sessionReminderTimes(start: Date, end: Date, intervalMin: number, quiet?: QuietHours): Date[] {
  const out: Date[] = [];
  const lastAllowed = end.getTime() - NO_REMINDER_LAST_MIN * 60_000;
  for (let t = start.getTime() + intervalMin * 60_000; t <= lastAllowed; t += intervalMin * 60_000) {
    const d = new Date(t);
    if (!quiet || !isInQuietHours(d, quiet)) out.push(d);
  }
  return out;
}

/** Reminders due within 5 minutes of each other become ONE notification (FR-HN-10). */
export function groupDue(list: Due[], windowMin = COMBINE_WINDOW_MIN): Due[][] {
  const sorted = [...list].sort((a, b) => a.at.getTime() - b.at.getTime());
  const groups: Due[][] = [];
  for (const item of sorted) {
    const g = groups[groups.length - 1];
    if (g && item.at.getTime() - g[0].at.getTime() <= windowMin * 60_000) g.push(item);
    else groups.push([item]);
  }
  return groups;
}

/** All notifications for a session: intervals per enabled type, then combined where close. */
export function planSessionReminders(
  start: Date, end: Date,
  intervals: Partial<Record<SessionType, number>>, quiet?: QuietHours,
): Due[][] {
  const all: Due[] = [];
  (Object.keys(intervals) as SessionType[]).forEach(type => {
    const iv = intervals[type];
    if (!iv) return; // switched off
    sessionReminderTimes(start, end, iv, quiet).forEach(at => all.push({ type, at }));
  });
  return groupDue(all);
}
