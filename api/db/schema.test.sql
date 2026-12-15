-- Checks the rules the database itself enforces. Run after schema.sql and seed.sql. Rolls back.
\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION expect_error(stmt text, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE stmt; EXCEPTION WHEN others THEN RAISE NOTICE 'ok: %', label; RETURN; END;
  RAISE EXCEPTION 'FAILED, was accepted: %', label;
END $$;
CREATE FUNCTION expect(cond boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAILED: %', label; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;

INSERT INTO participants (email, code) VALUES ('student.a.mock@technion.ac.il', 'P_' || repeat('a', 64)), ('student.b.mock@technion.ac.il', 'P_' || repeat('b', 64));

-- two conversations by A with the same assignment file, one by B with that file
INSERT INTO submissions (participant_id, round_id, course_num, tool, purpose, joint, turns, text_sha256, blob_path) VALUES
 (1001, 'DEV', '01040031', 'ChatGPT', 'Assignment', false, 4, '\x01', 'c/1'),
 (1001, 'DEV', '01040031', 'ChatGPT', 'Assignment', true,  4, '\x02', 'c/2'),
 (1002, 'DEV', '01040031', 'Gemini',  'Assignment', false, 4, '\x03', 'c/3');
INSERT INTO assignment_files (submission_id, sha256, blob_path) VALUES (1, '\xaa', 'p/1'), (2, '\xaa', 'p/2'), (3, '\xaa', 'p/3');
INSERT INTO partners VALUES (2, 'student.b.mock@technion.ac.il');

SELECT expect((SELECT tickets FROM participant_tickets WHERE participant_id = 1001) = 3, 'same PDF twice: 2 conversations + 1');
SELECT expect((SELECT tickets FROM participant_tickets WHERE participant_id = 1002) = 2, 'a classmate gets their own PDF ticket');

SELECT expect_error($q$INSERT INTO submissions (participant_id, round_id, course_num, tool, purpose, moed, turns, text_sha256, blob_path)
  VALUES (1002,'DEV','01040031','Claude','Exam prep','Moed A',2,'\x01','c/9')$q$, 'duplicate conversation across students');
SELECT expect_error($q$INSERT INTO submissions (participant_id, round_id, tool, purpose, moed, turns, text_sha256, blob_path)
  VALUES (1002,'DEV','Claude','Exam prep','Moed A',2,'\x09','c/9')$q$, 'submission without a course');
SELECT expect_error($q$INSERT INTO submissions (participant_id, round_id, course_num, tool, purpose, turns, text_sha256, blob_path)
  VALUES (1002,'DEV','01040031','Claude','Exam prep',2,'\x09','c/9')$q$, 'exam prep without exam period');


-- earlier waves (Qualtrics, Moodle): fewer answers are fine, but only for those sources
INSERT INTO participants (code, legacy_source) VALUES ('P_' || repeat('c', 64), 'moodle');
INSERT INTO submissions (participant_id, round_id, course_other, tool, turns, text_sha256, blob_path, source, task)
  VALUES ((SELECT id FROM participants WHERE legacy_source = 'moodle'), 'DEV', repeat('x', 120), 'Unknown', 1, '\x21', 'c/21', 'moodle', 'task1');
SELECT expect((SELECT count(*) FROM participant_tickets WHERE tickets > 0 AND participant_id = (SELECT id FROM participants WHERE legacy_source = 'moodle')) = 0, 'earlier-wave files earn no tickets');
SELECT expect_error($q$INSERT INTO submissions (participant_id, round_id, tool, turns, text_sha256, blob_path)
  VALUES (1002,'DEV','Claude',2,'\x22','c/22')$q$, 'a portal upload still needs a course and purpose');
SELECT expect_error($q$INSERT INTO submissions (participant_id, round_id, course_other, tool, turns, text_sha256, blob_path, source)
  VALUES (1002,'DEV',repeat('x', 120),'Claude',2,'\x23','c/23','portal')$q$, 'the 40-character course text still applies to portal uploads');
SELECT expect_error($q$INSERT INTO participants (code) VALUES ('P_' || repeat('c', 64))$q$, 'a code is still unique');

DELETE FROM submissions WHERE id = 1;
SELECT expect((SELECT tickets FROM participant_tickets WHERE participant_id = 1001) = 2, 'PDF ticket stays with the remaining conversation');
SELECT expect((SELECT count(*) FROM blob_deletions) = 2, 'removed conversation queues both files');

DELETE FROM participants WHERE id = 1001;   -- withdrawal
SELECT expect((SELECT count(*) FROM submissions WHERE participant_id = 1001) = 0, 'withdrawal removes submissions');
SELECT expect((SELECT count(*) FROM partners) = 0, 'withdrawal removes partner emails');
SELECT expect((SELECT count(*) FROM blob_deletions) = 4, 'withdrawal queues every file');
ROLLBACK;
