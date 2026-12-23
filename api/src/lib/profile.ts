import { str } from "./http";

export type Question = {
  id: string; scope: string; type: string; options: { v: string }[];
  core: boolean; required: boolean; retired: boolean;
};

export type Profile = {
  first: string; last: string; idnum: string; backup: string;
  year: string; yearOther: string; faculty: string; facultyOther: string;
  gpa: number; prev: string; recontact: boolean; remind: boolean; custom: Record<string, string>;
};

const OTHER = "Other";

type Need = (ok: boolean, field: string) => void;

// The typed text behind an "Other" choice (up to 40 characters). It is optional unless `required`: a student who
// picks "Other" and types nothing is counted as "Other".
export function readOther(need: Need, value: string, text: unknown, field: string, required = false): string {
  if (value !== OTHER) return "";
  const typed = str(text);
  need(typed.length <= 40 && (!required || typed.length >= 1), field);
  return typed;
}

// Answers to the researchers' own questions for one form.
export function readCustom(need: Need, input: unknown, questions: Question[], scope: string): Record<string, string> {
  const answers = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const custom: Record<string, string> = {};
  for (const q of questions.filter(q => !q.core && !q.retired && q.scope === scope)) {
    const value = str(answers[q.id]);
    if (!value) { need(!q.required, q.id); continue; }
    if (q.type === "choice") need(q.options.some(o => o.v === value), q.id);
    else if (q.type === "number") need(value.length <= 20 && Number.isFinite(Number(value)), q.id);
    else need(value.length <= 100, q.id);
    custom[q.id] = value;
    const typed = q.type === "choice" ? readOther(need, value, answers[`${q.id}_other`], `${q.id}_other`) : "";
    if (typed) custom[`${q.id}_other`] = typed;
  }
  return custom;
}

// The same rules as the form, re-checked on the server. `bad` lists the fields that failed.
export function readProfile(body: Record<string, unknown>, questions: Question[]): { profile: Profile; bad: string[] } {
  const bad: string[] = [];
  const need: Need = (ok, field) => { if (!ok) bad.push(field); };
  const options = (id: string) => questions.find(q => q.id === id)?.options.map(o => o.v) ?? [];

  const first = str(body.first), last = str(body.last), idnum = str(body.idnum), backup = str(body.backup);
  need(first.length >= 1 && first.length <= 60, "first");
  need(last.length >= 1 && last.length <= 60, "last");
  need(/^\d{9}$/.test(idnum), "idnum");
  need(!backup || (backup.length <= 100 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(backup)), "backup");

  const year = str(body.year), faculty = str(body.faculty), prev = str(body.prev);
  need(options("q_year").includes(year), "year");
  need(options("q_faculty").includes(faculty), "faculty");
  need(options("q_prev").includes(prev), "prev");
  const gpa = typeof body.gpa === "number" ? body.gpa : NaN;
  need(gpa >= 0 && gpa <= 100, "gpa");
  const custom = readCustom(need, body.custom, questions, "Profile");

  return {
    bad,
    profile: {
      first, last, idnum, backup,
      year, yearOther: readOther(need, year, body.yearOther, "yearOther"),
      faculty, facultyOther: readOther(need, faculty, body.facultyOther, "facultyOther"),
      gpa, prev, recontact: body.recontact === true, remind: body.remind === true, custom,
    },
  };
}
