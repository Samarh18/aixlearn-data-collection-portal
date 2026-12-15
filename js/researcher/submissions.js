// Submissions tab.

function partnerCell(s){
 if(s.partner!=="Yes")return s.partner||"—";
 const pids=partnerPids(s),other=partnerUnreg(s),k="partner:"+s.sid;
 const hidden=!other.length?"":revealed[k]?` <span class="idshown"><span class="muted">${other.map(esc).join(", ")}</span> <button class="linkbtn" data-partner="${s.sid}">Hide</button></span>`:` · ${other.length} not registered <button class="linkbtn" data-partner="${s.sid}">Show identity</button>`;
 return ["Yes",...pids].join(" · ")+hidden;
}
const srcName=s=>({"qualtrics-feb":"Pre-portal · Feb 2026","qualtrics-july":"Pre-portal · July 2026",moodle:"Pre-portal · Moodle"})[s.source]+(s.task?" · "+s.task:"");
// Filters for this tab (they stay while you move between tabs).
const sub=newFilter();
const subList=()=>convPick(sub);
const subGroup=()=>{const l=subList();return{sids:l.map(s=>s.sid),pids:[...new Set(l.map(s=>s.pid))],withPdf:l.filter(s=>s.pdf).map(s=>s.sid)}};
function subTable(){
 return `<div class="tablewrap"><table><thead><tr><th>File name</th><th>Source</th><th>Participant</th><th>Course</th><th>AI tool</th><th>Purpose</th><th>Period</th><th>Uploaded</th><th>Validation</th><th>Assignment PDF</th><th>Joint submission</th></tr></thead><tbody>
 ${subList().slice().reverse().map(s=>`<tr style="cursor:pointer" data-pv="${s.sid}"><td class="mono">${esc(s.file)}</td><td>${s.prePortal?`<span class="chip neutral">${esc(srcName(s))}</span>`:"Portal"}</td><td class="mono">${esc(s.short||s.pid)}</td><td>${esc(s.course)} <span class="muted">${esc(courseName(s.course))}${s.courseText?": "+esc(s.courseText):""}</span></td><td>${esc(s.tool)}${s.toolOther?": "+esc(s.toolOther):""}</td><td>${esc(s.purpose)}${s.assignmentNo?" "+s.assignmentNo:""}${s.purposeOther?": "+esc(s.purposeOther):""}</td><td>${s.purpose==="Exam prep"?s.moed:"—"}</td><td class="mono">${s.date}</td><td>${s.ok?`<span class="chip ok">${s.turns} messages</span>`:`<span class="chip err">${esc(s.error)}</span>`}</td><td class="mono">${s.pdf?esc(s.pdf.name):"—"}</td><td>${partnerCell(s)}</td></tr>`).join("")}
 </tbody></table></div>`;
}
// The counter and the table: redrawn on their own when a filter changes.
function subOut(){
 const l=subList(),people=new Set(l.map(s=>s.pid)).size,pdfs=l.filter(s=>s.pdf).length;
 return `<p class="muted" aria-live="polite"><b>${vzNum(l.length)}</b> of ${vzNum(submissions.length)} conversations · <b>${vzNum(people)}</b> student${people===1?"":"s"}${pdfs?` · ${vzNum(pdfs)} assignment PDF${pdfs===1?"":"s"}`:""}</p>${subTable()}`;
}
function subView(){
 const p=preview&&submissions.find(s=>s.sid===preview);
 return `<div class="stack"><div class="sectionhead"><p class="muted">Choose a group with the filters, then download exactly what is shown. Click a row to preview the transcript.</p>
  <div class="note"><b>File names:</b> <span class="mono">AIX-S0001-P_5f0ee248-104031.txt</span> = project · file number · student code · course number (<span class="mono">other</span> if the course isn't listed). Assignment PDFs end in <span class="mono">-assignment.pdf</span>.</div></div>
 ${p?`<div class="panel stack"><div class="sectionhead"><h3>${esc(p.file)}</h3><button class="linkbtn" id="pv-close">Close</button></div>
  <p class="muted">${esc(p.course)} ${esc(courseName(p.course))}${p.courseText?": "+esc(p.courseText):""} · ${esc(p.tool)} · ${esc(p.purpose)}${p.purpose==="Exam prep"?" · "+p.moed:""}${p.reason?" · "+esc(p.reason):""} · ${p.ok?p.turns+" messages":"Failed: "+esc(p.error)}${p.pdf?" · "+esc(p.pdf.name):""}</p><div class="transcript">${p.text.split(/\r?\n/).filter(l=>l.trim()).map(l=>{const m=l.match(/^([^:]{1,24}):(.*)$/);return m?`<div class="${/^user$/i.test(m[1].trim())?"":"ai"}"><span class="who">${esc(m[1])}:</span>${esc(m[2])}</div>`:`<div>${esc(l)}</div>`}).join("")}</div></div>`:""}
 ${convFilters(sub,"sub")}
 <div class="panel stack"><div><h3>Download what is shown</h3><p class="muted vsub">Students appear only as their code. The assignments list links each PDF to its student code, course, round, date and assignment number. The PDFs are files students uploaded and are not virus-scanned, so open them with care.</p></div>${dlButtons(["conversations","turns","files","assignments","pdfs"])}</div>
 <div id="sub-out" class="stack">${subOut()}</div></div>`;
}
function bindSubRows(){
 document.querySelectorAll("[data-partner]").forEach(b=>b.onclick=async e=>{e.stopPropagation();const id=b.dataset.partner,k="partner:"+id;
  if(LIVE&&!revealed[k]){const r=await api("POST","/research/partners/"+id,{});if(!r.ok)return toast("Couldn't show these addresses.");submissions.find(s=>s.sid===id).unregistered=r.data.emails}
  revealed[k]=!revealed[k];if(revealed[k])toast(`Partner identity shown for ${id}. Logged.`);render()});
 document.querySelectorAll("[data-pv]").forEach(tr=>tr.onclick=async()=>{const id=tr.dataset.pv;
  if(LIVE){const r=await api("GET",`/research/submissions/${id}/text`);if(!r.ok)return toast("Couldn't open this file.");submissions.find(s=>s.sid===id).text=r.data.text}
  preview=id;render();window.scrollTo({top:0})});
 }
function bindSubmissions(){
 bindSubRows();
 bindConvFilters("sub",sub,()=>{$("#sub-out").innerHTML=subOut();bindSubRows()});
 bindDownloads(["conversations","turns","files","assignments","pdfs"],subGroup);
 $("#pv-close")&&($("#pv-close").onclick=()=>{preview=null;render()});
}
