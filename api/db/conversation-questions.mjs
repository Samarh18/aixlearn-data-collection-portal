// The questions asked with every conversation upload (the final two the research team decided on).
// The Hebrew is the research team's; the Arabic and English are translations that must be approved before students see them.
// Answers are stored as 1 to 5 (1 = lowest), so they can be averaged.

const scale = (...labels) => labels.map((l, i) => ({ v: String(i + 1), he: l[0], ar: l[1], en: l[2] }));

const extent = scale(
  ["כלל לא", "لا إطلاقًا", "Not at all"],
  ["במידה מועטה", "بدرجة قليلة", "To a small extent"],
  ["במידה בינונית", "بدرجة متوسطة", "To a moderate extent"],
  ["במידה רבה", "بدرجة كبيرة", "To a large extent"],
  ["במידה רבה מאוד", "بدرجة كبيرة جدًا", "To a very large extent"],
);

export const CONVERSATION_QUESTIONS = [
  {
    id: "q_goal_reached",
    text: { he: "באיזו מידה השגת את מטרתך בשיחה?", ar: "إلى أي مدى حققتَ هدفك في المحادثة؟", en: "To what extent did you achieve your goal in the conversation?" },
    options: extent,
  },
  {
    id: "q_learning_contribution",
    text: { he: "באיזו מידה השיחה תרמה ללמידה שלך?", ar: "إلى أي مدى ساهمت المحادثة في تعلّمك؟", en: "To what extent did the conversation contribute to your learning?" },
    options: extent,
  },
];

// The first seven draft questions. They are removed (when nobody has answered them) and replaced by the two above.
const EARLIER_DRAFTS = ["q_goal_help", "q_can_explain", "q_own_effort", "q_could_do_alone", "q_who_directed", "q_trust_unchecked", "q_next_approach"];

// Adds the questions once; running it again changes nothing. Returns how many were added.
export async function addConversationQuestions(client) {
  let added = 0;
  await client.query(
    `DELETE FROM questions WHERE id = ANY($1) AND NOT EXISTS (SELECT 1 FROM submissions s WHERE s.custom ?| $1)`, [EARLIER_DRAFTS]);
  for (const q of CONVERSATION_QUESTIONS) {
    const options = q.options.map(o => ({ locked: false, ...o }));
    const r = await client.query(
      `INSERT INTO questions (id, scope, type, text, options, core, required, retired, position)
       VALUES ($1, 'Each upload', 'choice', $2, $3, false, true, false, (SELECT coalesce(max(position), -1) + 1 FROM questions))
       ON CONFLICT (id) DO NOTHING`,
      [q.id, JSON.stringify(q.text), JSON.stringify(options)]);
    added += r.rowCount ?? 0;
  }
  return added;
}
