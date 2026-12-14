// Small lookups over courses and submissions.

const courseName=n=>{const c=courses.find(c=>c.num===n);return c?c.name:"Other"};
const cName=n=>{const c=courses.find(c=>c.num===n);return c?(lang==="en"?c.name:c.he):lbl("Other")};
// One ticket per accepted conversation, plus one per different assignment PDF per student.
// The PDF ticket sits on the earliest submission that still has that file.
const pdfCounted=(pid,id)=>submissions.some(x=>x.ok&&x.pid===pid&&x.pdf&&x.pdf.id===id);
const earnsPdf=s=>!!s.pdf&&submissions.find(x=>x.ok&&x.pid===s.pid&&x.pdf&&x.pdf.id===s.pdf.id)===s;
const ticketsFor=s=>s.ok?1+(earnsPdf(s)?1:0):0;
// Registered partners appear to researchers as participant ids. Other emails stay behind "Show identity".
const partnerRec=e=>participants.find(p=>!p.withdrawn&&p.email.toLowerCase()===e);
// From the server, researchers get ids and a count; addresses arrive only after "Show identity".
const partnerPids=s=>s.partnerPids||(s.partnerEmails||[]).map(e=>partnerRec(e)?.pid).filter(Boolean);
const partnerUnreg=s=>s.unregistered||(s.unregisteredCount!=null?Array(s.unregisteredCount).fill(""):(s.partnerEmails||[]).filter(e=>!partnerRec(e)));
const pdfName=s=>`AIX-${s.sid}-${s.pid}-${s.course}-assignment.pdf`;
const courseHtml=s=>s.course==="other"?`${esc(lbl("Other"))}${s.courseText?` <span class="muted">${esc(s.courseText)}</span>`:""}`:`<bdi>${esc(s.course)}</bdi> <span class="muted">${esc(cName(s.course))}</span>`;
const ticketTotal=pid=>submissions.filter(s=>s.pid===pid&&!s.prePortal).reduce((a,s)=>a+ticketsFor(s),0);
