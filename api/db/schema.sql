-- AIxLearn database (PostgreSQL 16).
-- Deleting is real deletion: rows go at once (cascades), and files are queued in blob_deletions.
-- Nothing is "soft deleted", so the dashboard and exports can never include withdrawn data.

CREATE TABLE rounds (
  id      text PRIMARY KEY,
  name    jsonb NOT NULL,                       -- {"en":..,"he":..,"ar":..}
  opens   date,                                 -- empty for the earlier Moodle round (dates not known)
  closes  date CHECK (closes >= opens),
  is_open boolean NOT NULL DEFAULT false
);

CREATE TABLE courses (
  num        text PRIMARY KEY CHECK (num ~ '^[0-9]{8}$'),
  name_en    text NOT NULL,
  name_he    text NOT NULL,
  faculty_en text NOT NULL,
  faculty_he text NOT NULL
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
  answer_key jsonb,   -- correct answer(s) of a knowledge question, by option value; researchers only
  CHECK (NOT (core AND retired))
);

-- Versions of the questions. `questions` above always holds the LIVE questions (what students see). A set row
-- is one version of one kind of question (scope): the live one has no copy of its own; a draft is the researchers'
-- working copy (questions = list); an archived one is the snapshot taken when a newer version replaced it.
CREATE TABLE question_sets (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  scope        text NOT NULL CHECK (scope IN ('Profile','Each upload','Survey')),
  name         text NOT NULL,
  status       text NOT NULL CHECK (status IN ('draft','live','archived')),
  based_on     integer REFERENCES question_sets,
  questions    jsonb,
  created_at   timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE UNIQUE INDEX question_sets_one_live ON question_sets (scope) WHERE status = 'live';
CREATE UNIQUE INDEX question_sets_one_draft ON question_sets (scope) WHERE status = 'draft';
INSERT INTO question_sets (scope, name, status, published_at)
  VALUES ('Profile','Version 1','live',now()), ('Survey','Version 1','live',now()), ('Each upload','Version 1','live',now());

CREATE TABLE researchers (
  email text PRIMARY KEY CHECK (email = lower(email))
);

CREATE TABLE participants (
  id           bigint GENERATED ALWAYS AS IDENTITY (START WITH 1001) PRIMARY KEY,
  -- Empty for people from the earlier waves (Qualtrics, Moodle): their addresses were not kept. Their code is the same
  -- one the portal calculates from an address, so they are linked to their history when they register (see me.ts).
  email        text UNIQUE CHECK (email = lower(email)),
  code         text NOT NULL UNIQUE CHECK (code ~ '^P_[0-9a-f]{64}$'),   -- research code, see lib/secrets.ts
  joined_round text REFERENCES rounds,
  remind_uploads boolean NOT NULL DEFAULT true,    -- weekly upload reminders; false once they unsubscribe from an email
  reminded_at    timestamptz,                      -- the last reminder sent
  legacy_source text CHECK (legacy_source IN ('qualtrics','moodle')),    -- set for people who only exist from an earlier wave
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
  -- The earlier waves did not always ask (or the answer was blank), so these may be empty for them.
  year                   text,
  year_other             text CHECK (char_length(year_other) <= 40),
  faculty                text,
  faculty_other          text CHECK (char_length(faculty_other) <= 40),
  gpa                    numeric(5,2) CHECK (gpa BETWEEN 0 AND 100),
  previous_participation text,
  custom                 jsonb NOT NULL DEFAULT '{}',
  question_set           integer REFERENCES question_sets   -- the version of the profile questions the answers were given under
);

CREATE TABLE consents (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  participant_id bigint NOT NULL REFERENCES participants ON DELETE CASCADE,
  version        text NOT NULL,                 -- which approved consent text
  language       text NOT NULL CHECK (language IN ('he','ar','en')),
  participate    boolean NOT NULL,
  grades         boolean NOT NULL,
  recontact      boolean NOT NULL,
  given_at       timestamptz DEFAULT now(),     -- empty for the earlier Moodle consent (date not known)
  signature      bytea                          -- the drawn signature (PNG); empty for the earlier waves
);

CREATE TABLE submissions (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  participant_id    bigint NOT NULL REFERENCES participants ON DELETE CASCADE,
  round_id          text NOT NULL REFERENCES rounds,
  course_num        text REFERENCES courses,
  course_other      text CONSTRAINT submissions_course_other_len CHECK (char_length(course_other) BETWEEN 1 AND CASE WHEN source = 'portal' THEN 40 ELSE 200 END),
  tool              text NOT NULL,
  tool_other        text CHECK (char_length(tool_other) <= 40),
  purpose           text CHECK (purpose IN ('Exam prep','Assignment')),   -- empty only for earlier-wave files where it is unknown
  moed              text CHECK (moed IN ('Moed A','Moed B')),
  moed_reason       text,
  moed_reason_other text CHECK (char_length(moed_reason_other) <= 40),
  joint             boolean,
  assignment_no     integer CHECK (assignment_no BETWEEN 1 AND 999),   -- optional, assignments only
  custom            jsonb NOT NULL DEFAULT '{}',
  question_set      integer REFERENCES question_sets,   -- the version of the per-conversation questions answered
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
  created_at        timestamptz DEFAULT now(),    -- empty for Moodle files (date not known)
  -- Where the conversation came from. Only 'portal' ones are shown to students; the rest are researcher-only.
  source            text NOT NULL DEFAULT 'portal' CHECK (source IN ('portal','qualtrics-feb','qualtrics-july','moodle')),
  task              text,                         -- Moodle: which task of the course (task1, task2, ...)
  -- The portal's own rules are kept for portal uploads; earlier-wave files can be missing some answers.
  CONSTRAINT submissions_course_rule CHECK (source <> 'portal' OR (course_num IS NULL) <> (course_other IS NULL)),
  CONSTRAINT submissions_moed_rule CHECK (source <> 'portal' OR (purpose = 'Exam prep') = (moed IS NOT NULL)),
  CONSTRAINT submissions_assignment_no_rule CHECK (assignment_no IS NULL OR purpose = 'Assignment'),
  CONSTRAINT submissions_joint_rule CHECK (source <> 'portal' OR (purpose = 'Assignment') = (joint IS NOT NULL)),
  CONSTRAINT submissions_course_both CHECK (course_num IS NULL OR course_other IS NULL)
);
CREATE INDEX ON submissions (participant_id);

CREATE TABLE assignment_files (
  submission_id bigint PRIMARY KEY REFERENCES submissions ON DELETE CASCADE,
  sha256        bytea NOT NULL,
  text_sha256   bytea,                          -- only when the PDF has enough readable text
  blob_path     text NOT NULL UNIQUE
);

-- Partners named on a joint assignment. Only the research code of the partner's address is kept (the same code
-- participants have), never the address itself: it shows who worked with whom, and links to the partner if they register.
CREATE TABLE partners (
  submission_id bigint NOT NULL REFERENCES submissions ON DELETE CASCADE,
  code          text NOT NULL CHECK (code ~ '^P_[0-9a-f]{64}$'),
  PRIMARY KEY (submission_id, code)
);
CREATE INDEX ON partners (code);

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
INSERT INTO check_settings (min_student_turns, min_model_turns) VALUES (0, 0);

