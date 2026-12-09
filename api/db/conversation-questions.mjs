// The questions asked with every conversation upload (draft from the research team).
// The Hebrew and Arabic wording is a translation of the English and must be approved before students see it.
// Scale answers are stored as 1 to 5 (1 = lowest), so they can be averaged; the approach question is stored as a short label.

const scale = (...labels) => labels.map((l, i) => ({ v: String(i + 1), he: l[0], ar: l[1], en: l[2] }));

const confidence = scale(
  ["בכלל לא בטוחים", "لست واثقًا إطلاقًا", "Not at all confident"],
  ["מעט בטוחים", "واثق قليلًا", "Slightly confident"],
  ["בטוחים במידה בינונית", "واثق إلى حدٍّ ما", "Moderately confident"],
  ["בטוחים מאוד", "واثق جدًا", "Very confident"],
  ["בטוחים ביותר", "واثق للغاية", "Extremely confident"],
);

export const CONVERSATION_QUESTIONS = [
  {
    id: "q_goal_help",
    text: { he: "עד כמה השיחה הזו עזרה לכם להשיג את המטרה שלכם?", ar: "إلى أي مدى ساعدتك هذه المحادثة في تحقيق هدفك؟", en: "How much did this conversation help you achieve your goal?" },
    options: scale(["בכלל לא", "إطلاقًا", "Not at all"], ["קצת", "قليلًا", "A little"], ["במידה בינונית", "إلى حدٍّ ما", "Moderately"], ["הרבה", "كثيرًا", "A lot"], ["לגמרי", "تمامًا", "Completely"]),
  },
  {
    id: "q_can_explain",
    text: { he: "עד כמה אתם בטוחים שתוכלו להסביר לסטודנט אחר את מה שעבדתם עליו?", ar: "ما مدى ثقتك بأنك قادر على أن تشرح لطالب آخر ما عملتَ عليه؟", en: "How confident are you that you could explain what you worked on to another student?" },
    options: confidence,
  },
  {
    id: "q_own_effort",
    text: { he: "כמה פתרון בעיות, ניתוח או הרהור עשיתם בעצמכם במהלך השיחה הזו?", ar: "كم بذلتَ شخصيًا من حلّ المشكلات أو التحليل أو التأمّل خلال هذه المحادثة؟", en: "How much problem-solving, analyzing, or reflecting did you personally do during this conversation?" },
    options: scale(["בכלל לא", "لا شيء إطلاقًا", "None at all"], ["מעט", "قليلًا", "A little"], ["כמות בינונית", "بقدر متوسط", "A moderate amount"], ["הרבה", "كثيرًا", "A lot"], ["הרבה מאוד", "كثيرًا جدًا", "A great deal"]),
  },
  {
    id: "q_could_do_alone",
    text: { he: "עד כמה אתם בטוחים שתוכלו להשלים משימה דומה בלי עזרה של בינה מלאכותית?", ar: "ما مدى ثقتك بأنك تستطيع إنجاز مهمة مشابهة دون مساعدة الذكاء الاصطناعي؟", en: "How confident are you that you could complete a similar task without AI assistance?" },
    options: confidence,
  },
  {
    id: "q_who_directed",
    text: { he: "כשהחלטתם מה לשאול בהמשך השיחה, מה בדרך כלל עשיתם?", ar: "عند تحديد ما ستسأل عنه لاحقًا خلال هذه المحادثة، ماذا كنتَ تفعل عادةً؟", en: "When deciding what to ask next during this conversation, what did you usually do?" },
    options: scale(
      ["בניתי על תשובות הבינה המלאכותית.", "كنتُ أبني على إجابات الذكاء الاصطناعي.", "Built on the AI's responses."],
      ["בעיקר בניתי על תשובות הבינה המלאכותית.", "كنتُ أبني في الغالب على إجابات الذكاء الاصطناعي.", "Mostly built on the AI's responses."],
      ["בניתי באותה מידה על תשובות הבינה המלאכותית והצגתי רעיונות או שאלות חדשים.", "كنتُ أبني على إجابات الذكاء الاصطناعي وأطرح أفكارًا أو أسئلة جديدة بالقدر نفسه.", "Equally built on the AI's responses and introduced new ideas or questions."],
      ["בעיקר הצגתי רעיונות או שאלות חדשים משלי.", "كنتُ في الغالب أطرح أفكارًا أو أسئلة جديدة من عندي.", "Mostly introduced new ideas or questions of my own."],
      ["הצגתי אך ורק רעיונות או שאלות חדשים משלי.", "كنتُ أطرح أفكارًا أو أسئلة جديدة من عندي بالكامل.", "Entirely introduced new ideas or questions of my own."],
    ),
  },
  {
    id: "q_trust_unchecked",
    text: { he: "עד כמה הייתם מרגישים בנוח להשתמש במידע מהשיחה הזו בלי לבדוק אותו במקום אחר?", ar: "ما مدى ارتياحك لاستخدام المعلومات من هذه المحادثة دون التحقق منها من مصدر آخر؟", en: "How comfortable would you be using the information from this conversation without checking it elsewhere?" },
    options: scale(
      ["בכלל לא בנוח", "لست مرتاحًا إطلاقًا", "Not at all comfortable"], ["מעט בנוח", "مرتاح قليلًا", "Slightly comfortable"],
      ["בנוח במידה בינונית", "مرتاح إلى حدٍّ ما", "Moderately comfortable"], ["בנוח מאוד", "مرتاح جدًا", "Very comfortable"], ["בנוח ביותר", "مرتاح للغاية", "Extremely comfortable"]),
  },
  {
    id: "q_next_approach",
    text: { he: "אם הייתם נתקלים מחר במשימה דומה, איך הייתם ניגשים אליה?", ar: "لو واجهتَ مهمة مشابهة غدًا، كيف ستتعامل معها؟", en: "If you encountered a similar task tomorrow, how would you approach it?" },
    options: [
      { v: "On my own", he: "הייתי משלים/ה אותה לגמרי בעצמי.", ar: "أنجزها بالكامل بنفسي.", en: "Complete it entirely on my own." },
      { v: "On my own, AI checks", he: "הייתי משלים/ה אותה בעצמי ומשתמש/ת בבינה מלאכותית כדי לבדוק את עבודתי.", ar: "أنجزها بنفسي وأستخدم الذكاء الاصطناعي لمراجعة عملي.", en: "Complete it on my own and use AI to check my work." },
      { v: "Start alone, AI when needed", he: "הייתי מתחיל/ה בעצמי ומבקש/ת עזרה מהבינה המלאכותית כשצריך.", ar: "أبدأ بنفسي وأطلب مساعدة الذكاء الاصطناعي عند الحاجة.", en: "Start on my own and ask AI for help when needed." },
      { v: "Together with AI", he: "הייתי עובד/ת על המשימה יחד עם הבינה המלאכותית.", ar: "أعمل على المهمة مع الذكاء الاصطناعي معًا.", en: "Work through the task together with AI." },
      { v: "AI does it, I review", he: "הייתי מבקש/ת מהבינה המלאכותית להשלים את המשימה ואז בודק/ת את תשובתה.", ar: "أطلب من الذكاء الاصطناعي إنجاز المهمة ثم أراجع إجابته.", en: "Ask AI to complete the task and then review its response." },
      { v: "AI does it, used as is", he: "הייתי מבקש/ת מהבינה המלאכותית להשלים את המשימה ומשתמש/ת בתשובתה כפי שהיא.", ar: "أطلب من الذكاء الاصطناعي إنجاز المهمة وأستخدم إجابته كما هي.", en: "Ask AI to complete the task and use its response as is." },
      { v: "Other", he: "אחר", ar: "آخر", en: "Other", locked: true },
      { v: "Not sure", he: "לא בטוח/ה", ar: "لست متأكدًا", en: "Not sure" },
    ],
  },
];

// Adds the questions once; running it again changes nothing. Returns how many were added.
export async function addConversationQuestions(client) {
  let added = 0;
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
