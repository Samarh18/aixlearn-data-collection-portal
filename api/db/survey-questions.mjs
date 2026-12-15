// The general questionnaire students fill in once after registering (and can edit later).
// Year of study, field of study and GPA are not here: the profile already asks them.
// The Hebrew is from the research team's Moodle questionnaire (the cut-off ends of two statements were completed).
// The Arabic and English are translations and must be approved before students see them.
// The knowledge questions carry `key`: the correct answer(s), by option value. The key is stored in questions.answer_key,
// shown to researchers only (never sent to students), and used for the share-correct charts in the Analysis tab.

const yesNo = [{ v: "Yes", he: "כן", ar: "نعم", en: "Yes" }, { v: "No", he: "לא", ar: "لا", en: "No" }];
const trueFalse = [{ v: "True", he: "נכון", ar: "صحيح", en: "True" }, { v: "False", he: "לא נכון", ar: "خطأ", en: "False" }];
const other = { v: "Other", he: "אחר", ar: "آخر", en: "Other", locked: true };

export const SURVEY_QUESTIONS = [
  { id: "sv_age", type: "choice", text: { he: "מה הגיל שלכם?", ar: "كم عمرك؟", en: "How old are you?" },
    options: ["18-24", "25-34", "35-44", "45+"].map(v => ({ v, he: v, ar: v, en: v })) },
  { id: "sv_gender", type: "choice", text: { he: "מה המין שלכם?", ar: "ما هو جنسك؟", en: "What is your gender?" },
    options: [{ v: "Male", he: "זכר", ar: "ذكر", en: "Male" }, { v: "Female", he: "נקבה", ar: "أنثى", en: "Female" },
      { v: "Prefer not to say", he: "מעדיף/ה לא לומר", ar: "أفضّل عدم الإفصاح", en: "Prefer not to say" }] },
  { id: "sv_ai_frequency", type: "choice",
    text: { he: "באיזו תדירות אתם משתמשים בבינה מלאכותית בחיי היום־יום שלכם?", ar: "كم مرة تستخدم الذكاء الاصطناعي في حياتك اليومية؟", en: "How often do you use AI in your daily life?" },
    options: [
      { v: "Every day", he: "מדי יום", ar: "كل يوم", en: "Every day" },
      { v: "A few times a week", he: "כמה פעמים בשבוע", ar: "عدة مرات في الأسبوع", en: "A few times a week" },
      { v: "Rarely", he: "לעיתים רחוקות", ar: "نادرًا", en: "Rarely" },
      { v: "Never", he: "אף פעם", ar: "أبدًا", en: "Never" }] },
  { id: "sv_ai_uses", type: "multi",
    text: { he: "מה אתם בדרך כלל עושים עם הכלי במסגרת הלימודים? (אפשר לבחור יותר מתשובה אחת)", ar: "ماذا تفعل عادةً بالأداة في إطار دراستك؟ (يمكنك اختيار أكثر من إجابة)", en: "What do you usually do with the tool for your studies? (you can choose more than one)" },
    options: [
      { v: "Homework / solving exercises", he: "שיעורי בית / פתרון תרגילים", ar: "الواجبات المنزلية / حل التمارين", en: "Homework / solving exercises" },
      { v: "Writing assignments / summaries", he: "כתיבת עבודות / סיכומים", ar: "كتابة الأعمال / الملخصات", en: "Writing assignments / summaries" },
      { v: "Studying for exams", he: "לימוד למבחנים", ar: "الدراسة للامتحانات", en: "Studying for exams" },
      { v: "General everyday questions", he: "שאלות כלליות ביומיום (לא קשור ללימודים)", ar: "أسئلة عامة يومية (لا علاقة لها بالدراسة)", en: "General everyday questions (not study-related)" },
      { v: "Explaining unclear topics", he: "הסבר נושאים שלא היו ברורים בשיעור", ar: "شرح مواضيع لم تكن واضحة في الدرس", en: "Explaining topics that weren't clear in class" },
      { v: "Ideas for projects", he: "רעיונות לפרויקטים / עבודות", ar: "أفكار للمشاريع / الأعمال", en: "Ideas for projects / assignments" },
      other] },
  { id: "sv_ai_tools", type: "multi",
    text: { he: "באילו כלי בינה מלאכותית אתם נוהגים להשתמש? (אפשר לבחור יותר מתשובה אחת)", ar: "ما أدوات الذكاء الاصطناعي التي تعتاد استخدامها؟ (يمكنك اختيار أكثر من إجابة)", en: "Which AI tools do you usually use? (you can choose more than one)" },
    options: [
      ...["ChatGPT", "Claude", "Gemini", "Perplexity", "Copilot"].map(v => ({ v, he: v, ar: v, en: v })),
      other,
      { v: "None", he: "אני לא עושה שימוש בבינה מלאכותית", ar: "لا أستخدم الذكاء الاصطناعي", en: "I don't use AI" }] },
  { id: "sv_note_knowledge", type: "note",
    text: { he: "בחלק זה נשאל שאלות על ידע והבנה כלליים של בינה מלאכותית. אין ציון על התשובות.", ar: "في هذا القسم نسأل عن المعرفة والفهم العامّين للذكاء الاصطناعي. لا توجد علامة على الإجابات.", en: "This part asks about general knowledge and understanding of AI. Answers are not graded." } },
  { id: "sv_note_genai", type: "note",
    text: { he: "שימו לב: בינה מלאכותית גנרטיבית היא טכנולוגיה שיוצרת תוכן (כגון טקסט או תמונות) לפי בקשות משתמשים, למשל כלים שמייצרים תשובות כתובות לשאלות.", ar: "ملاحظة: الذكاء الاصطناعي التوليدي تقنية تُنتج محتوى (مثل النصوص أو الصور) بحسب طلبات المستخدمين، مثل الأدوات التي تُنتج إجابات مكتوبة عن الأسئلة.", en: "Note: generative AI is technology that creates content (such as text or images) from users' requests, for example tools that write answers to questions." } },
  { id: "sv_k_programming", type: "choice", key: ["No"],
    text: { he: "שימוש בבינה מלאכותית גנרטיבית, כגון ChatGPT, מחייב ידע מוקדם בתכנות.", ar: "يتطلّب استخدام الذكاء الاصطناعي التوليدي، مثل ChatGPT، معرفة مسبقة بالبرمجة.", en: "Using generative AI, such as ChatGPT, requires prior programming knowledge." },
    options: yesNo },
  { id: "sv_k_prompt_wording", type: "choice", key: ["False"],
    text: { he: "בעת שימוש בבינה מלאכותית גנרטיבית, לאופן שבו מנוסחת השאילתה (ה־prompt) אין השפעה על התשובה.", ar: "عند استخدام الذكاء الاصطناعي التوليدي، ليس لصياغة الاستعلام (الـ prompt) أي تأثير على الإجابة.", en: "When using generative AI, the way the query (the prompt) is worded has no effect on the answer." },
    options: trueFalse },
  { id: "sv_k_ai_technologies", type: "multi", key: ["Social networks", "Streaming services"],
    text: { he: "אילו מהטכנולוגיות הבאות, למיטב הבנתכם, משתמשות בבינה מלאכותית? (ניתן לבחור יותר מתשובה אחת)", ar: "أيٌّ من التقنيات التالية، بحسب فهمك، تستخدم الذكاء الاصطناعي؟ (يمكنك اختيار أكثر من إجابة)", en: "Which of the following technologies, as far as you understand, use AI? (you can choose more than one)" },
    options: [
      { v: "Social networks", he: "רשתות חברתיות (כגון Facebook, Instagram, TikTok)", ar: "الشبكات الاجتماعية (مثل Facebook وInstagram وTikTok)", en: "Social networks (such as Facebook, Instagram, TikTok)" },
      { v: "Streaming services", he: "שירותי סטרימינג (כגון YouTube, Netflix, Apple TV)", ar: "خدمات البث (مثل YouTube وNetflix وApple TV)", en: "Streaming services (such as YouTube, Netflix, Apple TV)" },
      { v: "Calculator app", he: "אפליקציית מחשבון בטלפון חכם", ar: "تطبيق الآلة الحاسبة في الهاتف الذكي", en: "Smartphone calculator app" },
      { v: "Self-checkout", he: "עמדת תשלום עצמית (קופה בשירות עצמי)", ar: "نقطة دفع ذاتي (صندوق خدمة ذاتية)", en: "Self-checkout (self-service register)" },
      { v: "Vending machine", he: "מכונת מכירה אוטומטית (למשל מכונת שתייה)", ar: "آلة بيع أوتوماتيكية (مثل آلة المشروبات)", en: "Vending machine (for example a drinks machine)" },
      { v: "None", he: "אף אחת מהטכנולוגיות האלה", ar: "لا شيء من هذه التقنيات", en: "None of these" }] },
  { id: "sv_k_wrong_info", type: "choice", key: ["True"],
    text: { he: "לעיתים קשה לזהות אם כלי בינה מלאכותית גנרטיבית מספק מידע שגוי.", ar: "من الصعب أحيانًا معرفة ما إذا كانت أداة الذكاء الاصطناعي التوليدي تقدّم معلومات خاطئة.", en: "It is sometimes hard to tell whether a generative AI tool is giving wrong information." },
    options: trueFalse },
  { id: "sv_k_how_it_answers", type: "choice", key: ["True"],
    text: { he: "בדרך כלל, המשתמש אינו יודע כיצד בינה מלאכותית גנרטיבית הגיעה לתשובתה.", ar: "في الغالب لا يعرف المستخدم كيف توصّل الذكاء الاصطناعي التوليدي إلى إجابته.", en: "Usually, the user does not know how generative AI arrived at its answer." },
    options: trueFalse },
  { id: "sv_k_varied_answers", type: "choice", key: ["True"],
    text: { he: "לעיתים משתמשים מקבלים תשובות שונות מבינה מלאכותית גנרטיבית, גם כאשר הם שואלים בדיוק את אותה השאלה.", ar: "يحصل المستخدمون أحيانًا على إجابات مختلفة من الذكاء الاصطناعي التوليدي، حتى عندما يطرحون السؤال نفسه تمامًا.", en: "Users sometimes get different answers from generative AI, even when they ask exactly the same question." },
    options: trueFalse },
];

