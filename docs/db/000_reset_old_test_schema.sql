-- ONLY for your own LOCAL test database. Removes the first version of the tables
-- (uuid / users / user_notification_preferences ...) so the team's design can be created.
-- Never run this on a shared or team database.
DROP VIEW  IF EXISTS weekly_reminder_summary;
DROP TABLE IF EXISTS reminder_logs, health_alerts, user_notification_preferences CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TYPE  IF EXISTS alert_type, alert_source, reminder_status;
