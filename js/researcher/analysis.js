// Analysis tab: pick a group with the filters, see how those conversations look.
// Counts come from the file check, so only accepted conversations with counts are included.

let an={round:"",course:"",tool:"",purpose:"",moed:"",from:"",to:""};
const AN_MIN_COURSE_PARTICIPANTS=3,AN_TOP_COURSES=10;
const AN_STUDENT="var(--v-s1)",AN_MODEL="var(--v-s2)";

const anRoundName=r=>typeof r.name==="string"?r.name:(r.name&&r.name.en)||r.id;
const anPool=()=>submissions.filter(s=>s.ok&&typeof s.studentTurns==="number");
const anPick=()=>anPool().filter(s=>(!an.round||s.round===an.round)&&(!an.course||s.course===an.course)&&(!an.tool||s.tool===an.tool)
 &&(!an.purpose||s.purpose===an.purpose)&&(!an.moed||s.moed===an.moed)&&(!an.from||s.date>=an.from)&&(!an.to||s.date<=an.to));

function anFilters(){
 const pool=anPool(),uniq=f=>[...new Set(pool.map(f).filter(Boolean))].sort();
 const sel=(k,label,opts)=>`<label class="f"><span class="lt">${label}</span><span class="ctl"><select data-an="${k}"><option value="">All</option>${opts.map(([v,l])=>`<option value="${esc(v)}"${an[k]===v?" selected":""}>${esc(l)}</option>`).join("")}</select></span></label>`;
 return `<div class="vfilters">
  ${sel("round","Round",rounds.filter(r=>pool.some(s=>s.round===r.id)).map(r=>[r.id,anRoundName(r)]))}
  ${sel("course","Course",uniq(s=>s.course).map(c=>[c,c==="other"?"Other":`${c} ${courseName(c)}`]))}
  ${sel("tool","AI tool",uniq(s=>s.tool).map(t=>[t,t]))}
  ${sel("purpose","Purpose",uniq(s=>s.purpose).map(p=>[p,p]))}
  ${sel("moed","Exam sitting",uniq(s=>s.moed).map(m=>[m,m]))}
  <label class="f"><span class="lt">From</span><span class="ctl"><input type="date" data-an="from" value="${esc(an.from)}"></span></label>
  <label class="f"><span class="lt">To</span><span class="ctl"><input type="date" data-an="to" value="${esc(an.to)}"></span></label>
  <button class="linkbtn" id="an-clear">Clear filters</button></div>`;
}

const anTop=(counts,n)=>[...counts.entries()].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(b[0])).slice(0,n);
const anCount=items=>{const m=new Map();items.forEach(x=>m.set(x,(m.get(x)||0)+1));return m};
const anPanel=(title,sub,body)=>`<div class="panel stack"><div><h3>${title}</h3>${sub?`<p class="muted vsub">${sub}</p>`:""}</div>${body}</div>`;
const anSummary=a=>a.length?`n = ${vzNum(a.length)} · mean ${vzNum(vzAvg(a))} · median ${vzNum(vzMed(a))}`:"";

