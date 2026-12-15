// Analysis tab: pick a group with the filters, see how those conversations look.
// Counts come from the file check, so only accepted conversations with counts are included.

let an={round:"",course:"",tool:"",purpose:"",moed:"",from:"",to:""};
const AN_MIN_COURSE_PARTICIPANTS=3,AN_TOP_COURSES=10;
const AN_STUDENT="var(--v-s1)",AN_MODEL="var(--v-s2)";

const anRoundName=r=>typeof r.name==="string"?r.name:(r.name&&r.name.en)||r.id;
const anPool=()=>submissions.filter(s=>s.ok&&typeof s.studentTurns==="number");
const anPick=()=>anPool().filter(s=>(!an.round||s.round===an.round)&&(!an.course||courseKey(s)===an.course)&&(!an.tool||toolKey(s)===an.tool)
 &&(!an.purpose||s.purpose===an.purpose)&&(!an.moed||s.moed===an.moed)&&(!an.from||s.date>=an.from)&&(!an.to||s.date<=an.to));

// The filter lists come from the questions and the rounds themselves, so every choice is there from the start
// (plus anything students typed under "Other" that is in the data). The course is searched, not picked from a list.
const anChoices=(id,key,label)=>{
 const q=questions.find(x=>x.id===id),base=q?q.opts.filter(o=>o.v!=="Other").map(o=>[o.v,o.en]):[];
 const seen=new Set(base.map(o=>o[0])),extra=[...new Set(anPool().map(key).filter(Boolean))].filter(v=>!seen.has(v)).sort().map(v=>[v,label?label(v):v]);
 return base.concat(extra);
};
// Courses to offer for a search: the Technion list, then typed-in courses found in the data.
const anCourseHits=q=>{
 const words=q.toLowerCase().split(/\s+/).filter(Boolean);
 const listed=courses.map(c=>[c.num,`${c.num} ${c.name}`,`${c.num} ${courseSix(c.num)} ${c.name} ${c.he}`]);
 const known=new Set(courses.map(c=>c.num));
 const typed=[...new Set(anPool().map(courseKey))].filter(k=>!known.has(k)).map(k=>[k,courseLabel(k),courseLabel(k)]);
 return listed.concat(typed).filter(r=>words.every(w=>r[2].toLowerCase().includes(w)));
};
function anFilters(){
 const sel=(k,label,opts,all="All")=>`<label class="f"><span class="lt">${label}</span><span class="ctl"><select data-an="${k}"><option value="">${all}</option>${opts.map(([v,l])=>`<option value="${esc(v)}"${an[k]===v?" selected":""}>${esc(l)}</option>`).join("")}</select></span></label>`;
 return `<div class="vfilters">
  ${sel("round","Round",rounds.map(r=>[r.id,anRoundName(r)]))}
  <label class="f" style="flex:1 1 240px;max-width:320px"><span class="lt">Course</span><span class="ctl"><span class="combo" style="display:block"><input type="text" id="an-course" role="combobox" aria-expanded="false" aria-controls="an-course-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="All. Search by number or name" value="${esc(an.course?courseLabel(an.course):"")}"><ul id="an-course-list" role="listbox" hidden></ul></span></span></label>
  ${sel("tool","AI tool",anChoices("q_tool",toolKey,toolLabel))}
  ${sel("purpose","Purpose",anChoices("q_purpose",s=>s.purpose))}
  ${sel("moed","Exam sitting",anChoices("q_moed",s=>s.moed))}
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
// The knowledge questions that have an answer key: how many got each one right, and how many questions each person got right.
// An answer counts as right only if it matches the key exactly (for the several-answer question, the whole set).
function anKnowledge(all){
 const qs=questions.filter(x=>x.key&&x.key.length&&(x.type==="choice"||x.type==="multi"));
 const people=all.filter(p=>p.survey);
 if(!qs.length||!people.length)return "";
 const answered=(p,x)=>{const v=p.survey[x.id];return v!==undefined&&v!==""&&!(Array.isArray(v)&&!v.length)};
 const right=(p,x)=>{const got=[].concat(p.survey[x.id]).slice().sort(),want=x.key.slice().sort();return got.length===want.length&&got.every((v,i)=>v===want[i])};
 const rows=qs.map(x=>{const a=people.filter(p=>answered(p,x));return[esc(x.text.en),a.filter(p=>right(p,x)).length,a.length?Math.round(a.filter(p=>right(p,x)).length/a.length*100)+"%":"—",a.length]})
  .filter(r=>r[3]).map(r=>[r[0]+` (n=${r[3]})`,r[1],r[2]]);
 const complete=people.filter(p=>qs.every(x=>answered(p,x)));
 const scores=complete.map(p=>qs.filter(x=>right(p,x)).length);
 return anSection("knowledge","Knowledge questions",`<div class="vgrid">
  ${anPanel("Answered correctly","Share of the participants who answered each question and got it right (matching the answer key exactly).",vzBars(rows))}
  ${anPanel("Correct answers per person",`Out of ${qs.length}, for the ${vzNum(complete.length)} participant${complete.length===1?"":"s"} who answered every knowledge question. ${anSummary(scores)}`,vzHist(scores,{fixed:{step:1,count:qs.length+1}}))}</div>`);
}
// The general questionnaire, for everyone who has answered it.
function anSurvey(all){
 const people=all.filter(p=>p.survey);
 const panels=questions.filter(x=>x.scope==="Survey"&&(x.type==="choice"||x.type==="multi")).map(x=>{
  const given=people.map(p=>p.survey[x.id]).filter(v=>v!==undefined&&v!==""&&!(Array.isArray(v)&&!v.length));
  if(!given.length)return "";
  const counts=anCount(given.flat()),n=given.length;
  const typed=people.filter(p=>[].concat(p.survey[x.id]||[]).includes("Other")).map(p=>p.survey[x.id+"_other"]);
  const rows=otherRows(x.opts,given.flat(),typed,o=>o.en+((x.key||[]).includes(o.v)?" ✓":"")).map(([l,c])=>[l,c,Math.round(c/n*100)+"%"]);
  return anPanel(esc(x.text.en)+(x.retired?' <span class="chip neutral">Retired</span>':""),`n = ${vzNum(n)} participant${n===1?"":"s"}${x.type==="multi"?" · several answers allowed, so the percentages add up to more than 100":""}`,vzBars(rows));
 }).join("");
 return panels?anSection("survey","General questionnaire",`<div class="vgrid">${panels}</div>`):"";
}
// The participants behind the chosen group. With no conversation filter on, that is everyone who signed up
// (the round filter limits it to that round), whether or not they have uploaded. With a course, tool, purpose,
// sitting or date filter on, it is the participants who have a conversation in the group.
const anFiltered=()=>an.course||an.tool||an.purpose||an.moed||an.from||an.to;
function anParticipants(list){
 const people=anFiltered()?[...new Set(list.map(s=>s.pid))].map(pid=>participants.find(p=>p.pid===pid)).filter(Boolean):participants.filter(p=>!an.round||p.joined===an.round);
 if(!people.length)return `<h3>Participants</h3><div class="panel"><p class="muted">${anFiltered()?"No participants have a conversation in this group.":participants.length?"No participants joined in this round.":"No participants yet. They appear here once students sign up."}</p></div>`;
 return `<h3>Participants</h3><p class="muted vsub">${vzNum(people.length)} ${anFiltered()?`with a conversation in this group`:`signed up${an.round?" in this round":""}, whether or not they have uploaded anything`}.</p>${anProfile(people)}${anKnowledge(people)}${anSurvey(people)}`;
}
function anBody(){
 const list=anPick(),ps=anParticipants(list);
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
 return `<div class="stack viz"><p class="muted">Choose a group with the filters. They narrow the conversation charts and the participants behind them. With no filter, the participant charts cover everyone who signed up, including students who haven't uploaded yet.</p>${anFilters()}${downloadsPanel()}<div id="an-out" class="stack">${anBody()}</div></div>`;
}
const bindAnalysisSections=()=>document.querySelectorAll("details[data-sec]").forEach(d=>d.ontoggle=()=>{anOpen[d.dataset.sec]=d.open});
function bindAnCourse(){
 const inp=$("#an-course"),list=$("#an-course-list");let active=-1;
 const items=()=>[...list.querySelectorAll("[data-v]")];
 const close=()=>{list.hidden=true;inp.setAttribute("aria-expanded","false");inp.removeAttribute("aria-activedescendant");active=-1};
 const apply=()=>{$("#an-out").innerHTML=anBody();$("#dl-n").textContent=dlSummary();bindAnalysisSections()};
 const mark=i=>{const all=items();if(!all.length)return;active=(i+all.length)%all.length;all.forEach((li,k)=>li.setAttribute("aria-selected",k===active));inp.setAttribute("aria-activedescendant",all[active].id);all[active].scrollIntoView({block:"nearest"})};
 const open=()=>{
  const hits=anCourseHits(an.course?"":inp.value);
  list.innerHTML=hits.slice(0,50).map((r,i)=>`<li role="option" id="anc-${i}" data-v="${esc(r[0])}" aria-selected="false">${esc(r[1])}</li>`).join("")
   +(hits.length>50?`<li class="none" role="presentation">${hits.length-50} more. Keep typing to narrow the list.</li>`:"")
   +(hits.length?"":`<li class="none" role="presentation">No course matches.</li>`);
  list.hidden=false;inp.setAttribute("aria-expanded","true");active=-1};
 const pick=v=>{an.course=v;inp.value=courseLabel(v);close();apply()};
 inp.onfocus=inp.onclick=()=>{open();inp.select()};
 inp.oninput=()=>{if(an.course){an.course="";apply()}open()};
 inp.onblur=()=>{close();if(!inp.value.trim()&&an.course){an.course="";apply()}};
 inp.onkeydown=e=>{
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();if(list.hidden)open();mark(active<0?(e.key==="ArrowDown"?0:-1):active+(e.key==="ArrowDown"?1:-1))}
  else if(e.key==="Enter"&&!list.hidden&&active>=0){e.preventDefault();pick(items()[active].dataset.v)}
  else if(e.key==="Escape")close()};
 list.onmousedown=e=>e.preventDefault();
 list.onclick=e=>{e.preventDefault();const li=e.target.closest("[data-v]");if(li)pick(li.dataset.v)};
}
function bindAnalysis(){
 document.querySelectorAll("[data-an]").forEach(el=>el.onchange=()=>{an[el.dataset.an]=el.value;$("#an-out").innerHTML=anBody();$("#dl-n").textContent=dlSummary();bindAnalysisSections()});
 $("#an-clear").onclick=()=>{an={round:"",course:"",tool:"",purpose:"",moed:"",from:"",to:""};render()};
 bindAnalysisSections();
 bindAnCourse();
 bindDownloads();
}
