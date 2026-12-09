import { str } from "./http";
import { Question, readOther } from "./profile";

// The general questionnaire: answers are one value per question, or a list for several-answer questions.
export type Answers = Record<string, string | string[]>;

const OTHER = "Other";
const askable = (questions: Question[]) => questions.filter(q => q.scope === "Survey" && !q.retired && q.type !== "note");

// The student's answers, re-checked on the server. `bad` lists the questions that failed.
export function readSurvey(input: unknown, questions: Question[]): { answers: Answers; bad: string[] } {
  const given = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const bad: string[] = [];
  const need = (ok: boolean, field: string) => { if (!ok) bad.push(field); };
  const answers: Answers = {};
  for (const q of askable(questions)) {
    const raw = given[q.id];
    const values = q.type === "multi" ? (Array.isArray(raw) ? raw.map(v => str(v)).filter(Boolean) : []) : str(raw) ? [str(raw)] : [];
    if (!values.length) { need(!q.required, q.id); continue; }
    if (q.type === "multi") {
      need(new Set(values).size === values.length && values.every(v => q.options.some(o => o.v === v)), q.id);
      need(!(values.includes("None") && values.length > 1), q.id); // "I don't use AI" can't go with a tool
      answers[q.id] = values;
    } else if (q.type === "choice") {
      need(q.options.some(o => o.v === values[0]), q.id);
      answers[q.id] = values[0];
    } else if (q.type === "number") {
      need(values[0].length <= 20 && Number.isFinite(Number(values[0])), q.id);
      answers[q.id] = values[0];
    } else {
      need(values[0].length <= 100, q.id);
      answers[q.id] = values[0];
    }
    if ((q.type === "choice" || q.type === "multi") && values.includes(OTHER)) {
      const typed = readOther(need, OTHER, given[`${q.id}_other`], `${q.id}_other`);
      if (typed) answers[`${q.id}_other`] = typed;
    }
  }
  return { answers, bad };
}

// Done once every required, current question has an answer (so a newly added question asks again).
export const surveyDone = (answers: Answers, questions: Question[]): boolean =>
  askable(questions).every(q => !q.required || (answers[q.id] !== undefined && answers[q.id].length > 0));
