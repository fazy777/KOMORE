import express, { RequestHandler } from 'express';
import { z } from 'zod';
import { DEFAULT_COMMUTE, DEFAULT_QUIET, LIMITS, MAX_SNOOZES } from '../../src/health/limits';

export interface Db { query(text: string, params?: unknown[]): Promise<{ rows: any[] }>; }
export interface Deps {
  db: Db;
  /** Step 1's login middleware. Must set res.locals.studentId (integer) or respond 401. */
  authenticate: RequestHandler;
}

// Times in the database are TIMESTAMP (no zone). We always store UTC and send back ISO strings ending in Z.
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'use HH:mm');
const intIn = (k: keyof typeof LIMITS) => z.number().int().min(LIMITS[k].min).max(LIMITS[k].max);
const ALERT_TYPES = ['eye_rest', 'stretch', 'water', 'sleep'] as const;

const prefsSchema = z.object({
  eyeRestEnabled: z.boolean(), eyeRestIntervalMin: intIn('eyeRestIntervalMin'),
  stretchEnabled: z.boolean(), stretchIntervalMin: intIn('stretchIntervalMin'),
  waterEnabled: z.boolean(), waterIntervalMin: intIn('waterIntervalMin'),
  sleepEnabled: z.boolean(),
  sleepHoursNeeded: z.number().min(LIMITS.sleepHoursNeeded.min).max(LIMITS.sleepHoursNeeded.max),
  morningPrepMin: intIn('morningPrepMin'),
  commuteMin: intIn('commuteMin'),
  bedtimeAlertLeadMin: intIn('bedtimeAlertLeadMin'),
  quietEnabled: z.boolean(), quietStart: hhmm, quietEnd: hhmm,
}).partial().strict();

// API field -> column (whitelists, so SQL is never built from user input)
const PREF_COLS: Record<string, string> = {
  sleepHoursNeeded: 'sleep_hours_needed', morningPrepMin: 'prep_time_minutes', commuteMin: 'commute_minutes',
  bedtimeAlertLeadMin: 'sleep_lead_minutes', quietEnabled: 'quiet_enabled', quietStart: 'quiet_start', quietEnd: 'quiet_end',
};
const ALERT_FIELDS: Record<string, [type: string, column: string]> = {
  eyeRestEnabled: ['eye_rest', 'is_enabled'], eyeRestIntervalMin: ['eye_rest', 'interval_minutes'],
  stretchEnabled: ['stretch', 'is_enabled'], stretchIntervalMin: ['stretch', 'interval_minutes'],
  waterEnabled: ['water', 'is_enabled'], waterIntervalMin: ['water', 'interval_minutes'],
  sleepEnabled: ['sleep', 'is_enabled'],
};

const hm = (v: unknown) => (v == null ? null : String(v).slice(0, 5));

function toPrefs(p: any, alerts: any[]) {
  const a = (t: string) => alerts.find(x => x.alert_type === t) ?? {};
  return {
    eyeRestEnabled: a('eye_rest').is_enabled, eyeRestIntervalMin: a('eye_rest').interval_minutes,
    stretchEnabled: a('stretch').is_enabled, stretchIntervalMin: a('stretch').interval_minutes,
    waterEnabled: a('water').is_enabled, waterIntervalMin: a('water').interval_minutes,
    sleepEnabled: a('sleep').is_enabled,
    sleepHoursNeeded: Number(p.sleep_hours_needed), morningPrepMin: p.prep_time_minutes,
    commuteMin: p.commute_minutes, bedtimeAlertLeadMin: p.sleep_lead_minutes,
    quietEnabled: p.quiet_enabled, quietStart: hm(p.quiet_start), quietEnd: hm(p.quiet_end),
  };
}

