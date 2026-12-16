// Patterns tab: how results link together (who uses AI how, what goes with feeling the goal was reached,
// whether longer conversations feel more useful, and so on). Averages and groups only: a group is shown only when
// at least PA_MIN different students are in it. Scale questions are the per-conversation questions whose answers are 1 to N.

const PA_MIN=3,PA_TOP=8;
const pat=newFilter();

const paScales=()=>questions.filter(x=>x.scope==="Each upload"&&!x.core&&x.type==="choice"&&x.opts.length>1&&x.opts.every(o=>/^\d+$/.test(o.v)));
const paNum=(s,x)=>{const v=(s.custom||{})[x.id];return v===undefined||v===""?null:Number(v)};
const paShare=s=>{const w=s.studentWords+s.modelWords;return w?s.studentWords/w*100:null};
const paMean=a=>a.length?vzAvg(a):null;
const paPct=v=>v===null?"—":Math.round(v)+"%";
const paGpaBand=g=>typeof g!=="number"?null:g<70?"Under 70":g<80?"70–79":g<90?"80–89":"90–100";
const paLabel={tool:toolLabel,course:courseLabel};

// Groups conversations by a key; a group with fewer than PA_MIN students is left out.
function paGroups(list,keyOf){
 const m=new Map();
 list.forEach(s=>{const k=keyOf(s);if(k===null||k===undefined||k==="")return;let g=m.get(k);if(!g){g={k,subs:[],pids:new Set()};m.set(k,g)}g.subs.push(s);g.pids.add(s.pid)});
 return [...m.values()].filter(g=>g.pids.size>=PA_MIN);
}
// The same for people: a Map of person → what they uploaded, grouped by something about the person.
function paPeople(list){const m=new Map();list.forEach(s=>{(m.get(s.pid)||m.set(s.pid,[]).get(s.pid)).push(s)});return m}
function paPersonGroups(people,keyOf){
 const m=new Map();
 people.forEach((subs,pid)=>{const k=keyOf(pid);if(k===null||k===undefined||k==="")return;(m.get(k)||m.set(k,[]).get(k)).push(subs)});
 return [...m.entries()].map(([k,rows])=>({k,rows})).filter(g=>g.rows.length>=PA_MIN);
}
const paByCount=g=>g.sort((a,b)=>(b.subs||b.rows).length-(a.subs||a.rows).length);
// One person's numbers.
const paPersonStats=subs=>({n:subs.length,turns:vzAvg(subs.map(s=>s.turns)),share:paMean(subs.map(paShare).filter(v=>v!==null))});

