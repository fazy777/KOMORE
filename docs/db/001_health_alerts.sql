-- Komore Step 9: Health Reminders. Exactly the SQL from database-tables.md section 7,
-- plus ONE addition at the bottom (unique index) so a snooze and the final answer to the
-- same reminder update one row instead of making two.
-- Needs the tables student, class_schedule and focus_session (other features) to exist first.

CREATE TABLE notification_preference (
    pref_id            SERIAL PRIMARY KEY,
    student_id         INTEGER NOT NULL UNIQUE REFERENCES student(student_id) ON DELETE CASCADE,
    sleep_hours_needed NUMERIC(3,1) NOT NULL DEFAULT 8.0 CHECK (sleep_hours_needed BETWEEN 5 AND 10),
    prep_time_minutes  INTEGER NOT NULL DEFAULT 60 CHECK (prep_time_minutes BETWEEN 15 AND 120),
    commute_minutes    INTEGER NOT NULL CHECK (commute_minutes BETWEEN 0 AND 120),
    sleep_lead_minutes INTEGER NOT NULL DEFAULT 30 CHECK (sleep_lead_minutes BETWEEN 10 AND 60),
    quiet_enabled      BOOLEAN NOT NULL DEFAULT FALSE,
    quiet_start        TIME,
    quiet_end          TIME,
    updated_at         TIMESTAMP NOT NULL DEFAULT NOW(),
    CHECK (quiet_enabled = FALSE OR (quiet_start IS NOT NULL AND quiet_end IS NOT NULL))
);

CREATE TABLE health_alert (
    alert_id          SERIAL PRIMARY KEY,
    student_id        INTEGER NOT NULL REFERENCES student(student_id) ON DELETE CASCADE,
    alert_type        TEXT NOT NULL CHECK (alert_type IN ('eye_rest', 'stretch', 'water', 'sleep')),
    is_enabled        BOOLEAN NOT NULL DEFAULT TRUE,
    interval_minutes  INTEGER,
    next_trigger_at   TIMESTAMP,
    next_bedtime      TIMESTAMP,
    based_on_class_id INTEGER REFERENCES class_schedule(class_id) ON DELETE SET NULL,
    updated_at        TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (student_id, alert_type),
    CHECK (
        (alert_type = 'eye_rest' AND interval_minutes BETWEEN 15 AND 60) OR
        (alert_type IN ('stretch', 'water') AND interval_minutes BETWEEN 30 AND 90) OR
        (alert_type = 'sleep' AND interval_minutes IS NULL)
    )
);

CREATE TABLE reminder_log (
    log_id       SERIAL PRIMARY KEY,
    alert_id     INTEGER NOT NULL REFERENCES health_alert(alert_id) ON DELETE CASCADE,
    session_id   INTEGER REFERENCES focus_session(session_id) ON DELETE SET NULL,
    scheduled_at TIMESTAMP NOT NULL,
    sent_at      TIMESTAMP NOT NULL,
    response     TEXT CHECK (response IN ('done', 'snoozed', 'skipped', 'ignored')),
    response_at  TIMESTAMP,
    snooze_count INTEGER NOT NULL DEFAULT 0 CHECK (snooze_count BETWEEN 0 AND 2),
    is_combined  BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_reminder_log_alert_sent ON reminder_log (alert_id, sent_at DESC);

-- ADDITION (not in database-tables.md yet): one row per reminder, so the API can update it.
CREATE UNIQUE INDEX uq_reminder_log_alert_scheduled ON reminder_log (alert_id, scheduled_at);