function anBody(){
 const list=anPick();
 if(!list.length)return `<div class="panel"><p class="muted">${anPool().length?"No conversations match these filters.":"There are no analysed conversations yet. They appear here once students upload."}</p></div>`;
 const byPerson=new Map();list.forEach(s=>{const p=byPerson.get(s.pid)||{turns:0,words:0,sw:0,mw:0};p.turns+=s.turns;p.words+=s.studentWords+s.modelWords;p.sw+=s.studentWords;p.mw+=s.modelWords;byPerson.set(s.pid,p)});
 const people=[...byPerson.values()],totalWords=vzSum(list.map(s=>s.studentWords+s.modelWords));
 const turnsC=list.map(s=>s.turns),wordsC=list.map(s=>s.studentWords+s.modelWords);
 const shares=people.filter(p=>p.words>0).map(p=>p.sw/p.words*100);

 const tools=[...new Set(list.map(s=>s.tool))].map(t=>{const x=list.filter(s=>s.tool===t);return[`${t} (n=${x.length})`,vzAvg(x.map(s=>s.studentTurns)),vzAvg(x.map(s=>s.modelTurns)),x.length]}).sort((a,b)=>b[3]-a[3]);
 const courseGroups=[...new Set(list.map(s=>s.course))].map(c=>{const x=list.filter(s=>s.course===c);return{c,n:x.length,people:new Set(x.map(s=>s.pid)).size}}).filter(g=>g.people>=AN_MIN_COURSE_PARTICIPANTS).sort((a,b)=>b.n-a.n).slice(0,AN_TOP_COURSES);
 const hidden=new Set(list.map(s=>s.course)).size-courseGroups.length;
 const purposeRows=[["Exam prep · Moed A",s=>s.purpose==="Exam prep"&&s.moed==="Moed A"],["Exam prep · Moed B",s=>s.purpose==="Exam prep"&&s.moed==="Moed B"],["Assignment",s=>s.purpose==="Assignment"]].map(([l,f])=>[l,list.filter(f).length]).filter(r=>r[1]);
 const fmtRows=[["A · turn markers",list.filter(s=>s.format==="A").length],["B · speaker labels",list.filter(s=>s.format==="B").length]].filter(r=>r[1]);
 const labels=k=>anTop(anCount(list.flatMap(s=>s[k]||[])),10);
 const warn=anTop(anCount(list.flatMap(s=>s.warnings||[])),10);

 return `<div class="stack">
  <div class="stats">
   <div class="stat"><div class="k">Conversations</div><div class="v">${vzNum(list.length)}</div></div>
   <div class="stat"><div class="k">Participants</div><div class="v">${vzNum(people.length)}</div></div>
   <div class="stat"><div class="k">Student turns</div><div class="v">${vzNum(vzSum(list.map(s=>s.studentTurns)))}</div></div>
   <div class="stat"><div class="k">Model turns</div><div class="v">${vzNum(vzSum(list.map(s=>s.modelTurns)))}</div></div>
   <div class="stat"><div class="k">Words</div><div class="v">${vzNum(totalWords)}</div></div>
   <div class="stat"><div class="k">Median turns per conversation</div><div class="v">${vzNum(vzMed(turnsC))}</div></div>
  </div>
  <div class="vgrid">
   ${anPanel("Turns per conversation",anSummary(turnsC),vzHist(turnsC,{unit:" turns"}))}
   ${anPanel("Words per conversation",anSummary(wordsC),vzHist(wordsC,{unit:" words"}))}
   ${anPanel("Turns per participant","All of a participant's conversations in this group, added up. "+anSummary(people.map(p=>p.turns)),vzHist(people.map(p=>p.turns),{unit:" turns"}))}
   ${anPanel("Words per participant",anSummary(people.map(p=>p.words)),vzHist(people.map(p=>p.words),{unit:" words"}))}
  </div>
  ${anPanel("Student share of words",`Per participant, the percentage of their words that came from them rather than the AI. Overall: ${totalWords?vzNum(vzSum(list.map(s=>s.studentWords))/totalWords*100,0):0}%. ${anSummary(shares)}`,vzHist(shares,{unit:"%",fixed:{step:10,count:10}}))}
  <div class="vgrid">
   ${anPanel("By AI tool","Average turns per conversation, from the student and from the AI.",vzPairs(tools.map(t=>t.slice(0,3)),[["Student",AN_STUDENT],["AI",AN_MODEL]]))}
   ${anPanel("By course",`Conversations per course, the ${AN_TOP_COURSES} largest with at least ${AN_MIN_COURSE_PARTICIPANTS} participants.${hidden>0?` ${hidden} other ${hidden===1?"course is":"courses are"} left out.`:""}`,vzBars(courseGroups.map(g=>[g.c==="other"?"Other":`${g.c} ${courseName(g.c)}`,g.n,`${g.people} participants`])))}
   ${anPanel("Purpose and exam sitting","Conversations in each group.",vzBars(purposeRows))}
   ${anPanel("File format","How the uploaded files marked who was speaking.",vzBars(fmtRows))}
   ${anPanel("Speaker labels, student","The 10 most used labels for the student's turns.",vzBars(labels("studentLabels")))}
   ${anPanel("Speaker labels, AI","The 10 most used labels for the AI's turns.",vzBars(labels("modelLabels")))}
   ${anPanel("Warnings from the file check","Files are accepted with these notes. The 10 most common.",warn.length?vzBars(warn):`<p class="muted">No warnings.</p>`)}
  </div>
 </div>`;
}

function analysisView(){
 return `<div class="stack viz"><p class="muted">Choose a group with the filters. Everything below describes only that group.</p>${anFilters()}<div id="an-out" class="stack">${anBody()}</div></div>`;
}
function bindAnalysis(){
 document.querySelectorAll("[data-an]").forEach(el=>el.onchange=()=>{an[el.dataset.an]=el.value;$("#an-out").innerHTML=anBody()});
 $("#an-clear").onclick=()=>{an={round:"",course:"",tool:"",purpose:"",moed:"",from:"",to:""};render()};
}
