import { isTechnion, str } from "./http";
import { Question, readCustom, readOther } from "./profile";

export const MAX_PARTNERS = 5;

export type Details = {
  course: string; courseOther: string; tool: string; toolOther: string; purpose: string;
  moed: string; reason: string; reasonOther: string; partner: string; partnerEmails: string[]; assignmentNo: number | null;
  custom: Record<string, string>;
};

// The upload form's answers, re-checked on the server. Answers that don't apply are dropped.
export function readDetails(body: Record<string, unknown>, questions: Question[], courses: string[], ownEmail: string) {
  const bad: string[] = [];
  const need = (ok: boolean, field: string) => { if (!ok) bad.push(field); };
  const options = (id: string) => questions.find(q => q.id === id)?.options.map(o => o.v) ?? [];

  const course = str(body.course), tool = str(body.tool), purpose = str(body.purpose);
  need(course === "Other" || courses.includes(course), "course");
  need(options("q_tool").includes(tool), "tool");
  need(purpose === "Exam prep" || purpose === "Assignment", "purpose");

  const moed = purpose === "Exam prep" ? str(body.moed) : "";
  if (purpose === "Exam prep") need(moed === "Moed A" || moed === "Moed B", "moed");
  const reason = moed === "Moed B" ? str(body.reason) : "";
  if (moed === "Moed B") need(options("q_reason").includes(reason), "reason");

  const partner = purpose === "Assignment" ? str(body.partner) : "";
  if (purpose === "Assignment") need(partner === "Yes" || partner === "No", "partner");
  const given = partner === "Yes" && Array.isArray(body.partnerEmails) ? body.partnerEmails : [];
  const partnerEmails = given.map(e => str(e).toLowerCase());
  if (partner === "Yes") {
    need(partnerEmails.length >= 1 && partnerEmails.length <= MAX_PARTNERS
      && new Set(partnerEmails).size === partnerEmails.length
      && partnerEmails.every(e => e.length <= 100 && isTechnion(e) && e !== ownEmail), "partnerEmails");
  }

  // The assignment's number is optional, and only asked for assignments: a whole number from 1 to 999.
  const givenNo = purpose === "Assignment" ? (typeof body.assignmentNo === "number" ? String(body.assignmentNo) : str(body.assignmentNo)) : "";
  const assignmentNo = givenNo === "" ? null : /^\d{1,3}$/.test(givenNo) && Number(givenNo) >= 1 ? Number(givenNo) : null;
  if (givenNo !== "") need(assignmentNo !== null, "assignmentNo");

  const details: Details = {
    course, courseOther: readOther(need, course, body.courseOther, "courseOther", true),
    tool, toolOther: readOther(need, tool, body.toolOther, "toolOther"),
    purpose, moed, reason, reasonOther: readOther(need, reason, body.reasonOther, "reasonOther"),
    partner, partnerEmails, assignmentNo,
    custom: readCustom(need, body.custom, questions, "Each upload"),
  };
  return { details, bad };
}
