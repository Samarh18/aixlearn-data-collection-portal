// Analysis tab: pick a group with the filters, see how those conversations look.
// Counts come from the file check, so only accepted conversations with counts are included.

let an={round:"",course:"",tool:"",purpose:"",moed:"",from:"",to:""};
const AN_MIN_COURSE_PARTICIPANTS=3,AN_TOP_COURSES=10;
const AN_STUDENT="var(--v-s1)",AN_MODEL="var(--v-s2)";

const anRoundName=r=>typeof r.name==="string"?r.name:(r.name&&r.name.en)||r.id;
const anPool=()=>submissions.filter(s=>s.ok&&typeof s.studentTurns==="number");
const anPick=()=>anPool().filter(s=>(!an.round||s.round===an.round)&&(!an.course||courseKey(s)===an.course)&&(!an.tool||toolKey(s)===an.tool)
 &&(!an.purpose||s.purpose===an.purpose)&&(!an.moed||s.moed===an.moed)&&(!an.from||s.date>=an.from)&&(!an.to||s.date<=an.to));

function anFilters(){
 const pool=anPool(),uniq=f=>[...new Set(pool.map(f).filter(Boolean))].sort();
 const sel=(k,label,opts)=>`<label class="f"><span class="lt">${label}</span><span class="ctl"><select data-an="${k}"><option value="">All</option>${opts.map(([v,l])=>`<option value="${esc(v)}"${an[k]===v?" selected":""}>${esc(l)}</option>`).join("")}</select></span></label>`;
 return `<div class="vfilters">
  ${sel("round","Round",rounds.filter(r=>pool.some(s=>s.round===r.id)).map(r=>[r.id,anRoundName(r)]))}
  ${sel("course","Course",uniq(courseKey).map(c=>[c,courseLabel(c)]))}
  ${sel("tool","AI tool",uniq(toolKey).map(t=>[t,toolLabel(t)]))}
  ${sel("purpose","Purpose",uniq(s=>s.purpose).map(p=>[p,p]))}
  ${sel("moed","Exam sitting",uniq(s=>s.moed).map(m=>[m,m]))}
  <label class="f"><span class="lt">From</span><span class="ctl"><input type="date" data-an="from" value="${esc(an.from)}"></span></label>
  <label class="f"><span class="lt">To</span><span class="ctl"><input type="date" data-an="to" value="${esc(an.to)}"></span></label>
  <button class="linkbtn" id="an-clear">Clear filters</button></div>`;
}

const anTop=(counts,n)=>[...counts.entries()].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(b[0])).slice(0,n);
const anCount=items=>{const m=new Map();items.forEach(x=>m.set(x,(m.get(x)||0)+1));return m};
// A section that can be folded away with its heading; it stays folded when the filters change.
const anOpen={};
const anSection=(key,title,body)=>`<details class="vsec" data-sec="${key}"${anOpen[key]===false?"":" open"}><summary><h3>${title}</h3></summary>${body}</details>`;
const anPanel=(title,sub,body)=>`<div class="panel stack"><div><h3>${title}</h3>${sub?`<p class="muted vsub">${sub}</p>`:""}</div>${body}</div>`;
const anSummary=a=>a.length?`n = ${vzNum(a.length)} · mean ${vzNum(vzAvg(a))} · median ${vzNum(vzMed(a))}`:"";

