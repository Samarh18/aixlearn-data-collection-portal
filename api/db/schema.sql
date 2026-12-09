-- AIxLearn database (PostgreSQL 16).
-- Deleting is real deletion: rows go at once (cascades), and files are queued in blob_deletions.
-- Nothing is "soft deleted", so the dashboard and exports can never include withdrawn data.

CREATE TABLE rounds (
  id      text PRIMARY KEY,
  name    jsonb NOT NULL,                       -- {"en":..,"he":..,"ar":..}
  opens   date NOT NULL,
  closes  date NOT NULL CHECK (closes >= opens),
  is_open boolean NOT NULL DEFAULT false
);

CREATE TABLE courses (
  num     text PRIMARY KEY CHECK (num ~ '^[0-9]{5,8}$'),
  name_en text NOT NULL,
  name_he text NOT NULL,
  target  boolean NOT NULL DEFAULT false
);

CREATE TABLE questions (
  id       text PRIMARY KEY,
  scope    text NOT NULL CHECK (scope IN ('Profile','Each upload','Survey')),
  type     text NOT NULL CHECK (type IN ('choice','multi','text','number','course','note')),
  text     jsonb NOT NULL,
  options  jsonb NOT NULL DEFAULT '[]',
  core     boolean NOT NULL DEFAULT false,
  required boolean NOT NULL DEFAULT true,
  retired  boolean NOT NULL DEFAULT false,
  position integer NOT NULL,
  CHECK (NOT (core AND retired))
);

CREATE TABLE researchers (
  email text PRIMARY KEY CHECK (email = lower(email))
);

