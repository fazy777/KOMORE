// Pure helpers so the screens stay thin and these can be unit-tested.
export const formatTime = (d: Date) => {
  let h = d.getHours();
  const m = d.getMinutes();
  const ap = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${ap}`;
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Today, 3:10 pm" / "Yesterday, 9:45 pm" / "Mon 24 Nov, 9:45 pm" */
export function formatWhen(d: Date, now: Date = new Date()): string {
  const diffDays = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (diffDays === 0) return `Today, ${formatTime(d)}`;
  if (diffDays === 1) return `Yesterday, ${formatTime(d)}`;
  const day = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day}, ${formatTime(d)}`;
}

export const formatHours = (h: number) => `${Number.isInteger(h) ? h : h.toFixed(1)} h`;

export const ALERT_LABEL = { eye_rest: 'Eye-rest', stretch: 'Stretch', water: 'Water', sleep: 'Sleep' } as const;
export type AlertType = keyof typeof ALERT_LABEL;
export type ReminderStatus = 'done' | 'snoozed' | 'skipped' | 'ignored';

/** "23:00" -> "11:00 pm" */
export const formatHHmm = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return formatTime(new Date(2000, 0, 1, h, m));
};

/** Move an "HH:mm" time by some minutes, wrapping around midnight. */
export const shiftTime = (hhmm: string, deltaMin: number) => {
  const [h, m] = hhmm.split(':').map(Number);
  const t = (((h * 60 + m + deltaMin) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

/** Weekly card total, e.g. "12/15". */
export function totalDone(rows: { done: number; total: number }[]) {
  const done = rows.reduce((a, r) => a + r.done, 0);
  const total = rows.reduce((a, r) => a + r.total, 0);
  return { done, total, text: `${done}/${total}` };
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