// One panel per question asked with every conversation: how many chose each answer in this group.
// When the answers are the numbers 1 to 5 (a scale), the average is shown too.
function anQuestions(list){
 const panels=questions.filter(x=>!x.core&&x.scope==="Each upload"&&x.type==="choice").map(x=>{
  const given=list.map(s=>(s.custom||{})[x.id]).filter(v=>v!==undefined&&v!=="");
  if(!given.length)return "";
  const scale=x.opts.every(o=>/^\d+$/.test(o.v)),counts=anCount(given);
  const typed=list.filter(s=>(s.custom||{})[x.id]==="Other").map(s=>(s.custom||{})[x.id+"_other"]);
  const rows=otherRows(x.opts,given,typed,o=>(scale?o.v+" · ":"")+o.en).map(([l,n])=>[l,n,Math.round(n/given.length*100)+"%"]);
  const mean=scale?given.reduce((a,v)=>a+Number(v),0)/given.length:null;
  return anPanel(esc(x.text.en)+(x.retired?' <span class="chip neutral">Retired</span>':""),`n = ${vzNum(given.length)}${mean===null?"":` · average ${vzNum(mean)} (1 = lowest, ${x.opts.length} = highest)`}`,vzBars(rows));
 }).join("");
 return panels?anSection("perconv","Questions asked with each conversation",`<div class="vgrid">${panels}</div>`):"";
}
// Who the students are: the profile answers (and any profile questions you added) of everyone who signed up.
function anProfile(people){
 if(!people.length)return "";
 const n=people.length,pct=c=>Math.round(c/n*100)+"%";
 const q=id=>questions.find(x=>x.id===id);
 const choice=(id,get,other,title)=>{const x=q(id);if(!x)return "";
  const given=people.map(get).filter(v=>v!==undefined&&v!==null&&v!=="");
  if(!given.length)return "";
  const rows=otherRows(x.opts,given,other?people.filter(p=>get(p)==="Other").map(other):[],o=>o.en).map(([l,c])=>[l,c,pct(c)]);
  return anPanel(title||esc(x.text.en),`n = ${vzNum(given.length)} participant${given.length===1?"":"s"}`,vzBars(rows))};
 const yesNo=(title,f)=>anPanel(title,`n = ${vzNum(n)} participants`,vzBars([["Yes",people.filter(f).length],["No",people.filter(p=>!f(p)).length]].map(([l,c])=>[l,c,pct(c)])));
 const gpa=people.map(p=>p.gpa).filter(v=>typeof v==="number");
 const added=questions.filter(x=>!x.core&&x.scope==="Profile"&&x.type==="choice").map(x=>choice(x.id,p=>(p.custom||{})[x.id],p=>(p.custom||{})[x.id+"_other"])).join("");
 return anSection("profile","Profile answers",`<div class="vgrid">
  ${choice("q_faculty",p=>p.faculty,p=>p.facultyOther,"Faculty")}
  ${choice("q_year",p=>p.year,p=>p.yearOther,"Year of study")}
  ${anPanel("Grade average (GPA)",anSummary(gpa),vzHist(gpa,{fixed:{step:10,count:10}}))}
  ${choice("q_prev",p=>p.prev,null,"Took part in the study before")}
  ${yesNo("Agreed to share grades",p=>p.consentGrades)}
  ${yesNo("Agreed to be contacted again",p=>p.recontact)}
  ${added}</div>`);
}
// The general questionnaire, for everyone who has answered it.
function anSurvey(all){
 const people=all.filter(p=>p.survey);
 const panels=questions.filter(x=>x.scope==="Survey"&&(x.type==="choice"||x.type==="multi")).map(x=>{
  const given=people.map(p=>p.survey[x.id]).filter(v=>v!==undefined&&v!==""&&!(Array.isArray(v)&&!v.length));
  if(!given.length)return "";
  const counts=anCount(given.flat()),n=given.length;
  const typed=people.filter(p=>[].concat(p.survey[x.id]||[]).includes("Other")).map(p=>p.survey[x.id+"_other"]);
  const rows=otherRows(x.opts,given.flat(),typed,o=>o.en).map(([l,c])=>[l,c,Math.round(c/n*100)+"%"]);
  return anPanel(esc(x.text.en)+(x.retired?' <span class="chip neutral">Retired</span>':""),`n = ${vzNum(n)} participant${n===1?"":"s"}${x.type==="multi"?" · several answers allowed, so the percentages add up to more than 100":""}`,vzBars(rows));
 }).join("");
 return panels?anSection("survey","General questionnaire",`<div class="vgrid">${panels}</div>`):"";
}
// Everyone who signed up (the round filter applies), whether or not they have uploaded anything.
function anParticipants(){
 const people=participants.filter(p=>!an.round||p.joined===an.round);
 if(!people.length)return `<h3>Participants</h3><div class="panel"><p class="muted">${participants.length?"No participants joined in this round.":"No participants yet. They appear here once students sign up."}</p></div>`;
 return `<h3>Participants</h3><p class="muted vsub">${vzNum(people.length)} signed up${an.round?" in this round":""}, whether or not they have uploaded anything. Only the round filter applies here.</p>${anProfile(people)}${anSurvey(people)}`;
}
function anBody(){
 const list=anPick(),ps=anParticipants();
 if(!list.length)return `<div class="stack">${ps}${anSection("conv","Conversations",`<div class="panel"><p class="muted">${anPool().length?"No conversations match these filters.":"There are no analysed conversations yet. They appear here once students upload."}</p></div>`)}</div>`;
 const byPerson=new Map();list.forEach(s=>{const p=byPerson.get(s.pid)||{turns:0,words:0,sw:0,mw:0};p.turns+=s.turns;p.words+=s.studentWords+s.modelWords;p.sw+=s.studentWords;p.mw+=s.modelWords;byPerson.set(s.pid,p)});
 const people=[...byPerson.values()],totalWords=vzSum(list.map(s=>s.studentWords+s.modelWords));
 const turnsC=list.map(s=>s.turns),wordsC=list.map(s=>s.studentWords+s.modelWords);
 const shares=people.filter(p=>p.words>0).map(p=>p.sw/p.words*100);

 const tools=[...new Set(list.map(toolKey))].map(t=>{const x=list.filter(s=>toolKey(s)===t);return[`${toolLabel(t)} (n=${x.length})`,vzAvg(x.map(s=>s.studentTurns)),vzAvg(x.map(s=>s.modelTurns)),x.length]}).sort((a,b)=>b[3]-a[3]);
 const courseGroups=[...new Set(list.map(courseKey))].map(c=>{const x=list.filter(s=>courseKey(s)===c);return{c,n:x.length,people:new Set(x.map(s=>s.pid)).size}}).filter(g=>g.people>=AN_MIN_COURSE_PARTICIPANTS).sort((a,b)=>b.n-a.n).slice(0,AN_TOP_COURSES);
 const hidden=new Set(list.map(courseKey)).size-courseGroups.length;
 const purposeRows0=[["Exam prep · Moed A",s=>s.purpose==="Exam prep"&&s.moed==="Moed A"],["Exam prep · Moed B",s=>s.purpose==="Exam prep"&&s.moed==="Moed B"],["Assignment",s=>s.purpose==="Assignment"]].map(([l,f])=>[l,list.filter(f).length]).filter(r=>r[1]);
 const purposeRows=purposeRows0.map(r=>[r[0],r[1],Math.round(r[1]/list.length*100)+"%"]);
 const labels=k=>anTop(anCount(list.flatMap(s=>s[k]||[])),10);
 const warn=anTop(anCount(list.flatMap(s=>s.warnings||[])),10);

 return `<div class="stack">
  ${ps}
  ${anSection("conv","Conversations",`<div class="stack">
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
   ${anPanel("By course",`Conversations per course (when "Other" was chosen, the text the student typed), the ${AN_TOP_COURSES} largest with at least ${AN_MIN_COURSE_PARTICIPANTS} participants.${hidden>0?` ${hidden} other ${hidden===1?"course is":"courses are"} left out.`:""}`,vzBars(courseGroups.map(g=>[courseLabel(g.c),g.n,`${g.people} participants`])))}
   ${anPanel("Purpose and exam sitting","Conversations in each group.",vzBars(purposeRows))}
   ${anPanel("Speaker labels, student","The 10 most used labels for the student's turns.",vzBars(labels("studentLabels")))}
   ${anPanel("Speaker labels, AI","The 10 most used labels for the AI's turns.",vzBars(labels("modelLabels")))}
   ${anPanel("Warnings from the file check","Files are accepted with these notes. The 10 most common.",warn.length?vzBars(warn):`<p class="muted">No warnings.</p>`)}
  </div></div>`)}
  ${anQuestions(list)}
 </div>`;
}

function analysisView(){
 return `<div class="stack viz"><p class="muted">Choose a group with the filters. The conversation charts describe only that group; the participant charts cover everyone who signed up (only the round filter applies).</p>${anFilters()}${downloadsPanel()}<div id="an-out" class="stack">${anBody()}</div></div>`;
}
const bindAnalysisSections=()=>document.querySelectorAll("details[data-sec]").forEach(d=>d.ontoggle=()=>{anOpen[d.dataset.sec]=d.open});
function bindAnalysis(){
 document.querySelectorAll("[data-an]").forEach(el=>el.onchange=()=>{an[el.dataset.an]=el.value;$("#an-out").innerHTML=anBody();$("#dl-n").textContent=dlSummary();bindAnalysisSections()});
 $("#an-clear").onclick=()=>{an={round:"",course:"",tool:"",purpose:"",moed:"",from:"",to:""};render()};
 bindAnalysisSections();
 bindDownloads();
}
