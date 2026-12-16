import { db } from "../db";
import { Labels, LABELS, Limits } from "./transcript";

export const loadLimits = async (): Promise<Limits> =>
  (await db().query('SELECT min_student_turns AS "minStudent", min_model_turns AS "minModel" FROM check_settings')).rows[0];

// The labels the researchers added.
export async function loadCustomLabels(): Promise<(Labels & { rows: { id: number; speaker: string; label: string }[] })> {
  const rows = (await db().query("SELECT id, speaker, label FROM speaker_labels ORDER BY id")).rows;
  return {
    student: rows.filter(r => r.speaker === "student").map(r => r.label),
    model: rows.filter(r => r.speaker === "model").map(r => r.label),
    rows,
  };
}

// Built-in labels plus the researchers' own: what every file check uses.
export async function loadLabels(): Promise<Labels> {
  const c = await loadCustomLabels();
  return { student: [...LABELS.student, ...c.student], model: [...LABELS.model, ...c.model] };
}