// What a section shows, in plain words, above its charts.
const paIntro=t=>`<p class="muted vsub">${t}</p>`;
const paEmpty=t=>`<div class="panel"><p class="muted">${t}</p></div>`;
const paTable=(head,rows)=>`<div class="tablewrap"><table><thead><tr>${head.map((h,i)=>`<th${i?' class="num"':""}>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td${i?' class="num"':""}>${i?c:esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

// 1. What goes with answering the scale questions high or low (average, 1 = lowest), by tool, purpose, year, faculty and course.
function paScalesBy(list,P){
 const dims=[["AI tool",s=>toolKey(s),paLabel.tool],["purpose",s=>s.purpose||"Unknown"],["year of study",s=>(P.get(s.pid)||{}).year||"Unknown"],["faculty",s=>(P.get(s.pid)||{}).faculty||"Unknown"],["course",courseKey,paLabel.course]];
 return paScales().map(x=>{
  const top=Math.max(...x.opts.map(o=>Number(o.v))),given=list.filter(s=>paNum(s,x)!==null);
  const panels=dims.map(([name,key,label])=>{
   const groups=paByCount(paGroups(given,key)).slice(0,PA_TOP);
   if(!groups.length)return "";
   return anPanel(`By ${name}`,`Average answer, 1 to ${top}. In brackets: conversations.`,vzBars(groups.map(g=>[label?label(g.k):g.k,vzAvg(g.subs.map(s=>paNum(s,x))),`n=${g.subs.length}`]),{avg:true,max:top}));
  }).join("");
  const lo=x.opts[0],hi=x.opts[x.opts.length-1];
  return `<h4>${esc(x.text.en)} <span class="muted" style="font-weight:400">· ${vzNum(given.length)} answers</span></h4>
   <p class="muted vsub">Students answer with a number: <b>${esc(lo.v)}</b> = ${esc(lo.en)} … <b>${esc(hi.v)}</b> = ${esc(hi.en)}. Each chart below shows the <b>average answer</b> for one group, so a higher bar means students in that group said this more.</p>
   ${panels?`<div class="vgrid">${panels}</div>`:paEmpty(given.length?`Too few answers so far: a group needs at least ${PA_MIN} students.`:`No answers yet. Once students answer, this shows the average answer for each AI tool, purpose, year of study, faculty and course.`)}`;
 }).join("")||paEmpty("There are no 1 to 5 scale questions yet. Add them under Questions, as per-conversation multiple-choice questions whose answers are the numbers 1 to 5, and they appear here.");
}

// 2. Do longer conversations, or ones where the student writes more, go with higher answers?
function paLength(list){
 const sc=paScales();
 if(!sc.length)return paEmpty("There are no scale questions yet, so there is nothing to compare. They appear once students answer questions such as goal reached.");
 const band=(v,cuts,labels)=>v===null?null:labels[cuts.findIndex(c=>v<=c)<0?cuts.length:cuts.findIndex(c=>v<=c)];
 const turnLabels=["1–10 turns","11–20 turns","21–40 turns","41+ turns"],shareLabels=["Student wrote under 25%","25–50%","50–75%","Over 75%"];
 const by=(key,labels)=>sc.map(x=>{
  const groups=paGroups(list.filter(s=>paNum(s,x)!==null),key).sort((a,b)=>labels.indexOf(a.k)-labels.indexOf(b.k));
  const top=Math.max(...x.opts.map(o=>Number(o.v)));
  return groups.length?anPanel(esc(x.text.en),`Average answer, 1 to ${top}. In brackets: conversations.`,vzBars(groups.map(g=>[g.k,vzAvg(g.subs.map(s=>paNum(s,x))),`n=${g.subs.length}`]),{avg:true,max:top})):"";
 }).join("");
 const a=by(s=>band(s.turns,[10,20,40],turnLabels),turnLabels),b=by(s=>{const v=paShare(s);return band(v,[25,50,75],shareLabels)},shareLabels);
 return `${a?`<h4>By conversation length</h4><div class="vgrid">${a}</div>`:""}${b?`<h4>By how much of the conversation the student wrote</h4><div class="vgrid">${b}</div>`:""}`||paEmpty("Not enough answers yet.");
}

// 3. Who uses AI how: per student, then grouped by faculty, year of study and grade average.
function paWho(list,P){
 const people=paPeople(list);
 const dims=[["faculty",pid=>(P.get(pid)||{}).faculty||"Unknown"],["year of study",pid=>(P.get(pid)||{}).year||"Unknown"],["grade average",pid=>paGpaBand((P.get(pid)||{}).gpa)||"Unknown"]];
 const gpaOrder=["Under 70","70–79","80–89","90–100","Unknown"];
 const metrics=[["Student share of words","Percent of the words in each conversation that the student wrote, averaged over students.",st=>st.share,v=>v,100,"%"],
  ["Turns per conversation","Average length of a conversation, averaged over students.",st=>st.turns,v=>v,0,""],
  ["Conversations per student","How many conversations each student uploaded, averaged over students.",st=>st.n,v=>v,0,""]];
 return metrics.map(([title,sub,get,,fixed,unit])=>{
  const panels=dims.map(([name,key])=>{
   let gs=paPersonGroups(people,key).map(g=>({...g,v:paMean(g.rows.map(r=>get(paPersonStats(r))).filter(v=>v!==null))})).filter(g=>g.v!==null);
   gs=name==="grade average"?gs.sort((a,b)=>gpaOrder.indexOf(a.k)-gpaOrder.indexOf(b.k)):paByCount(gs).slice(0,PA_TOP);
   return gs.length?anPanel(`By ${name}`,sub,vzBars(gs.map(g=>[g.k,Math.round(g.v*10)/10,`${g.rows.length} students`]),{avg:true,max:fixed||0,unit})):"";
  }).join("");
  return panels?`<h4>${title}</h4><div class="vgrid">${panels}</div>`:"";
 }).join("")||paEmpty(`Not enough students yet: a group needs at least ${PA_MIN}.`);
}

// 4. Exam sitting: Moed A and Moed B side by side.
function paSitting(list){
 const sc=paScales(),rows=["Moed A","Moed B"].map(m=>{
  const subs=list.filter(s=>s.purpose==="Exam prep"&&s.moed===m),pids=new Set(subs.map(s=>s.pid));
  return {m,subs,pids};
 });
 if(rows.some(r=>r.pids.size<PA_MIN))return paEmpty(`Each exam sitting needs at least ${PA_MIN} students with an exam-prep conversation.`);
 const cell=(r,f)=>f(r.subs);
 const lines=[["Students",r=>vzNum(r.pids.size)],["Conversations",r=>vzNum(r.subs.length)],["Average turns per conversation",r=>vzNum(vzAvg(r.subs.map(s=>s.turns)))],
  ["Student share of words",r=>paPct(paMean(r.subs.map(paShare).filter(v=>v!==null)))],
  ...sc.map(x=>[`${x.text.en} (average)`,r=>{const v=r.subs.map(s=>paNum(s,x)).filter(v=>v!==null);return v.length?vzNum(vzAvg(v)):"—"}])];
 return paTable(["","Moed A","Moed B"],lines.map(([l,f])=>[l,f(rows[0]),f(rows[1])]));
}

// 5. Which tools each faculty uses (share of that faculty's conversations).
function paToolsByFaculty(list,P){
 const faculties=paByCount(paGroups(list,s=>(P.get(s.pid)||{}).faculty||"Unknown")).slice(0,PA_TOP);
 if(!faculties.length)return paEmpty(`Not enough students yet: a faculty needs at least ${PA_MIN}.`);
 const tools=[...new Set(faculties.flatMap(g=>g.subs.map(toolKey)))];
 const total=t=>faculties.reduce((a,g)=>a+g.subs.filter(s=>toolKey(s)===t).length,0);
 tools.sort((a,b)=>total(b)-total(a));
 return paTable(["Faculty",...tools.map(toolLabel)],faculties.map(g=>[`${g.k} (n=${g.subs.length})`,...tools.map(t=>paPct(g.subs.filter(s=>toolKey(s)===t).length/g.subs.length*100))]));
}

// 6. Questionnaire answers against what students do.
function paQuestionnaire(list,P){
 const people=paPeople(list),out=[];
 const surveyed=new Map([...people].filter(([pid])=>P.get(pid)&&P.get(pid).survey));
 const metricPanels=(title,sub,groups,order)=>{
  groups=groups.map(g=>({k:g.k,rows:g.rows})).sort((a,b)=>order.indexOf(a.k)-order.indexOf(b.k));
  if(!groups.length)return "";
  const stats=g=>g.rows.map(paPersonStats);
  return anPanel(title,sub,paTable(["","Students","Conversations each","Turns per conversation","Student share of words"],
   groups.map(g=>[g.k,vzNum(g.rows.length),vzNum(vzAvg(stats(g).map(s=>s.n))),vzNum(vzAvg(stats(g).map(s=>s.turns))),paPct(paMean(stats(g).map(s=>s.share).filter(v=>v!==null)))])));
 };
 const freq=questions.find(x=>x.id==="sv_ai_frequency");
 if(freq){
  const gs=paPersonGroups(surveyed,pid=>P.get(pid).survey.sv_ai_frequency||"Unknown");
  const name=v=>(freq.opts.find(o=>o.v===v)||{en:v}).en;
  out.push(metricPanels(esc(freq.text.en),"What students said about their everyday AI use, against what they did in the portal.",gs.map(g=>({k:name(g.k),rows:g.rows})),[...freq.opts.map(o=>o.en),"Unknown"]));
 }
 const kq=questions.filter(x=>x.key&&x.key.length&&(x.type==="choice"||x.type==="multi"));
 if(kq.length){
  const right=(a,x)=>{const g=[].concat(a).slice().sort(),w=x.key.slice().sort();return g.length===w.length&&g.every((v,i)=>v===w[i])};
  const score=pid=>{const a=P.get(pid).survey;return kq.every(x=>a[x.id]!==undefined&&a[x.id]!==""&&!(Array.isArray(a[x.id])&&!a[x.id].length))?kq.filter(x=>right(a[x.id],x)).length:null};
  const n=kq.length,lo=Math.floor(n/3),hi=Math.ceil(n*2/3);
  const bands=[`Low (0–${lo})`,`Middle (${lo+1}–${hi})`,`High (${hi+1}–${n})`];
  const gs=paPersonGroups(surveyed,pid=>{const s=score(pid);return s===null?null:s<=lo?bands[0]:s<=hi?bands[1]:bands[2]});
  out.push(metricPanels("Knowledge questions: number answered correctly",`Students grouped by how many of the ${n} knowledge questions they got right (students who answered all of them).`,gs,bands));
 }
 return out.join("")?`<div class="vgrid">${out.join("")}</div>`:paEmpty(`Not enough students with questionnaire answers yet: a group needs at least ${PA_MIN}.`);
}

// 7. Repeat participation: how many conversations each student uploads, and whether later ones look different.
function paRepeat(list){
 const people=paPeople(list);
 if(!people.size)return "";
 const counts=[...people.values()].map(s=>s.length);
 const order=(subs)=>subs.slice().sort((a,b)=>Number(a.sid.slice(1))-Number(b.sid.slice(1)));
 const nth=[[1,"First conversation"],[2,"Second"],[3,"Third or later"]].map(([k,label])=>{
  const subs=[...people.values()].flatMap(a=>order(a).filter((s,i)=>k===3?i>=2:i===k-1));
  const who=new Set(subs.map(s=>s.pid));
  return who.size>=PA_MIN?[label,Math.round(vzAvg(subs.map(s=>s.turns))*10)/10,`n=${subs.length}`]:null;
 }).filter(Boolean);
 return `<div class="vgrid">${anPanel("Conversations per student",anSummary(counts),vzHist(counts,{}))}${nth.length>1?anPanel("Turns by upload order","Average turns per conversation: a student's first, second and later ones.",vzBars(nth,{avg:true})):""}</div>`;
}

function patBody(){
 anBegin();
 const list=convPick(pat);
 if(!list.length)return paEmpty(anPool().length?"No conversations match these filters.":"There are no analysed conversations yet. They appear here once students upload.");
 const P=new Map(participants.map(p=>[p.pid,p]));
 return `<div class="stack">
  <p class="muted vsub">${vzNum(list.length)} conversations · ${vzNum(new Set(list.map(s=>s.pid)).size)} students. Groups with fewer than ${PA_MIN} students are not shown. The answers to the scale questions (goal reached, contribution to learning) are in the Analysis tab.</p>
  ${anSection("pa-length","Conversation length and perceived learning",paIntro("Do longer conversations, or ones where the student wrote more, go with higher answers to the scale questions? Each bar is the average answer (1 to 5) of the conversations in that band. “Student wrote under 25%” means the student’s own words were less than a quarter of all the words in the conversation. This needs students to have answered the scale questions.")+paLength(list))}
  ${anSection("pa-who","Who uses AI how",paIntro("How students differ in the way they use AI, by faculty, year of study and grade average. “Student share of words” is a percentage: how much of each conversation the student wrote themselves, averaged over the students in the group. Turns are messages.")+paWho(list,P))}
  ${anSection("pa-sitting","Exam sitting: Moed A and Moed B",paIntro("Exam-prep conversations compared between the two sittings. Only some earlier-wave conversations recorded the sitting, and each sitting needs at least 3 students.")+paSitting(list))}
  ${anSection("pa-tools","Which tools each faculty uses",paIntro("For each faculty, the share of its conversations that used each AI tool; a row adds up to 100%. Conversations whose tool was not recorded (the February wave and the Moodle files) are left out.")+paToolsByFaculty(list,P))}
  ${anSection("pa-survey","Questionnaire answers and what students do",paIntro("What students said in the general questionnaire, set against what they did in the portal. Students are grouped by their answer (how often they use AI, or how many knowledge questions they got right), and each group shows how many conversations the students uploaded, how long they were, and the percentage of the words the student wrote.")+paQuestionnaire(list,P))}
  ${anSection("pa-repeat","Repeat participation",paIntro("How many conversations each student uploads, and whether a student’s later conversations are longer or shorter than their first.")+paRepeat(list))}
 </div>`;
}
function patView(){
 return `<div class="stack viz"><p class="muted">Where two things go together. Choose a group with the filters; everything below describes only that group.</p>${convFilters(pat,"pat")}${anDlButton("pat-dl")}<div id="pat-out" class="stack">${patBody()}</div></div>`;
}
function bindPatterns(){
 $("#pat-dl").onclick=()=>anDownload("patterns");
 bindConvFilters("pat",pat,()=>{$("#pat-out").innerHTML=patBody();bindAnalysisSections()});
 bindAnalysisSections();
}
