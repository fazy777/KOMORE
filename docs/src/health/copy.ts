import type { SessionType } from './reminderSchedule';
// Notification text from reminder-rules.md / the wireframes: short, kind, 3 to 5 word titles.
const COPY: Record<SessionType, [string, string]> = {
  eye_rest: ['Rest your eyes', 'Look at something far away for 20 seconds.'],
  stretch: ['Time to stretch', 'Stand up and move for 2 minutes.'],
  water: ['Drink some water', 'Take a few sips.'],
};
export function copyForGroup(types: SessionType[]): [string, string] {
  const set = [...new Set(types)];
  if (set.length === 1) return COPY[set[0]];
  if (set.length === 2 && set.includes('stretch') && set.includes('water'))
    return ['Stretch and drink water', 'Stand up and move for 2 minutes, then have some water.'];
  return ['Time for a short break', set.map(t => COPY[t][1]).join(' ')];
}