-- Speaker labels the researchers added, on top of the built-in ones (see lib/transcript.ts).
CREATE TABLE speaker_labels (
  id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  speaker  text NOT NULL CHECK (speaker IN ('student','model')),
  label    text NOT NULL CHECK (char_length(label) BETWEEN 2 AND 30),
  added_by text NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX speaker_labels_one ON speaker_labels (lower(label));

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
  question_set   integer REFERENCES question_sets,   -- the version of the questionnaire the answers were given under
  updated_at     timestamptz NOT NULL DEFAULT now(),
  completed_at   timestamptz                          -- the first time every required question was answered: earns one ticket, kept for good
);

-- Tickets are always calculated: one per conversation + one per different assignment file per student.
CREATE VIEW participant_tickets AS
SELECT p.id AS participant_id,
       (count(s.id) + count(DISTINCT coalesce(a.text_sha256, a.sha256))
         -- agreeing to share the grades (the latest consent) earns one more; people from earlier waves never saw the offer
         + CASE WHEN p.legacy_source IS NULL AND coalesce((SELECT c.grades FROM consents c WHERE c.participant_id = p.id ORDER BY c.id DESC LIMIT 1), false)
                THEN 1 ELSE 0 END
         -- finishing the general questionnaire earns one more
         + CASE WHEN p.legacy_source IS NULL AND EXISTS (SELECT 1 FROM surveys v WHERE v.participant_id = p.id AND v.completed_at IS NOT NULL)
                THEN 1 ELSE 0 END)::integer AS tickets
FROM participants p
LEFT JOIN submissions s ON s.participant_id = p.id AND s.source = 'portal'   -- earlier-wave files earn no tickets
LEFT JOIN assignment_files a ON a.submission_id = s.id
GROUP BY p.id;