CREATE TABLE participants (
  id           bigint GENERATED ALWAYS AS IDENTITY (START WITH 1001) PRIMARY KEY,
  email        text NOT NULL UNIQUE CHECK (email = lower(email)),
  code         text NOT NULL UNIQUE CHECK (code ~ '^P_[0-9a-f]{64}$'),   -- research code, see lib/secrets.ts
  joined_round text REFERENCES rounds,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- Identity is kept apart from research data.
CREATE TABLE identities (
  participant_id bigint PRIMARY KEY REFERENCES participants ON DELETE CASCADE,
  first_name     text NOT NULL,
  last_name      text NOT NULL,
  id_number_enc  bytea NOT NULL,                -- encrypted by the API; the key lives in Key Vault
  backup_email   text
);

CREATE TABLE profiles (
  participant_id         bigint PRIMARY KEY REFERENCES participants ON DELETE CASCADE,
  year                   text NOT NULL,
  year_other             text CHECK (char_length(year_other) <= 40),
  faculty                text NOT NULL,
  faculty_other          text CHECK (char_length(faculty_other) <= 40),
  gpa                    numeric(5,2) NOT NULL CHECK (gpa BETWEEN 0 AND 100),
  previous_participation text NOT NULL,
  custom                 jsonb NOT NULL DEFAULT '{}'
);

CREATE TABLE consents (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  participant_id bigint NOT NULL REFERENCES participants ON DELETE CASCADE,
  version        text NOT NULL,                 -- which approved consent text
  language       text NOT NULL CHECK (language IN ('he','ar','en')),
  participate    boolean NOT NULL,
  grades         boolean NOT NULL,
  recontact      boolean NOT NULL,
  given_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE submissions (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  participant_id    bigint NOT NULL REFERENCES participants ON DELETE CASCADE,
  round_id          text NOT NULL REFERENCES rounds,
  course_num        text REFERENCES courses,
  course_other      text CHECK (char_length(course_other) BETWEEN 1 AND 40),
  tool              text NOT NULL,
  tool_other        text CHECK (char_length(tool_other) <= 40),
  purpose           text NOT NULL CHECK (purpose IN ('Exam prep','Assignment')),
  moed              text CHECK (moed IN ('Moed A','Moed B')),
  moed_reason       text,
  moed_reason_other text CHECK (char_length(moed_reason_other) <= 40),
  joint             boolean,
  custom            jsonb NOT NULL DEFAULT '{}',
  turns             integer NOT NULL CHECK (turns > 0),
  -- What the file checker found, for the researchers' analysis.
  format            text CHECK (format IN ('A','B')),
  student_turns     integer NOT NULL DEFAULT 0,
  model_turns       integer NOT NULL DEFAULT 0,
  student_words     integer NOT NULL DEFAULT 0,
  model_words       integer NOT NULL DEFAULT 0,
  student_labels    text[] NOT NULL DEFAULT '{}',
  model_labels      text[] NOT NULL DEFAULT '{}',
  warnings          text[] NOT NULL DEFAULT '{}',
  text_sha256       bytea NOT NULL UNIQUE,      -- one conversation, once, across all students
  blob_path         text NOT NULL UNIQUE,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CHECK ((course_num IS NULL) <> (course_other IS NULL)),
  CHECK ((purpose = 'Exam prep') = (moed IS NOT NULL)),
  CHECK ((purpose = 'Assignment') = (joint IS NOT NULL))
);
CREATE INDEX ON submissions (participant_id);

CREATE TABLE assignment_files (
  submission_id bigint PRIMARY KEY REFERENCES submissions ON DELETE CASCADE,
  sha256        bytea NOT NULL,
  text_sha256   bytea,                          -- only when the PDF has enough readable text
  blob_path     text NOT NULL UNIQUE
);

CREATE TABLE partners (
  submission_id bigint NOT NULL REFERENCES submissions ON DELETE CASCADE,
  email         text NOT NULL CHECK (email = lower(email)),
  PRIMARY KEY (submission_id, email)
);
CREATE INDEX ON partners (email);

CREATE TABLE sign_in_codes (
  email      text PRIMARY KEY CHECK (email = lower(email)),
  code_hash  bytea NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts   integer NOT NULL DEFAULT 0,
  sent_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token_hash bytea PRIMARY KEY,
  email      text NOT NULL,
  role       text NOT NULL CHECK (role IN ('student','researcher')),
  expires_at timestamptz NOT NULL
);

-- Sign-in attempt counters. The key is a keyed hash, never a readable address.
CREATE TABLE rate_limits (
  key          bytea PRIMARY KEY,
  window_start timestamptz NOT NULL,
  hits         integer NOT NULL
);

-- The adjustable file-check limits. Always exactly one row.
CREATE TABLE check_settings (
  one_row           boolean PRIMARY KEY DEFAULT true CHECK (one_row),
  min_student_turns integer NOT NULL CHECK (min_student_turns BETWEEN 0 AND 50),
  min_model_turns   integer NOT NULL CHECK (min_model_turns BETWEEN 0 AND 50),
  updated_by        text,
  updated_at        timestamptz NOT NULL DEFAULT now()
);
INSERT INTO check_settings (min_student_turns, min_model_turns) VALUES (2, 1);

CREATE TABLE draws (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  round_id   text NOT NULL REFERENCES rounds,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE draw_winners (
  draw_id        bigint NOT NULL REFERENCES draws ON DELETE CASCADE,
  participant_id bigint REFERENCES participants ON DELETE SET NULL
);

-- Never put names or emails of participants in here: it survives withdrawal.
CREATE TABLE audit_log (
  id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at     timestamptz NOT NULL DEFAULT now(),
  actor  text NOT NULL,
  action text NOT NULL,
  target text
);

-- Files waiting to be removed from storage after their rows were deleted.
CREATE TABLE blob_deletions (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  blob_path text NOT NULL,
  queued_at timestamptz NOT NULL DEFAULT now(),
  -- Uploads in progress are listed with a later time, so a crash can't leave a file behind.
  not_before timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION queue_blob_deletion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO blob_deletions (blob_path) VALUES (OLD.blob_path);
  RETURN OLD;
END $$;
CREATE TRIGGER submissions_blob AFTER DELETE ON submissions
  FOR EACH ROW EXECUTE FUNCTION queue_blob_deletion();
CREATE TRIGGER assignment_files_blob AFTER DELETE ON assignment_files
  FOR EACH ROW EXECUTE FUNCTION queue_blob_deletion();

-- Tickets are always calculated: one per conversation + one per different assignment file per student.
CREATE VIEW participant_tickets AS
SELECT p.id AS participant_id,
       (count(s.id) + count(DISTINCT coalesce(a.text_sha256, a.sha256)))::integer AS tickets
FROM participants p
LEFT JOIN submissions s ON s.participant_id = p.id
LEFT JOIN assignment_files a ON a.submission_id = s.id
GROUP BY p.id;

-- One row per self-check run: every stored file is read again and compared with what was saved at upload.
CREATE TABLE health_checks (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ran_at        timestamptz NOT NULL DEFAULT now(),
  trigger       text NOT NULL CHECK (trigger IN ('daily','manual')),
  files_total   integer NOT NULL,
  files_checked integer NOT NULL,
  problem_count integer NOT NULL,
  problems      jsonb NOT NULL DEFAULT '[]',   -- the first 200: [{sid, issue}]
  orphan_files  integer,                       -- files in storage that no record points to (only counted on a full run)
  seconds       numeric(8,1) NOT NULL
);

-- The general questionnaire's answers, one row per student (the questions live in `questions`, scope 'Survey').
-- Multiple-choice answers are lists. Deleted with the student.
CREATE TABLE surveys (
  participant_id bigint PRIMARY KEY REFERENCES participants ON DELETE CASCADE,
  answers        jsonb NOT NULL DEFAULT '{}',
  updated_at     timestamptz NOT NULL DEFAULT now()
);
