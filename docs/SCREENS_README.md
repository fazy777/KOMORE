# Komore Step 9: Health Reminders

Built to follow `database-tables.md`, `Komore_Health_ERD.pdf`, `reminder-rules.md` and `design-system.md`.

## Database (run in this order, on your LOCAL test database)
1. `db/000_reset_old_test_schema.sql`  (only if you ran the first version of the tables)
2. `db/000_test_stubs.sql`             (temporary student, class_schedule, focus_session; returns your test student_id)
3. `db/001_health_alerts.sql`          (the three real tables; copied from database-tables.md section 7)

One addition not in database-tables.md yet: `uq_reminder_log_alert_scheduled` (unique alert_id + scheduled_at),
so a snooze and the final answer update one row. Add this line to section 7 of database-tables.md.

## API (server/src)  student_id comes from the login token (`sub`)
GET/PUT /api/health/preferences, POST/GET /api/health/logs, GET /api/health/summary.
Ranges are the ones in reminder-rules.md (see src/health/limits.ts).

## Screens (src/screens) and notifications
| Wireframe | File |
|---|---|
| 1 Reminder Settings | ReminderSettingsScreen.tsx |
| 2 Reminder Notifications | src/health/notifications.ts (drawn by the phone) |
| 3 Sleep Alert | SleepAlertScreen.tsx |
| 4 Reminder History | ReminderHistoryScreen.tsx |
| 5 Health Home | HealthHomeScreen.tsx |
Colours, sizes and spacing: src/theme.ts (exact values from design-system.md).

## Not done / not verified
- Jest and the database were NOT run by me (no installs, no PostgreSQL here). The pure logic (sleep formula,
  reminder times, quiet hours, 2-minute and 5-minute rules) WAS run and passes. Run `npm test` yourself.
- Screens were never run on a phone or emulator.
- design-document says reminders must work offline from a local phone database (NFR-HN-02). This code scheduling
  is local, but settings and logs go through the server. A local database is not built.
- TODO: "ignored" after 10 minutes (FR-HN-26); re-plan sleep alert after restart / time zone change (FR-HN-38/39);
  background-run tip (FR-HN-40); retry of unsent logs; real icons; the exact switch outline from design-system.md.
- student_type values assumed to start with "hostel" for hostel students; change in server/src/app.ts if different.
