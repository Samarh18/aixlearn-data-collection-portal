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
// Agreeing to share the grades earns one more ticket (not for people from earlier waves, who never saw the offer).
const gradesTicket=pid=>{const p=S.me&&S.me.pid===pid?S.me:participants.find(x=>x.pid===pid);return p&&p.consentGrades&&!p.legacySource&&!p.withdrawn?1:0};
const surveyTicket=pid=>{const p=S.me&&S.me.pid===pid?S.me:participants.find(x=>x.pid===pid);return p&&p.surveyTicket&&!p.legacySource&&!p.withdrawn?1:0};
const ticketTotal=pid=>submissions.filter(s=>s.pid===pid&&!s.prePortal).reduce((a,s)=>a+ticketsFor(s),0)+gradesTicket(pid)+surveyTicket(pid);

// For analysis, "Other" is replaced by what the student typed (empty text stays "Other").
const typedText=t=>String(t||"").trim().replace(/\s+/g," ");
const courseKey=s=>s.course!=="other"?s.course:(typedText(s.courseText)||"other");
const courseLabel=k=>k==="other"?"Other (no text)":courses.some(c=>c.num===k)?`${k} ${courseName(k)}`:k;
const toolKey=s=>s.tool!=="Other"?s.tool:(typedText(s.toolOther)||"Other");
const toolLabel=k=>k==="Other"?"Other (no text)":k;
// The wave that is open now (the newest one), or nothing.
const liveWave=()=>rounds.filter(r=>r.open).sort((a,b)=>String(b.opens).localeCompare(String(a.opens)))[0]||null;
// Rows for a question with an "Other" choice: the typed answers are counted instead of "Other".
function otherRows(opts,given,typed,fmt){
 const counts=anCount(given),rows=[];
 for(const o of opts){
  if(o.v!=="Other"){rows.push([fmt(o),counts.get(o.v)||0]);continue}
  const texts=anCount(typed.map(typedText).filter(Boolean)),withText=[...texts.values()].reduce((a,b)=>a+b,0),blank=(counts.get("Other")||0)-withText;
  [...texts.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).forEach(([t,n])=>rows.push([t,n]));
  if(blank>0)rows.push(["Other (no text)",blank]);
  if(!texts.size&&blank<=0)rows.push([fmt(o),0]);
 }
 return rows;
}
