import {GoogleSignin} from '@react-native-google-signin/google-signin';
import {GOOGLE_CALENDAR_SCOPE, GOOGLE_WEB_CLIENT_ID, isGoogleCalendarConfigured} from '../../../../../src/config/googleCalendar';
import {supabase} from '../../../../../src/config/supabase';
import {classRepository} from '../../storage/scheduleRepositories';
import {newId} from '../../services/ids';
import {ClassItem} from '../../types/schedule';

type CalendarEvent = {
  id: string;
  status?: string;
  summary?: string;
  location?: string;
  start?: {dateTime?: string; date?: string};
  end?: {dateTime?: string; date?: string};
};

let configured = false;
function configureGoogleSignIn(): void {
  if (!isGoogleCalendarConfigured()) {
    throw new Error('Add the Android and Web client IDs to src/config/googleCalendar.ts first.');
  }
  if (configured) return;
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    offlineAccess: true,
    forceCodeForRefreshToken: true,
    scopes: [GOOGLE_CALENDAR_SCOPE],
  });
  configured = true;
}

export async function connectGoogleCalendar(): Promise<void> {
  configureGoogleSignIn();
  await GoogleSignin.hasPlayServices({showPlayServicesUpdateDialog: true});
  const response = await GoogleSignin.signIn();
  if (response.type !== 'success') throw new Error('Google sign-in was cancelled.');
  const serverAuthCode = response.data.serverAuthCode;
  if (!serverAuthCode) throw new Error('Google did not return an authorization code. Try connecting again.');
  const {data, error} = await supabase.functions.invoke('connect-google-calendar', {
    body: {serverAuthCode},
  });
  if (error) throw new Error(error.message || 'Could not securely connect Google Calendar.');
  if (!data?.connected) throw new Error(data?.error || 'Google Calendar connection was not confirmed.');
}

function mapEvent(event: CalendarEvent): Omit<ClassItem, 'id' | 'createdAt' | 'source' | 'googleEventId'> | null {
  if (!event.id || event.status === 'cancelled' || !event.start?.dateTime || !event.end?.dateTime) return null;
  const startValue = event.start.dateTime;
  const endValue = event.end.dateTime;
  const date = startValue.slice(0, 10);
  const startTime = startValue.slice(11, 16);
  const endTime = endValue.slice(11, 16);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || endValue.slice(0, 10) !== date ||
      !/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime) || endTime <= startTime) return null;
  return {
    title: event.summary?.trim() || 'Untitled event',
    kind: 'class',
    dayOfWeek: null,
    specificDate: date,
    startTime,
    endTime,
    location: event.location?.trim() || null,
  };
}

export async function syncGoogleCalendar(): Promise<{added: number; updated: number; skipped: number}> {
  const {data, error} = await supabase.functions.invoke('sync-google-calendar', {body: {}});
  if (error) throw new Error(error.message || 'Could not sync Google Calendar.');
  if (!Array.isArray(data?.events)) throw new Error(data?.error || 'Google Calendar returned no event list.');
  const existing = await classRepository.list();
  let added = 0;
  let updated = 0;
  let skipped = 0;
  const next = [...existing];
  for (const event of data.events as CalendarEvent[]) {
    const mapped = mapEvent(event);
    if (!mapped) {
      skipped += 1;
      continue;
    }
    const index = next.findIndex(item => item.source === 'google_calendar' && item.googleEventId === event.id);
    if (index >= 0) {
      next[index] = {...next[index], ...mapped};
      updated += 1;
    } else {
      next.push({
        ...mapped,
        id: newId('class'),
        source: 'google_calendar',
        googleEventId: event.id,
        createdAt: new Date().toISOString(),
      });
      added += 1;
    }
  }
  await classRepository.saveAll(next);
  return {added, updated, skipped};
}
