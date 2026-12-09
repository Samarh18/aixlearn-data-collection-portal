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
 (1001, 'DEV', '104031', 'ChatGPT', 'Assignment', false, 4, '\x01', 'c/1'),
 (1001, 'DEV', '104031', 'ChatGPT', 'Assignment', true,  4, '\x02', 'c/2'),
 (1002, 'DEV', '104031', 'Gemini',  'Assignment', false, 4, '\x03', 'c/3');
INSERT INTO assignment_files (submission_id, sha256, blob_path) VALUES (1, '\xaa', 'p/1'), (2, '\xaa', 'p/2'), (3, '\xaa', 'p/3');
INSERT INTO partners VALUES (2, 'student.b.mock@technion.ac.il');

SELECT expect((SELECT tickets FROM participant_tickets WHERE participant_id = 1001) = 3, 'same PDF twice: 2 conversations + 1');
SELECT expect((SELECT tickets FROM participant_tickets WHERE participant_id = 1002) = 2, 'a classmate gets their own PDF ticket');

SELECT expect_error($q$INSERT INTO submissions (participant_id, round_id, course_num, tool, purpose, moed, turns, text_sha256, blob_path)
  VALUES (1002,'DEV','104031','Claude','Exam prep','Moed A',2,'\x01','c/9')$q$, 'duplicate conversation across students');
SELECT expect_error($q$INSERT INTO submissions (participant_id, round_id, tool, purpose, moed, turns, text_sha256, blob_path)
  VALUES (1002,'DEV','Claude','Exam prep','Moed A',2,'\x09','c/9')$q$, 'submission without a course');
SELECT expect_error($q$INSERT INTO submissions (participant_id, round_id, course_num, tool, purpose, turns, text_sha256, blob_path)
  VALUES (1002,'DEV','104031','Claude','Exam prep',2,'\x09','c/9')$q$, 'exam prep without exam period');

DELETE FROM submissions WHERE id = 1;
SELECT expect((SELECT tickets FROM participant_tickets WHERE participant_id = 1001) = 2, 'PDF ticket stays with the remaining conversation');
SELECT expect((SELECT count(*) FROM blob_deletions) = 2, 'removed conversation queues both files');

DELETE FROM participants WHERE id = 1001;   -- withdrawal
SELECT expect((SELECT count(*) FROM submissions WHERE participant_id = 1001) = 0, 'withdrawal removes submissions');
SELECT expect((SELECT count(*) FROM partners) = 0, 'withdrawal removes partner emails');
SELECT expect((SELECT count(*) FROM blob_deletions) = 4, 'withdrawal queues every file');
ROLLBACK;
