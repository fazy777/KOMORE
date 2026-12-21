// Screen 2 (Reminder Notifications) is drawn by the phone, not by React.
// This file schedules the local notifications (they work offline and with the app closed)
// and sends Done / Snooze / Skip to POST /api/health/logs.
import notifee, { AndroidImportance, Event, EventType, TimestampTrigger, TriggerType } from '@notifee/react-native';
import type { NewLog, Preferences } from './api';
import { copyForGroup } from './copy';
import { formatTime } from './format';
import { MAX_SNOOZES, SNOOZE_MIN } from './limits';
import { planSessionReminders, SessionType } from './reminderSchedule';
import { computeSleepPlan, effectiveAlertTime } from './sleepAlert';

const CHANNEL = { eye_rest: 'eye-rest', stretch: 'stretch', water: 'water', sleep: 'sleep' } as const;
const CHANNEL_NAME = { eye_rest: 'Eye-rest', stretch: 'Stretch', water: 'Water', sleep: 'Sleep' } as const;

/** Call once at app start. One channel per reminder, so students can control each in phone settings. */
export async function setupChannels() {
  for (const t of Object.keys(CHANNEL) as (keyof typeof CHANNEL)[]) {
    await notifee.createChannel({ id: CHANNEL[t], name: CHANNEL_NAME[t], importance: AndroidImportance.HIGH });
  }
}

async function schedule(
  id: string, at: Date, channelId: string, title: string, body: string,
  data: Record<string, string>, snoozeCount = 0,
) {
  const trigger: TimestampTrigger = { type: TriggerType.TIMESTAMP, timestamp: at.getTime() };
  // After 2 snoozes only Done and Skip are offered.
  const actions = [
    { title: 'Done', pressAction: { id: 'done' } },
    ...(snoozeCount < MAX_SNOOZES ? [{ title: 'Snooze', pressAction: { id: 'snooze' } }] : []),
    { title: 'Skip', pressAction: { id: 'skip' } },
  ];
  await notifee.createTriggerNotification(
    {
      id, title, body,
      data: { scheduledAt: at.toISOString(), snoozeCount: String(snoozeCount), ...data, title, body },
      android: { channelId, pressAction: { id: 'default' }, actions },
    },
    trigger,
  );
}

/** Start of a focus session (Step 6 calls this). Combines reminders that are due close together. */
export async function scheduleSessionReminders(sessionId: number, start: Date, end: Date, prefs: Preferences) {
  const intervals: Partial<Record<SessionType, number>> = {};
  if (prefs.eyeRestEnabled) intervals.eye_rest = prefs.eyeRestIntervalMin;
  if (prefs.stretchEnabled) intervals.stretch = prefs.stretchIntervalMin;
  if (prefs.waterEnabled) intervals.water = prefs.waterIntervalMin;
  const quiet = prefs.quietEnabled && prefs.quietStart && prefs.quietEnd
    ? { start: prefs.quietStart, end: prefs.quietEnd } : undefined;

  const groups = planSessionReminders(start, end, intervals, quiet);
  for (let i = 0; i < groups.length; i++) {
    const types = groups[i].map(d => d.type);
    const [title, body] = copyForGroup(types);
    await schedule(`session:${sessionId}:${i}`, groups[i][0].at, CHANNEL[types[0]], title, body,
      { types: types.join(','), sessionId: String(sessionId) });
  }
}

/** Session ended or cancelled (Step 6): remove every planned reminder of that session, snoozed ones too. */
export async function cancelSessionReminders(sessionId: number) {
  const planned = await notifee.getTriggerNotifications();
  const ids = planned
    .filter(p => p.notification.data?.sessionId === String(sessionId))
    .map(p => p.notification.id!)
    .filter(Boolean);
  if (ids.length) await notifee.cancelTriggerNotifications(ids);
}

/** Evening calculation (6:00 pm) or whenever the timetable changes. Sleep alerts ignore quiet hours. */
export async function scheduleSleepAlert(firstClassAt: Date | null, prefs: Preferences, now: Date = new Date()) {
  await notifee.cancelTriggerNotification('sleep:next');
  if (!prefs.sleepEnabled) return;
  const plan = computeSleepPlan(firstClassAt, {
    sleepHoursNeeded: prefs.sleepHoursNeeded, morningPrepMin: prefs.morningPrepMin,
    commuteMin: prefs.commuteMin, alertLeadMin: prefs.bedtimeAlertLeadMin,
  }, now);
  await schedule('sleep:next', effectiveAlertTime(plan, now), CHANNEL.sleep, 'Time to wind down',
    `Your bedtime is ${formatTime(plan.bedtimeAt)}.`,
    { types: 'sleep', ...(firstClassAt ? { firstClassAt: firstClassAt.toISOString() } : {}) });
}

const PRESS = { done: 'done', snooze: 'snoozed', skip: 'skipped' } as const;

/**
 * Register once at app start (index.js), passing api.addLog.
 * TODO (not built yet): mark a reminder "ignored" after 10 minutes without an answer (FR-HN-26),
 * re-plan the sleep alert after a phone restart (FR-HN-38) or time zone change (FR-HN-39),
 * and keep unsent logs in local storage when offline.
 */
export function registerActionHandler(addLog: (log: NewLog) => Promise<unknown>) {
  const handle = async ({ type, detail }: Event) => {
    const n = detail.notification;
    if (type !== EventType.ACTION_PRESS || !n) return;
    const response = PRESS[detail.pressAction?.id as keyof typeof PRESS];
    if (!response) return;
    const d = (n.data ?? {}) as Record<string, string>;
    const types = (d.types ?? '').split(',').filter(Boolean) as NewLog['alertType'][];
    const before = Number(d.snoozeCount ?? 0);
    const snoozeCount = response === 'snoozed' ? Math.min(before + 1, MAX_SNOOZES) : before;

    if (response === 'snoozed') {
      // The reminder comes back after 5 minutes. It keeps its original scheduledAt, so the server updates the same row.
      await schedule(`snooze:${d.scheduledAt}`, new Date(Date.now() + SNOOZE_MIN * 60_000),
        n.android?.channelId ?? CHANNEL.eye_rest, d.title ?? '', d.body ?? '', d, snoozeCount);
    }
    for (const t of types) { // a combined notification is saved as one row per type
      try {
        await addLog({
          alertType: t, scheduledAt: d.scheduledAt, sentAt: d.scheduledAt, response,
          responseAt: new Date().toISOString(), snoozeCount, isCombined: types.length > 1,
          ...(t !== 'sleep' && d.sessionId ? { sessionId: Number(d.sessionId) } : {}),
        });
      } catch { /* offline: TODO queue and retry */ }
    }
    if (n.id) await notifee.cancelNotification(n.id);
  };
  notifee.onBackgroundEvent(handle);
  notifee.onForegroundEvent(handle);
}
