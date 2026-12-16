// Analysis tab: pick a group with the filters, see how those conversations look.
// Counts come from the file check, so only accepted conversations with counts are included.

const an=newFilter();
const AN_MIN_COURSE_PARTICIPANTS=3,AN_TOP_COURSES=10;
const AN_STUDENT="var(--v-s1)",AN_MODEL="var(--v-s2)";

const anTop=(counts,n)=>[...counts.entries()].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(b[0])).slice(0,n);
const anCount=items=>{const m=new Map();items.forEach(x=>m.set(x,(m.get(x)||0)+1));return m};
// A section that can be folded away with its heading; it stays folded when the filters change.
const anOpen={};
// What the page shows, as it is drawn: each panel takes the charts made since the last one, each section the panels.
let anLog=[];
const anBegin=()=>{anLog=[];vzLog.length=0};
const anText=h=>String(h).replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/\s+/g," ").trim();
function anCsv(){
 const rows=[["section","chart","item","value","detail"]];
 anLog.forEach(p=>p.charts.forEach(c=>{
  if(c.t==="pairs")c.rows.forEach(r=>c.series.forEach((s,i)=>rows.push([p.section||"",p.title,`${r[0]} · ${s}`,r[i+1],""])));
  else c.rows.forEach(r=>rows.push([p.section||"",p.title,r[0],r[1],r[2]]))}));
 return rows;
}
const anDownload=which=>{if(!anLog.length)return toast("Nothing to download for these filters.");downloadCsv(`aixlearn_${which}_${new Date().toISOString().slice(0,10)}.csv`,csvOf(anCsv()))};
const anDlButton=id=>`<div class="row"><button class="btn ghost small" id="${id}">${DL_ICON}<span>Download these results (CSV)</span></button></div>`;
const anSection=(key,title,body)=>(anLog.forEach(p=>{if(p.section===undefined)p.section=anText(title)}),`<details class="vsec" data-sec="${key}"${anOpen[key]===false?"":" open"}><summary><h3>${title}</h3></summary>${body}</details>`);
const anPanel=(title,sub,body)=>(anLog.push({title:anText(title),charts:vzLog.splice(0)}),`<div class="panel stack"><div><h3>${title}</h3>${sub?`<p class="muted vsub">${sub}</p>`:""}</div>${body}</div>`);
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
 // The two consent boxes are portal answers; the earlier waves never recorded them, so they are left out here.
 const own=people.filter(p=>!p.legacySource);
 const yesNo=(title,f)=>own.length?anPanel(title,`n = ${vzNum(own.length)} portal participant${own.length===1?"":"s"} (earlier waves did not record this)`,vzBars([["Yes",own.filter(f).length],["No",own.filter(p=>!f(p)).length]].map(([l,c])=>[l,c,Math.round(c/own.length*100)+"%"]))):"";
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
 const one=x=>{
  const given=people.map(p=>p.survey[x.id]).filter(v=>v!==undefined&&v!==""&&!(Array.isArray(v)&&!v.length));
  if(!given.length)return "";
  const counts=anCount(given.flat()),n=given.length;
  const typed=people.filter(p=>[].concat(p.survey[x.id]||[]).includes("Other")).map(p=>p.survey[x.id+"_other"]);
  const rows=otherRows(x.opts,given.flat(),typed,o=>o.en+((x.key||[]).includes(o.v)?" ✓":"")).map(([l,c])=>[l,c,Math.round(c/n*100)+"%"]);
  // A knowledge question has an answer key: say how many got it right (✓ marks the correct answer; for several answers, all of them and no others).
  const key=(x.key||[]).slice().sort(),right=key.length?given.filter(v=>{const g=[].concat(v).slice().sort();return g.length===key.length&&g.every((a,i)=>a===key[i])}).length:null;
  return anPanel(esc(x.text.en)+(x.retired?' <span class="chip neutral">Retired</span>':""),`n = ${vzNum(n)} participant${n===1?"":"s"}${right===null?"":` · <b>${Math.round(right/n*100)}%</b> answered correctly (✓ = correct${x.type==="multi"?"; all of the ticked answers and no others":""})`}${x.type==="multi"?" · several answers allowed, so the percentages add up to more than 100":""}`,vzBars(rows));
 };
 // Questions about the students themselves, and the knowledge questions (the ones with a right answer), in two sections.
 const asked=questions.filter(x=>x.scope==="Survey"&&(x.type==="choice"||x.type==="multi"));
 const about=asked.filter(x=>!(x.key||[]).length).map(one).join(""),know=asked.filter(x=>(x.key||[]).length).map(one).join("");
 return (about?anSection("survey","General questionnaire: about the students",`<div class="vgrid">${about}</div>`):"")
  +(know?anSection("survey-k","General questionnaire: knowledge questions",`<div class="vgrid">${know}</div>`):"");
}

// The participants behind the chosen group. With no conversation filter on, that is everyone who signed up
// (the round filter limits it to that round), whether or not they have uploaded. With a course, tool, purpose,
// sitting or date filter on, it is the participants who have a conversation in the group.
const anFiltered=()=>an.course||an.tool||an.purpose||an.moed||an.from||an.to;
function anParticipants(list){
 const people=anFiltered()?[...new Set(list.map(s=>s.pid))].map(pid=>participants.find(p=>p.pid===pid)).filter(Boolean):participants.filter(p=>!an.round||p.joined===an.round);
 if(!people.length)return `<h3>Participants</h3><div class="panel"><p class="muted">${anFiltered()?"No participants have a conversation in this group.":participants.length?"No participants joined in this round.":"No participants yet. They appear here once students sign up."}</p></div>`;
 return `<h3>Participants</h3><p class="muted vsub">${vzNum(people.length)} ${anFiltered()?`with a conversation in this group`:`signed up${an.round?" in this round":""}, whether or not they have uploaded anything`}.</p>${anProfile(people)}${anSurvey(people)}`;
}
function anBody(){
 anBegin();
 const list=convPick(an),ps=anParticipants(list);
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
  ${anSection("an-scales","Scale questions by group",paIntro("The scale questions (such as goal reached and contribution to learning), answered with a number from 1 to 5. Each chart shows the average answer for one group, so a higher bar means students in that group said it more. A group needs at least 3 students.")+paScalesBy(list,new Map(participants.map(p=>[p.pid,p]))))}
 </div>`;
}

function analysisView(){
 return `<div class="stack viz"><p class="muted">Choose a group with the filters. They narrow the conversation charts and the participants behind them. With no filter, the participant charts cover everyone who signed up, including students who haven't uploaded yet.</p>${convFilters(an,"an")}${anDlButton("an-dl")}<div id="an-out" class="stack">${anBody()}</div></div>`;
}
const bindAnalysisSections=()=>document.querySelectorAll("details[data-sec]").forEach(d=>d.ontoggle=()=>{anOpen[d.dataset.sec]=d.open});
function bindAnalysis(){
 $("#an-dl").onclick=()=>anDownload("analysis");
 bindConvFilters("an",an,()=>{$("#an-out").innerHTML=anBody();bindAnalysisSections()});
 bindAnalysisSections();
}
