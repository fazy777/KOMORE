-- Temporary stand-ins for tables owned by other teammates (student, class_schedule, focus_session).
-- Names and key columns follow Komore_Health_ERD.pdf. For LOCAL TESTING ONLY: in the real
-- project these come from the Step 1, 3 and 6 owners, so do NOT commit a database that uses these.
CREATE TABLE IF NOT EXISTS student (
    student_id   SERIAL PRIMARY KEY,
    name         TEXT,
    student_type TEXT            -- 'day scholar' or 'hostel'
);
CREATE TABLE IF NOT EXISTS class_schedule (
    class_id   SERIAL PRIMARY KEY,
    student_id INTEGER REFERENCES student(student_id) ON DELETE CASCADE,
    day        TEXT,
    start_time TIME
);
CREATE TABLE IF NOT EXISTS focus_session (
    session_id SERIAL PRIMARY KEY,
    task_id    INTEGER,
    start_time TIMESTAMP,
    end_time   TIMESTAMP
);
-- One test student. The returned student_id is what you put in the test token.
INSERT INTO student (name, student_type) VALUES ('Test Student', 'day scholar') RETURNING student_id;
