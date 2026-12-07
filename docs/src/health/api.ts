import { AlertType, ReminderStatus } from './format';

/** Flat settings object. The server maps it onto notification_preference + the four health_alert rows. */
export interface Preferences {
  eyeRestEnabled: boolean; eyeRestIntervalMin: number;
  stretchEnabled: boolean; stretchIntervalMin: number;
  waterEnabled: boolean; waterIntervalMin: number;
  sleepEnabled: boolean; sleepHoursNeeded: number;
  morningPrepMin: number; commuteMin: number; bedtimeAlertLeadMin: number;
  quietEnabled: boolean; quietStart: string | null; quietEnd: string | null; // "HH:mm"
}
export interface LogEntry {
  id: number; alertType: AlertType; response: ReminderStatus | null; // null = shown, not answered yet
  sentAt: string; responseAt: string | null; snoozeCount: number;
}
export interface SummaryRow { alertType: AlertType; done: number; total: number }
export interface NewLog {
  alertType: AlertType; scheduledAt: string; sentAt: string;
  response?: ReminderStatus; responseAt?: string; snoozeCount?: number; isCombined?: boolean;
  sessionId?: number; // focus_session.session_id; leave out for sleep reminders
}

/** Talks to server/src/app.ts. getToken comes from Step 1 (login). */
export function createHealthApi(baseUrl: string, getToken: () => Promise<string | null>) {
  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await getToken();
    const res = await fetch(`${baseUrl}/api/health${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    return res.json() as Promise<T>;
  }
  return {
    getPreferences: () => call<Preferences>('/preferences'),
    updatePreferences: (patch: Partial<Preferences>) =>
      call<Preferences>('/preferences', { method: 'PUT', body: JSON.stringify(patch) }),
    addLog: (log: NewLog) => call<{ id: number }>('/logs', { method: 'POST', body: JSON.stringify(log) }),
    getLogs: (type?: AlertType, limit = 50) =>
      call<LogEntry[]>(`/logs?limit=${limit}${type ? `&type=${type}` : ''}`),
    getSummary: () => call<SummaryRow[]>('/summary'),
  };
}
export type HealthApi = ReturnType<typeof createHealthApi>;