// Adds the questions once; running it again changes nothing. Returns how many were added.
export async function addSurveyQuestions(client) {
  let added = 0;
  for (const q of SURVEY_QUESTIONS) {
    const note = q.type === "note";
    const r = await client.query(
      `INSERT INTO questions (id, scope, type, text, options, core, required, retired, position)
       VALUES ($1, 'Survey', $2, $3, $4, false, $5, false, (SELECT coalesce(max(position), -1) + 1 FROM questions))
       ON CONFLICT (id) DO NOTHING`,
      [q.id, q.type, JSON.stringify(q.text), JSON.stringify((q.options ?? []).map(o => ({ locked: false, ...o }))), !note]);
    added += r.rowCount ?? 0;
  }
  // The answer key (can be changed only here, never from the dashboard).
  for (const q of SURVEY_QUESTIONS.filter(x => x.key)) {
    await client.query("UPDATE questions SET answer_key = $2::jsonb WHERE id = $1 AND answer_key IS DISTINCT FROM $2::jsonb", [q.id, JSON.stringify(q.key)]);
  }
  // Options added after the first release: put them on questions that already exist (never twice).
  for (const q of SURVEY_QUESTIONS) {
    for (const o of q.options ?? []) {
      await client.query(
        `UPDATE questions SET options = options || $3::jsonb
          WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(options) e WHERE e->>'v' = $2)`,
        [q.id, o.v, JSON.stringify([{ locked: false, ...o }])]);
    }
  }
  return added;
}
