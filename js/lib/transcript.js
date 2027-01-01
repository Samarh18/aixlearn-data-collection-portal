// GENERATED from api/src/lib/transcript.ts. Don't edit here.
const Transcript=(()=>{const exports={};
"use strict";
// The conversation-file checker and turn splitter, translated from the research pipeline
// (check_transcript_format.py). This is the only copy to edit: `npm run build` also writes
// js/lib/transcript.js for the website, so keep this file free of imports.
Object.defineProperty(exports, "__esModule", { value: true });
exports.countWords = exports.LABELS = exports.ARABIC_LABELS = exports.PIPELINE_LABELS = exports.LLM_MARKER = exports.USER_MARKER = exports.DEFAULT_LIMITS = void 0;
exports.looksGarbled = looksGarbled;
exports.decodeText = decodeText;
exports.parseTranscript = parseTranscript;
exports.checkText = checkText;
exports.checkFile = checkFile;
exports.describeRules = describeRules;
// One message with text, from either side, is enough. Researchers can raise the minimum in the File checks tab.
exports.DEFAULT_LIMITS = { minStudent: 0, minModel: 0 };
// Format A: markers anywhere in the text.
exports.USER_MARKER = "<<<USER_TURN>>>";
exports.LLM_MARKER = "<<<LLM_TURN>>>";
// Format B: speaker labels at the start of a line. The first two lists are the pipeline's own.
exports.PIPELINE_LABELS = {
    student: ["User", "You", "Me", "I", "Student", "Human", "Prompt", "User prompt",
        "אני", "משתמש", "סטודנט", "פרומפט שלי", "פרומפט", "יוזר", "משתמשת", "User Message"],
    model: ["ChatGPT", "Chat GPT", "GPT", "Chat", "Gemini", "Claude", "Copilot",
        "Model", "Assistant", "AI assistant", "Math tutor", "Bot", "AI", "Response",
        "מודל", "מערכת", "בינה", "עוזר", "תשובה של Chat GPT", "ב\"מ", "תגובת הצ׳אט", "תשובה",
        "LLM", "בוט", "System", "צ'ט", "AI Message"],
};
exports.ARABIC_LABELS = {
    student: ["أنا", "انا", "أنت", "المستخدم", "المستخدمة", "مستخدم", "الطالب", "الطالبة", "طالب", "سؤالي"],
    model: ["النموذج", "نموذج", "المساعد", "مساعد", "الذكاء الاصطناعي", "الذكاء الإصطناعي", "البوت", "بوت",
        "شات جي بي تي", "تشات جي بي تي"],
};
exports.LABELS = {
    student: [...exports.PIPELINE_LABELS.student, ...exports.ARABIC_LABELS.student],
    model: [...exports.PIPELINE_LABELS.model, ...exports.ARABIC_LABELS.model],
};
const SEPARATORS = ":;：；";
const DECORATION = "*_# ><-[]";
const VERBS = ["said", "says", "wrote", "אמר", "אמרה", "אמרתי", "כתב", "כתבה", "قال", "قالت", "قلت", "كتب"];
// Python's idea of whitespace and line breaks, so results match the pipeline.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const TRIM = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");
const trim = (s) => s.replace(TRIM, "");
const splitLines = (text) => {
    const lines = text.split(/\r\n|[\n\v\f\r\x1c-\x1e\x85\u2028\u2029]/);
    if (lines[lines.length - 1] === "")
        lines.pop();
    return lines;
};
const stripStart = (s, chars) => {
    let i = 0;
    while (i < s.length && chars.includes(s[i]))
        i++;
    return s.slice(i);
};
const stripBoth = (s, chars) => {
    let end = s.length;
    while (end > 0 && chars.includes(s[end - 1]))
        end--;
    return stripStart(s.slice(0, end), chars);
};
const countWords = (s) => s.split(new RegExp(`${SPACE}+`)).filter(Boolean).length;
exports.countWords = countWords;
// ---- Reading the bytes -------------------------------------------------------
// Text that decodes but is not readable: binary data, already-damaged characters,
// or another encoding that was read as Hebrew.
function looksGarbled(text, hebrewFallback) {
    const count = (pattern) => (text.match(pattern) ?? []).length;
    if (count(/[\x00-\x08\x0e-\x1b\x7f-\x84\x86-\x9f]/g) > text.length * 0.005)
        return true;
    if (count(/\uFFFD/g) > text.length * 0.01)
        return true;
    // UTF-8 Hebrew or Arabic that was once opened with the wrong encoding and saved again.
    if (/(?:[\u00D7\u00D8\u00D9][\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013-\u2122]){4}/.test(text))
        return true;
    if (!hebrewFallback)
        return false;
    const nonAscii = text.match(/[^\x00-\x7f]/g) ?? [];
    if (nonAscii.length === 0)
        return false;
    const expected = nonAscii.filter(c => /[\u05D0-\u05EA\u05F0-\u05F4\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AA\u00A0\u00B0\u00D7\u00F7\u200E\u200F]/.test(c));
    if (expected.length < nonAscii.length * 0.85)
        return true;
    // Real Hebrew has whole Hebrew words, and rarely a final-form letter inside a word.
    const words = (text.match(/\p{L}+/gu) ?? []).filter(w => /[\u05D0-\u05EA]/.test(w));
    const mixed = words.filter(w => /[A-Za-z]/.test(w));
    if (!words.some(w => /^[\u05D0-\u05EA]{2,}$/.test(w)) || mixed.length > words.length * 0.2)
        return true;
    return count(/[\u05DA\u05DD\u05DF\u05E3\u05E5](?=[\u05D0-\u05EA])/g) > count(/[\u05D0-\u05EA]/g) * 0.02;
}
function decodeText(bytes) {
    if (bytes.length === 0)
        return { text: "", problem: "empty" };
    for (const encoding of ["utf-8", "windows-1255"]) {
        try {
            const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
            return { text, problem: looksGarbled(text, encoding !== "utf-8") ? "encoding" : null };
        }
        catch {
            continue;
        }
    }
    return { text: new TextDecoder("utf-8").decode(bytes), problem: "encoding" };
}
// ---- Finding markers and splitting into turns --------------------------------
function matchLabel(cleaned, labels) {
    const low = trim(cleaned.toLowerCase());
    if (!low)
        return null;
    for (const label of labels) {
        const lab = label.toLowerCase();
        if (!low.startsWith(lab))
            continue;
        // Markdown may close around the label itself: **User**: or [User]:
        const rest = trim(stripStart(trim(low.slice(lab.length)), "*_]"));
        if (rest === "") {
            if (lab.length >= 2)
                return label;
            continue;
        }
        if (SEPARATORS.includes(rest[0]))
            return label;
        for (const verb of VERBS) {
            if (!rest.startsWith(verb))
                continue;
            const after = trim(rest.slice(verb.length));
            if (after === "" || SEPARATORS.includes(after[0]))
                return label;
        }
    }
    return null;
}
function findLabelLines(lines, labels) {
    const found = [];
    lines.forEach((raw, line) => {
        const cleaned = trim(stripBoth(trim(raw), DECORATION));
        if (!cleaned)
            return;
        const student = matchLabel(cleaned, labels.student);
        if (student) {
            found.push({ speaker: "student", line, label: student });
            return;
        }
        const model = matchLabel(cleaned, labels.model);
        if (model)
            found.push({ speaker: "model", line, label: model });
    });
    return found;
}
const WRAPPER = "(?:BEGIN_LLM_TRANSCRIPT_\\d+|END_LLM_TRANSCRIPT_\\d+|CONTINUED_IN_NEXT_RESPONSE)";
const EDGE = "[ \\t\\r*_# ><\\-\\[\\]]*";
const cleanTurn = (content) => {
    if (!new RegExp(WRAPPER).test(content))
        return content;
    const withoutLines = content.replace(new RegExp(`(?<![^\\n])${EDGE}${WRAPPER}${EDGE}(?![^\\n])`, "g"), "");
    return trim(withoutLines.replace(new RegExp(`^\\s*${WRAPPER}|${WRAPPER}\\s*$`, "g"), ""));
};
function turnsFromMarkers(text) {
    const markers = [...text.matchAll(new RegExp(`${exports.USER_MARKER}|${exports.LLM_MARKER}`, "g"))];
    return markers.map((m, i) => [
        m[0] === exports.USER_MARKER ? "student" : "model",
        trim(text.slice(m.index + m[0].length, markers[i + 1]?.index ?? text.length)),
    ]);
}
function turnsFromLabels(lines, found) {
    return found.map(({ speaker, line }, i) => {
        const raw = trim(stripStart(trim(lines[line]), DECORATION));
        let sameLine = "";
        for (const separator of SEPARATORS) {
            const at = raw.indexOf(separator);
            if (at >= 0) {
                sameLine = trim(raw.slice(at + 1));
                break;
            }
        }
        if (!stripBoth(sameLine, DECORATION + " "))
            sameLine = "";
        const following = lines.slice(line + 1, found[i + 1]?.line ?? lines.length);
        return [speaker, trim(sameLine + "\n" + following.join("\n"))];
    });
}
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A label with its separator in the middle of a line may be a missed turn boundary.
function midLineLabels(text, used) {
    if (!used.length)
        return null;
    const labels = [...new Set(used)].sort((a, b) => b.length - a.length).map(escapeRegExp);
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(${labels.join("|")})${SPACE}*[${SEPARATORS}]`, "giu");
    let hits = 0;
    for (const m of text.matchAll(pattern)) {
        const lineStart = text.lastIndexOf("\n", m.index - 1) + 1;
        if (stripBoth(text.slice(lineStart, m.index), DECORATION + " "))
            hits++;
    }
    return hits ? `${hits} label(s) found mid-line, so some turns may not be split` : null;
}
function parseTranscript(text, labels = exports.LABELS) {
    const none = { format: "unrecognized", turns: [], delimiters: { student: [], model: [] }, warnings: [] };
    const warnings = [];
    const lines = splitLines(text);
    let format, turns, delimiters, hasStudent, hasModel;
    if (text.includes(exports.USER_MARKER) || text.includes(exports.LLM_MARKER)) {
        format = "A";
        turns = turnsFromMarkers(text);
        hasStudent = text.includes(exports.USER_MARKER);
        hasModel = text.includes(exports.LLM_MARKER);
        delimiters = { student: hasStudent ? [exports.USER_MARKER] : [], model: hasModel ? [exports.LLM_MARKER] : [] };
    }
    else {
        const found = findLabelLines(lines, labels);
        if (!found.length)
            return none;
        format = "B";
        turns = turnsFromLabels(lines, found);
        const used = (speaker) => [...new Set(found.filter(f => f.speaker === speaker).map(f => f.label))];
        delimiters = { student: used("student"), model: used("model") };
        hasStudent = delimiters.student.length > 0;
        hasModel = delimiters.model.length > 0;
    }
    turns = turns.map(([speaker, content]) => [speaker, cleanTurn(content)]);
    if (format === "B") {
        const midLine = midLineLabels(text, [...delimiters.student, ...delimiters.model]);
        if (midLine)
            warnings.push(midLine);
    }
    if (turns.some(([speaker], i) => i > 0 && speaker === turns[i - 1][0]))
        warnings.push("turns do not alternate");
    const empty = turns.filter(([, content]) => content === "").length;
    if (empty)
        warnings.push(`${empty} empty turn(s)`);
    return { format, turns, delimiters, warnings };
}
// "User:" or "AI:" somewhere inside a line: the student used our markers, but not at the start of a line.
const INLINE_MARKER = /(?:^|[^\p{L}\p{N}])(?:user|ai)\s*[:：]/iu;
function checkText(text, problem = null, limits = exports.DEFAULT_LIMITS, labels = exports.LABELS) {
    const parsed = parseTranscript(text, labels);
    // Empty turns don't count towards the minimum.
    const filled = (speaker) => parsed.turns.filter(([s, c]) => s === speaker && c !== "").length;
    const words = (speaker) => parsed.turns.filter(([s]) => s === speaker).reduce((sum, [, c]) => sum + (0, exports.countWords)(c), 0);
    const studentTurns = filled("student"), modelTurns = filled("model");
    const reason = problem === "empty" || trim(text) === "" ? "empty"
        : problem === "encoding" ? "encoding"
            : parsed.format === "unrecognized" ? (INLINE_MARKER.test(text) ? "markersInline" : "markers")
                : studentTurns + modelTurns === 0 ? "noText"
                    : studentTurns < limits.minStudent || modelTurns < limits.minModel ? "turns"
                        : null;
    return {
        ...parsed, ok: reason === null, reason,
        studentTurns, modelTurns, studentWords: words("student"), modelWords: words("model"),
    };
}
function checkFile(bytes, limits = exports.DEFAULT_LIMITS) {
    const { text, problem } = decodeText(bytes);
    return checkText(text, problem, limits);
}
// What the researcher dashboard shows. Update it whenever a rule above changes.
function describeRules(limits) {
    return {
        rejected: [
            "Not a .txt file",
            "Empty file",
            "Unreadable or garbled text (UTF-8 and Hebrew windows-1255 are accepted)",
            `No speaker markers: neither ${exports.USER_MARKER} / ${exports.LLM_MARKER} nor a known label at the start of a line (bold, such as **User**:, is fine)`,
            "No message with any text in it",
            ...(limits.minStudent || limits.minModel ? [`Fewer than ${limits.minStudent} student turn(s) or ${limits.minModel} model turn(s) with text in them`] : []),
            "The same conversation was already uploaded by any student (spacing and line breaks ignored)",
        ],
        warnings: [
            "No student message, or no AI message",
            "Turns do not alternate between student and model",
            "Some turns are empty",
            "A speaker label appears in the middle of a line",
        ],
        studentLabels: exports.LABELS.student,
        modelLabels: exports.LABELS.model,
    };
}

return exports})();
