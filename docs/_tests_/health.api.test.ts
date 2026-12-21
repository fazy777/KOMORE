import request from 'supertest';
import { createApp } from '../server/src/app';

// A fake database: each query gets the next scripted answer, and every query is recorded.
const calls: { text: string; params?: unknown[] }[] = [];
let queue: any[][] = [];
const db = { query: async (text: string, params?: unknown[]) => { calls.push({ text, params }); return { rows: queue.shift() ?? [] }; } };
const authenticate = (req: any, res: any, next: any) =>
  req.headers.authorization === 'Bearer ok' ? ((res.locals.studentId = 7), next()) : res.status(401).json({ error: 'unauthorized' });
const app = createApp({ db, authenticate });
const auth = { Authorization: 'Bearer ok' };

const prefRow = { sleep_hours_needed: '8.0', prep_time_minutes: 60, commute_minutes: 45, sleep_lead_minutes: 30,
  quiet_enabled: false, quiet_start: null, quiet_end: null };
const alertRows = [
  { alert_type: 'eye_rest', is_enabled: true, interval_minutes: 20 },
  { alert_type: 'stretch', is_enabled: true, interval_minutes: 45 },
  { alert_type: 'water', is_enabled: true, interval_minutes: 45 },
  { alert_type: 'sleep', is_enabled: true, interval_minutes: null },
];

beforeEach(() => { calls.length = 0; queue = []; });

test('401 without a token', async () => {
  await request(app).get('/api/health/preferences').expect(401);
});

test('GET preferences creates defaults, then returns the flat settings', async () => {
  queue = [[], [], [prefRow], alertRows];
  const res = await request(app).get('/api/health/preferences').set(auth).expect(200);
  expect(calls[0].text).toContain('INSERT INTO notification_preference');
  expect(calls[1].text).toContain('INSERT INTO health_alert');
  expect(res.body).toMatchObject({ eyeRestIntervalMin: 20, stretchIntervalMin: 45, waterIntervalMin: 45,
    sleepHoursNeeded: 8, morningPrepMin: 60, commuteMin: 45, bedtimeAlertLeadMin: 30, quietEnabled: false, quietStart: null });
});

test('GET preferences: 404 when the student does not exist', async () => {
  queue = [[], [], []];
  await request(app).get('/api/health/preferences').set(auth).expect(404);
});

test('PUT rejects values outside the allowed ranges and unknown fields', async () => {
  const put = (b: object) => request(app).put('/api/health/preferences').set(auth).send(b);
  await put({ waterIntervalMin: 2 }).expect(400);       // water 30 to 90
  await put({ waterIntervalMin: 120 }).expect(400);
  await put({ eyeRestIntervalMin: 10 }).expect(400);    // eye-rest 15 to 60
  await put({ sleepHoursNeeded: 11 }).expect(400);      // 5 to 10
  await put({ morningPrepMin: 5 }).expect(400);         // 15 to 120
  await put({ bedtimeAlertLeadMin: 90 }).expect(400);   // 10 to 60
  await put({ hack: 'x' }).expect(400);
  expect(calls).toHaveLength(0);
});

test('PUT a water interval updates only that health_alert row', async () => {
  queue = [[], [], [], [prefRow], alertRows];
  await request(app).put('/api/health/preferences').set(auth).send({ waterIntervalMin: 30 }).expect(200);
  const upd = calls.find(c => c.text.startsWith('UPDATE health_alert'))!;
  expect(upd.text).toContain('interval_minutes = $3');
  expect(upd.params).toEqual([7, 'water', 30]);
  expect(calls.some(c => c.text.startsWith('UPDATE notification_preference'))).toBe(false);
});

test('PUT sleep details update notification_preference with the right columns', async () => {
  queue = [[], [], [], [prefRow], alertRows];
  await request(app).put('/api/health/preferences').set(auth).send({ morningPrepMin: 45, commuteMin: 15 }).expect(200);
  const upd = calls.find(c => c.text.startsWith('UPDATE notification_preference'))!;
  expect(upd.text).toContain('prep_time_minutes = $2');
  expect(upd.text).toContain('commute_minutes = $3');
  expect(upd.params).toEqual([7, 45, 15]);
});

test('PUT quiet hours on without times falls back to 11 pm to 6 am', async () => {
  queue = [[], [], [], [prefRow], alertRows];
  await request(app).put('/api/health/preferences').set(auth).send({ quietEnabled: true }).expect(200);
  const upd = calls.find(c => c.text.startsWith('UPDATE notification_preference'))!;
  expect(upd.text).toContain("quiet_start = COALESCE(quiet_start, '23:00'::time)");
  expect(upd.text).toContain("quiet_end = COALESCE(quiet_end, '06:00'::time)");
});

const log = { alertType: 'water', scheduledAt: '2026-12-01T10:00:00.000Z', sentAt: '2026-12-01T10:00:00.000Z', response: 'done' };

test('POST logs validates the body (snooze count 0 to 2, no session on sleep)', async () => {
  const post = (b: object) => request(app).post('/api/health/logs').set(auth).send(b);
  await post({ ...log, snoozeCount: 3 }).expect(400);
  await post({ ...log, response: 'later' }).expect(400);
  await post({ ...log, alertType: 'sleep', sessionId: 5 }).expect(400);
  await post({ alertType: 'water' }).expect(400);
  expect(calls).toHaveLength(0);
});

test('POST logs saves one row per reminder and uses the student from the token', async () => {
  queue = [[], [], [{ id: 12, response: 'done' }]];
  const res = await request(app).post('/api/health/logs').set(auth)
    .send({ ...log, sessionId: 31, isCombined: true }).expect(201);
  expect(res.body).toEqual({ id: 12, response: 'done' });
  const ins = calls[2];
  expect(ins.text).toContain('ON CONFLICT (alert_id, scheduled_at) DO UPDATE');
  expect(ins.params).toEqual([7, 'water', 31, log.scheduledAt, log.sentAt, 'done', null, 0, true]);
});

test('POST logs without a response (reminder shown, not answered yet)', async () => {
  queue = [[], [], [{ id: 13, response: null }]];
  const { response, ...noAnswer } = log;
  await request(app).post('/api/health/logs').set(auth).send(noAnswer).expect(201);
  expect(calls[2].params).toEqual([7, 'water', null, log.scheduledAt, log.sentAt, null, null, 0, false]);
});

test('GET logs validates type and limit', async () => {
  await request(app).get('/api/health/logs?type=coffee').set(auth).expect(400);
  await request(app).get('/api/health/logs?limit=500').set(auth).expect(400);
  await request(app).get('/api/health/logs?type=water&limit=10').set(auth).expect(200);
  expect(calls[0].params).toEqual([7, 'water', 10]);
});

test('GET summary returns done and total per type', async () => {
  queue = [[{ alertType: 'water', done: 9, total: 14 }]];
  const res = await request(app).get('/api/health/summary').set(auth).expect(200);
  expect(res.body).toEqual([{ alertType: 'water', done: 9, total: 14 }]);
});