const logSchema = z.object({
  alertType: z.enum(ALERT_TYPES),
  scheduledAt: z.string().datetime(),
  sentAt: z.string().datetime(),
  response: z.enum(['done', 'snoozed', 'skipped', 'ignored']).optional(),
  responseAt: z.string().datetime().optional(),
  snoozeCount: z.number().int().min(0).max(MAX_SNOOZES).default(0),
  isCombined: z.boolean().default(false),
  sessionId: z.number().int().positive().optional(),   // empty for sleep reminders
}).refine(d => d.alertType !== 'sleep' || d.sessionId === undefined, { message: 'sleep reminders have no focus session' });

export function createApp({ db, authenticate }: Deps) {
  const app = express();
  app.use(express.json());
  const r = express.Router();
  r.use(authenticate);

  /** FR-HN-03: the student's default settings and four alert rows are created on first use. */
  async function ensureDefaults(sid: number) {
    await db.query(
      `INSERT INTO notification_preference (student_id, commute_minutes)
       SELECT student_id, CASE WHEN lower(coalesce(student_type, '')) LIKE 'hostel%' THEN $2::int ELSE $3::int END
       FROM student WHERE student_id = $1::int
       ON CONFLICT (student_id) DO NOTHING`,
      [sid, DEFAULT_COMMUTE.hostel, DEFAULT_COMMUTE.dayScholar],
    );
    await db.query(
      `INSERT INTO health_alert (student_id, alert_type, interval_minutes)
       SELECT s.student_id, v.t, v.i
       FROM student s, (VALUES ('eye_rest', $2::int), ('stretch', $3::int), ('water', $4::int), ('sleep', NULL::int)) AS v(t, i)
       WHERE s.student_id = $1::int
       ON CONFLICT (student_id, alert_type) DO NOTHING`,
      [sid, LIMITS.eyeRestIntervalMin.default, LIMITS.stretchIntervalMin.default, LIMITS.waterIntervalMin.default],
    );
  }
  async function readPrefs(sid: number) {
    const p = await db.query('SELECT * FROM notification_preference WHERE student_id = $1', [sid]);
    if (!p.rows[0]) return null;
    const a = await db.query('SELECT alert_type, is_enabled, interval_minutes FROM health_alert WHERE student_id = $1', [sid]);
    return toPrefs(p.rows[0], a.rows);
  }

  r.get('/preferences', async (_req, res, next) => {
    try {
      const sid = res.locals.studentId;
      await ensureDefaults(sid);
      const prefs = await readPrefs(sid);
      if (!prefs) return res.status(404).json({ error: 'student not found' });
      res.json(prefs);
    } catch (e) { next(e); }
  });

  r.put('/preferences', async (req, res, next) => {
    const parsed = prefsSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues });
    const entries = Object.entries(parsed.data);
    if (!entries.length) return res.status(400).json({ error: 'nothing to update' });
    try {
      const sid = res.locals.studentId;
      await ensureDefaults(sid);

      const prefEntries = entries.filter(([k]) => k in PREF_COLS);
      if (prefEntries.length) {
        const sets = prefEntries.map(([k], i) => `${PREF_COLS[k]} = $${i + 2}`);
        // Turning quiet hours on without times: use 11:00 pm to 6:00 am (the table needs both times).
        if (parsed.data.quietEnabled === true) {
          if (parsed.data.quietStart === undefined) sets.push(`quiet_start = COALESCE(quiet_start, '${DEFAULT_QUIET.start}'::time)`);
          if (parsed.data.quietEnd === undefined) sets.push(`quiet_end = COALESCE(quiet_end, '${DEFAULT_QUIET.end}'::time)`);
        }
        await db.query(
          `UPDATE notification_preference SET ${sets.join(', ')}, updated_at = now() WHERE student_id = $1`,
          [sid, ...prefEntries.map(([, v]) => v)],
        );
      }

      const byType: Record<string, [string, unknown][]> = {};
      for (const [k, v] of entries) {
        const f = ALERT_FIELDS[k];
        if (f) (byType[f[0]] ??= []).push([f[1], v]);
      }
      for (const [type, cols] of Object.entries(byType)) {
        const sets = cols.map(([c], i) => `${c} = $${i + 3}`).join(', ');
        await db.query(
          `UPDATE health_alert SET ${sets}, updated_at = now() WHERE student_id = $1 AND alert_type = $2`,
          [sid, type, ...cols.map(([, v]) => v)],
        );
      }
      res.json(await readPrefs(sid));
    } catch (e) { next(e); }
  });

  // The phone reports what happened to one reminder. Sending it again (snooze, then Done) updates the same row.
  r.post('/logs', async (req, res, next) => {
    const p = logSchema.safeParse(req.body);
    if (!p.success) return res.status(400).json({ error: p.error.issues });
    const d = p.data;
    try {
      const sid = res.locals.studentId;
      await ensureDefaults(sid);
      const { rows } = await db.query(
        `INSERT INTO reminder_log (alert_id, session_id, scheduled_at, sent_at, response, response_at, snooze_count, is_combined)
         SELECT a.alert_id, $3::int, ($4::timestamptz AT TIME ZONE 'UTC'), ($5::timestamptz AT TIME ZONE 'UTC'), $6::text,
                CASE WHEN $6::text IS NULL THEN NULL ELSE (COALESCE($7::timestamptz, now()) AT TIME ZONE 'UTC') END,
                $8::int, $9::boolean
         FROM health_alert a WHERE a.student_id = $1::int AND a.alert_type = $2::text
         ON CONFLICT (alert_id, scheduled_at) DO UPDATE SET
           response = EXCLUDED.response, response_at = EXCLUDED.response_at,
           snooze_count = GREATEST(reminder_log.snooze_count, EXCLUDED.snooze_count), is_combined = EXCLUDED.is_combined
         RETURNING log_id AS id, response`,
        [sid, d.alertType, d.sessionId ?? null, d.scheduledAt, d.sentAt, d.response ?? null,
         d.responseAt ?? null, d.snoozeCount, d.isCombined],
      );
      if (!rows[0]) return res.status(404).json({ error: 'student not found' });
      res.status(201).json(rows[0]);
    } catch (e) { next(e); }
  });

  r.get('/logs', async (req, res, next) => {
    const q = z.object({
      type: z.enum(ALERT_TYPES).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }).safeParse(req.query);
    if (!q.success) return res.status(400).json({ error: q.error.issues });
    try {
      const { rows } = await db.query(
        `SELECT l.log_id AS id, a.alert_type AS "alertType", l.response,
                to_char(l.sent_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "sentAt",
                to_char(l.response_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "responseAt",
                l.snooze_count AS "snoozeCount"
         FROM reminder_log l JOIN health_alert a ON a.alert_id = l.alert_id
         WHERE a.student_id = $1 AND ($2::text IS NULL OR a.alert_type = $2::text)
         ORDER BY l.sent_at DESC LIMIT $3`,
        [res.locals.studentId, q.data.type ?? null, q.data.limit],
      );
      res.json(rows);
    } catch (e) { next(e); }
  });

  // FR-HN-30/31: this week (Monday on), "done" out of all reminders shown, per type.
  r.get('/summary', async (_req, res, next) => {
    try {
      const { rows } = await db.query(
        `SELECT a.alert_type AS "alertType", (count(*) FILTER (WHERE l.response = 'done'))::int AS done, count(*)::int AS total
         FROM reminder_log l JOIN health_alert a ON a.alert_id = l.alert_id
         WHERE a.student_id = $1 AND l.sent_at >= date_trunc('week', now() AT TIME ZONE 'UTC')
         GROUP BY a.alert_type`,
        [res.locals.studentId],
      );
      res.json(rows);
    } catch (e) { next(e); }
  });

  app.use('/api/health', r);
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err?.code === '23503') return res.status(422).json({ error: 'unknown focus session' }); // FK violation
    console.error(err);
    res.status(500).json({ error: 'server error' });
  });
  return app;
}
