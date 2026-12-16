// Student history tab: search a student code, see their conversations and how they compare.
// Uses only what the portal holds (no identities, no data from the earlier waves yet).

let hist={q:"",pid:null};

const hiNorm=v=>String(v||"").trim().toLowerCase().replace(/\s+/g,"");
const hiMatches=q=>{const n=hiNorm(q);return participants.filter(p=>!n||[p.code,p.short,p.pid].some(v=>hiNorm(v).includes(n)))};
const HI_MAX=50;
const hiSubs=pid=>submissions.filter(s=>s.pid===pid&&s.ok);
const hiShare=a=>{const w=vzSum(a.map(s=>s.studentWords+s.modelWords));return w?Math.round(vzSum(a.map(s=>s.studentWords))/w*100):null};

// What a student answered in the general questionnaire, in the researchers' language.
function hiAnswer(x,a){
 const v=a[x.id];if(v===undefined||v==="")return "—";
 const name=val=>val===OTHER&&a[x.id+"_other"]?`Other: ${a[x.id+"_other"]}`:(x.opts.find(o=>o.v===val)?.en??val);
 return Array.isArray(v)?v.map(name).join(", "):x.type==="choice"?name(v):String(v);
}
function hiSurvey(p){
 const qs=questions.filter(x=>x.scope==="Survey"&&x.type!=="note"&&(!x.retired||(p.survey||{})[x.id]!==undefined));
 if(!qs.length)return "";
 return `<div class="panel stack"><h3>General questionnaire</h3>${p.survey?`<div class="tablewrap"><table><thead><tr><th>Question</th><th>Answer</th></tr></thead><tbody>
  ${qs.map(x=>`<tr><td>${esc(x.text.en)}</td><td>${esc(hiAnswer(x,p.survey))}</td></tr>`).join("")}</tbody></table></div>`:`<p class="muted">Not completed yet.</p>`}</div>`;
}
// Who this student worked with: partners they named on their own conversations, and conversations where others named them.
const hiCode=pid=>{const x=participants.find(y=>y.pid===pid);return x?x.short||x.pid:pid};
function hiPartners(chosen){
 const mine=hiSubs(chosen.pid).filter(s=>s.partner==="Yes"),by=new Map();
 const row=pid=>{if(!by.has(pid))by.set(pid,{named:0,namedMe:0});return by.get(pid)};
 mine.forEach(s=>partnerPids(s).forEach(pid=>row(pid).named++));
 submissions.filter(s=>s.ok&&s.pid!==chosen.pid&&s.partner==="Yes"&&partnerPids(s).includes(chosen.pid)).forEach(s=>row(s.pid).namedMe++);
 const unreg=mine.reduce((n,s)=>n+partnerUnreg(s).length,0);
 if(!by.size&&!unreg)return `<div class="panel stack"><h3>Partners</h3><p class="muted">No joint conversations.</p></div>`;
 return `<div class="panel stack"><h3>Partners</h3><div class="tablewrap"><table><thead><tr><th>Student</th><th class="num">Conversations where this student named them</th><th class="num">Conversations where they named this student</th></tr></thead><tbody>
  ${[...by].map(([pid,c])=>`<tr><td><button class="linkbtn mono" data-hi-open="${esc(pid)}">${esc(hiCode(pid))}</button></td><td class="num">${c.named}</td><td class="num">${c.namedMe}</td></tr>`).join("")}</tbody></table></div>
  ${unreg?`<p class="muted vsub">${unreg} partner${unreg===1?"":"s"} named on this student's conversations ${unreg===1?"has":"have"} not registered in the portal.</p>`:""}</div>`;
}
function hiProfile(chosen){
 if(!chosen)return `<p class="muted">Choose a student above. The list narrows as you type.</p>`;
 const subs=hiSubs(chosen.pid),all=participants.map(x=>hiSubs(x.pid)).filter(a=>a.length);
 const med=f=>all.length?vzNum(vzMed(all.map(f))):"—";
 const tile=(k,v,sub)=>`<div class="stat"><div class="k">${k}</div><div class="v">${v}</div>${sub?`<div class="muted vsub">${sub}</div>`:""}</div>`;
 const r=rounds.find(x=>x.id===chosen.joined);
 const share=hiShare(subs);
 return `<div class="stack">
  <div class="panel stack"><div><h3 class="mono" title="${esc(chosen.code||"")}">${esc(chosen.short||chosen.pid)}</h3>
   <p class="muted vsub mono" style="overflow-wrap:anywhere">${esc(chosen.code||chosen.pid)}</p></div>
   <h4>Profile</h4>
   <div class="tablewrap"><table><thead><tr><th>Faculty</th><th>Year</th><th>GPA</th><th>Took part in research before</th><th>Joined</th><th>Grades consent</th><th>Recontact</th></tr></thead><tbody><tr><td>${esc(chosen.faculty)}${chosen.facultyOther?": "+esc(chosen.facultyOther):""}</td><td>${esc(chosen.year)}${chosen.yearOther?": "+esc(chosen.yearOther):""}</td><td>${esc(chosen.gpa)}</td><td>${esc(chosen.prev||"—")}</td><td>${esc(r?anRoundName(r):chosen.joined||"—")}</td><td>${chosen.consentGrades?"Yes":"No"}</td><td>${chosen.recontact?"Yes":"No"}</td></tr></tbody></table></div></div>
  ${hiSurvey(chosen)}
  ${hiPartners(chosen)}
  ${subs.length?`<div class="stats">
   ${tile("Conversations",subs.length,`Median participant: ${med(a=>a.length)}`)}
   ${tile("Student turns",vzNum(vzSum(subs.map(s=>s.studentTurns))),`Median participant: ${med(a=>vzSum(a.map(s=>s.studentTurns)))}`)}
   ${tile("AI turns",vzNum(vzSum(subs.map(s=>s.modelTurns))),`Median participant: ${med(a=>vzSum(a.map(s=>s.modelTurns)))}`)}
   ${tile("Words",vzNum(vzSum(subs.map(s=>s.studentWords+s.modelWords))),`Median participant: ${med(a=>vzSum(a.map(s=>s.studentWords+s.modelWords)))}`)}
   ${tile("Student share of words",share===null?"—":share+"%",`All participants: ${hiShare(all.flat())??"—"}%`)}
  </div>
  <div class="tablewrap"><table><thead><tr><th>File name</th><th>Uploaded</th><th>Course</th><th>AI tool</th><th>Purpose</th><th>Exam sitting</th><th class="num">Student turns</th><th class="num">AI turns</th><th class="num">Words</th><th>Joint</th><th>PDF</th><th>Warnings</th></tr></thead><tbody>
  ${subs.slice().reverse().map(s=>`<tr><td class="mono">${esc(s.file)}</td><td class="mono">${esc(s.date)}</td><td>${esc(s.course)} <span class="muted">${esc(courseName(s.course))}${s.courseText?": "+esc(s.courseText):""}</span></td><td>${esc(s.tool)}${s.toolOther?": "+esc(s.toolOther):""}</td><td>${esc(s.purpose)}${s.assignmentNo?" "+s.assignmentNo:""}</td><td>${s.purpose==="Exam prep"?esc(s.moed):"—"}</td><td class="num">${s.studentTurns}</td><td class="num">${s.modelTurns}</td><td class="num">${vzNum(s.studentWords+s.modelWords)}</td><td>${s.partner==="Yes"?esc(["Yes",...partnerPids(s).map(hiCode)].join(" · ")):esc(s.partner||"—")}</td><td>${s.pdf?"Yes":"—"}</td><td>${(s.warnings||[]).length?esc(s.warnings.join("; ")):"—"}</td></tr>`).join("")}
  </tbody></table></div>`:`<div class="panel"><p class="muted">This participant has not uploaded any conversations yet.</p></div>`}
 </div>`;
}
function historyView(){
 const p=hist.pid&&participants.find(x=>x.pid===hist.pid);
 return `<div class="stack"><p class="muted">Look up one student by code. Only portal data is shown; the earlier waves are not included yet. Names and emails are never shown here.</p>
  <div class="vfilters"><label class="f" style="flex:1 1 280px;max-width:420px"><span class="lt">Student code</span><span class="ctl"><span class="combo" style="display:block"><input type="text" id="hi-q" dir="ltr" role="combobox" aria-expanded="false" aria-controls="hi-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Start typing a code, e.g. P_1a2b" value="${esc(p?p.short||p.pid:hist.q)}"><ul id="hi-list" role="listbox" hidden></ul></span></span></label></div>
  <div id="hi-out" class="stack">${hiProfile(p)}</div></div>`;
}
// Shows a student (or the hint) and makes the partner codes open that partner's page.
function hiShow(p){
 $("#hi-out").innerHTML=hiProfile(p);
 document.querySelectorAll("[data-hi-open]").forEach(b=>b.onclick=()=>{const q=participants.find(x=>x.pid===b.dataset.hiOpen);if(!q)return;hist.pid=q.pid;hist.q=q.short||q.pid;$("#hi-q").value=hist.q;hiShow(q);window.scrollTo({top:0})});
}
function bindHistory(){
 const inp=$("#hi-q"),list=$("#hi-list");let active=-1;
 const items=()=>[...list.querySelectorAll("[data-v]")];
 const close=()=>{list.hidden=true;inp.setAttribute("aria-expanded","false");inp.removeAttribute("aria-activedescendant");active=-1};
 const mark=i=>{const all=items();if(!all.length)return;active=(i+all.length)%all.length;all.forEach((li,k)=>li.setAttribute("aria-selected",k===active));inp.setAttribute("aria-activedescendant",all[active].id);all[active].scrollIntoView({block:"nearest"})};
 const open=()=>{
  const hits=hiMatches(hist.pid?"":inp.value),count=pid=>hiSubs(pid).length;
  list.innerHTML=hits.slice(0,HI_MAX).map(p=>`<li role="option" id="hi-${p.pid}" data-v="${p.pid}" aria-selected="false"><bdi class="mono">${esc(p.short||p.pid)}</bdi> <span class="muted">· ${count(p.pid)} conversation${count(p.pid)===1?"":"s"}</span></li>`).join("")
   +(hits.length>HI_MAX?`<li class="none" role="presentation">${hits.length-HI_MAX} more. Keep typing to narrow the list.</li>`:"")
   +(hits.length?"":`<li class="none" role="presentation">${participants.length?"No student code matches.":"No participants yet."}</li>`);
  list.hidden=false;inp.setAttribute("aria-expanded","true");active=-1};
 const pick=pid=>{const p=participants.find(x=>x.pid===pid);hist.pid=pid;hist.q=p.short||p.pid;inp.value=hist.q;close();hiShow(p)};
 inp.onfocus=inp.onclick=()=>{open();inp.select()};
 inp.oninput=()=>{hist.pid=null;hist.q=inp.value;hiShow(null);open()};
 inp.onblur=close;
 inp.onkeydown=e=>{
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();if(list.hidden)open();mark(active<0?(e.key==="ArrowDown"?0:-1):active+(e.key==="ArrowDown"?1:-1))}
  else if(e.key==="Enter"&&!list.hidden&&active>=0){e.preventDefault();pick(items()[active].dataset.v)}
  else if(e.key==="Escape")close()};
 // mousedown (not click) so the choice registers before the input loses focus
 if(hist.pid){const p=participants.find(x=>x.pid===hist.pid);if(p)hiShow(p)}
 list.onmousedown=e=>e.preventDefault();
 list.onclick=e=>{e.preventDefault();const li=e.target.closest("[data-v]");if(li)pick(li.dataset.v)};
}
