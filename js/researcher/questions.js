// Questions tab: three sets of questions (profile, general questionnaire, per-conversation), each with versions.
// One version of each set is live (what students see). New versions are prepared as a draft and published when ready.
// A live version only allows wording fixes, so every answer keeps the meaning it had when it was given.

const hasOpts=x=>x.type==="choice"||x.type==="multi";
const qComplete=x=>["he","ar","en"].every(l=>(x.text[l]||"").trim())&&(!hasOpts(x)||(x.opts.length>=2&&x.opts.every(o=>["he","ar","en"].every(l=>(o[l]||"").trim()))));
const TYPE_LABEL={choice:"Multiple choice",multi:"Several answers",text:"Short text",number:"Number",course:"Course list",note:"Text only"};
const Q_SETS=[
 ["Profile","q-profile","Profile questions","asked once, at sign-up"],
 ["Survey","q-survey","General questionnaire","asked once after registering; students can edit their answers later"],
 ["Each upload","q-upload","Per-conversation questions","asked with every file"]];

// qSets: every version of every set (no questions inside). qCur[scope]: the draft or archived version being looked at
// (nothing = the live version, whose questions are the global `questions`). qDlg: the "start a new version" box.
let qSets=[],qCur={},qDlg=null,qErr={};
const qList=sc=>qSets.filter(s=>s.scope===sc).sort((a,b)=>b.id-a.id);
const qLive=sc=>qSets.find(s=>s.scope===sc&&s.status==="live");
const qDraft=sc=>qSets.find(s=>s.scope===sc&&s.status==="draft");
const qRows=sc=>qCur[sc]?qCur[sc].questions:questions.filter(x=>x.scope===sc&&!x.retired);
const qMode=sc=>qCur[sc]?qCur[sc].status:"live";
// The test page (no server) has one live version of each set and can't keep others.
function qMockSets(){if(!qSets.length)qSets=Q_SETS.map(([sc],i)=>({id:i+1,scope:sc,name:"Version 1",status:"live"}))}

async function qLoadSets(){
 const r=await api("GET","/research/question-sets");
 if(r.ok)qSets=r.data.sets;
}
// Look at one version of a set: the live one, or a draft or archived one fetched from the server.
async function qPick(sc,id){
 delete qErr[sc];
 const s=qSets.find(x=>x.id===id);
 if(!s||s.status==="live"){delete qCur[sc];return render()}
 const r=await api("GET","/research/question-sets/"+id);
 if(!r.ok)return toast("Couldn't open this version.");
 qCur[sc]={...r.data.set,questions:r.data.set.questions.map(x=>({...x,opts:x.opts||[]}))};
 render();
}
async function qReloadLive(){
 const[qs]=await Promise.all([api("GET","/research/questions"),qLoadSets()]);
 if(qs.ok)questions.splice(0,questions.length,...qs.data.questions.map(x=>({...x,saved:true})));
}

// Draft: every change is sent to the server as the whole working copy. Wording may be incomplete until it is published.
async function qPut(sc){
 const s=qCur[sc];if(!LIVE||!s)return;
 const r=await api("PUT","/research/question-sets/"+s.id,{questions:s.questions.map(({id,tmp,type,text,opts,required})=>
  ({id,tmp,type,text,required,opts:opts.map(({v,he,ar,en,locked})=>({v,he,ar,en,locked}))}))});
 toast(r.ok?"Draft saved.":"Couldn't save the draft.");
}
// Live: wording fixes only.
async function qFix(x){
 if(!LIVE)return;
 if(!qComplete(x))return toast("Fill in every language and every option first.");
 const r=await api("POST","/research/questions/"+encodeURIComponent(x.id),{text:x.text,options:x.opts.map(({v,he,ar,en})=>({v,he,ar,en}))});
 toast(r.ok?"Wording saved.":"Couldn't save this wording.");
}

const qMovable=(rows,i,dir)=>{for(let j=i+dir;j>=0&&j<rows.length;j+=dir)if(!rows[j].core)return j;return -1};

function qCard(x,i,sc,mode){
 const rows=qRows(sc),draft=mode==="draft",locked=mode==="archived",at=`data-sc="${esc(sc)}" data-i="${i}"`,dis=locked?" disabled":"";
 const hasOther=x.opts.some(o=>o.v===OTHER);
 return `<div class="qcard">
  <div class="qhead"><div class="row" style="gap:6px"><span class="chip neutral">${TYPE_LABEL[x.type]}</span>${x.core?'<span class="chip acc">Core question</span>':""}${x.type==="note"?"":x.required?'<span class="chip neutral">Required</span>':'<span class="chip neutral">Optional</span>'}${draft&&!qComplete(x)?'<span class="chip err">Needs wording</span>':""}</div>
   ${draft&&!x.core?`<div class="row" style="gap:6px">${x.type==="note"?"":`<button class="btn ghost small" data-req ${at}>Make ${x.required?"optional":"required"}</button>`}${qMovable(rows,i,-1)>=0?`<button class="btn ghost small" data-move="-1" ${at} aria-label="Move up">↑</button>`:""}${qMovable(rows,i,1)>=0?`<button class="btn ghost small" data-move="1" ${at} aria-label="Move down">↓</button>`:""}<button class="btn ghost small" data-rm ${at}>Remove</button></div>`:""}</div>
  <div class="qlangs">
   <label>HE<input type="text" dir="rtl" lang="he" data-q data-l="he" ${at} maxlength="300" value="${esc(x.text.he)}"${dis}></label>
   <label>AR<input type="text" dir="rtl" lang="ar" data-q data-l="ar" ${at} maxlength="300" value="${esc(x.text.ar)}"${dis}></label>
   <label>EN<input type="text" dir="ltr" data-q data-l="en" ${at} maxlength="300" value="${esc(x.text.en)}"${dis}></label>
  </div>
  ${hasOpts(x)?`<div class="opts"><div class="optrow opthead"><span>Option · HE</span><span>AR</span><span>EN</span><span></span></div>
   ${x.opts.map((o,j)=>`<div class="optrow"><input type="text" dir="rtl" data-o="${j}" data-l="he" ${at} maxlength="60" value="${esc(o.he)}" aria-label="Option ${j+1} Hebrew"${dis}><input type="text" dir="rtl" data-o="${j}" data-l="ar" ${at} maxlength="60" value="${esc(o.ar)}" aria-label="Option ${j+1} Arabic"${dis}><input type="text" data-o="${j}" data-l="en" ${at} maxlength="60" value="${esc(o.en)}" aria-label="Option ${j+1} English"${dis}>${draft?`<button class="iconbtn" data-odel="${j}" ${at} ${o.locked?`disabled title="The form's logic uses this option"`:`title="Remove option"`} aria-label="Remove option">${o.locked?LOCK_ICON:X_ICON}</button>`:`<span>${o.locked?LOCK_ICON:""}</span>`}</div>`).join("")}
   ${draft?`<div class="row" style="gap:6px"><button class="btn ghost small" data-oadd ${at}>+ Add option</button>${hasOther?"":`<button class="btn ghost small" data-oother ${at}>+ Add "Other" with a text box</button>`}</div>`:""}</div>`:""}
  ${x.type==="course"?'<p class="muted" style="font-size:13px">The options come from the course list in Courses & rounds.</p>':""}
 </div>`;
}

// One group of questions that can be folded away, with its version picker.
function qSection(sc,key,title,sub){
 const mode=qMode(sc),rows=qRows(sc),list=qList(sc),draft=qDraft(sc);
 const n=rows.filter(x=>x.type!=="note").length;
 const label=s=>`${s.name} · ${s.status}`;
 const banner=mode==="draft"?`<div class="note" role="status"><b>Draft: students don't see this yet.</b> Prepare the questions, then publish.
   <div class="row" style="gap:8px;margin-top:8px"><button class="btn small" data-publish="${esc(sc)}">Publish</button><button class="btn ghost small" data-undraft="${esc(sc)}">Delete draft</button></div>
   ${(qErr[sc]||[]).length?`<ul class="qprob">${qErr[sc].map(p=>`<li>${esc(p)}</li>`).join("")}</ul>`:""}</div>`
  :mode==="archived"?`<div class="note" role="status">An earlier version, kept for the record. It can't be changed.</div>`
  :`<div class="note" role="status">This version is live. You can fix wording here (typos, clearer phrasing). To add, remove or reorder questions, or change options, start a new version.</div>`;
 const dlg=qDlg===sc?`<div class="panel stack" role="group" aria-label="Start a new version">
   <h3>Start a new version of ${esc(title.toLowerCase())}</h3>
   <label class="check"><input type="radio" name="qfrom" value="current" checked><span>Copy the current version (${esc(qLive(sc)?.name||"Version 1")}) and change it</span></label>
   <label class="check"><input type="radio" name="qfrom" value="empty"><span>Start empty (only the core questions the forms and analysis depend on)</span></label>
   <div class="row" style="gap:8px"><button class="btn small" data-create="${esc(sc)}">Create draft</button><button class="btn ghost small" data-cancel>Cancel</button></div></div>`:"";
 const add=mode==="draft"?`<div class="row" style="gap:8px"><select id="nq-type-${key}" aria-label="Type of the new question">
   <option value="choice">Multiple choice</option>${sc==="Survey"?'<option value="multi">Several answers</option>':""}<option value="text">Short text</option><option value="number">Number</option>${sc==="Survey"?'<option value="note">Text only, no answer</option>':""}</select>
   <button class="btn ghost small" data-add="${esc(sc)}" data-key="${key}">+ Add a question</button></div>`:"";
 const current=qCur[sc]?qCur[sc].id:qLive(sc)?.id;
 return `<details class="vsec" data-sec="${key}"${anOpen[key]===false?"":" open"}><summary><h3>${title} <span class="muted" style="font-weight:400">${sub} · ${n} question${n===1?"":"s"}</span></h3></summary>
  <div class="stack">
   <div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end"><label class="f" style="margin:0"><span class="lt">Version</span><select data-ver="${esc(sc)}">${list.map(s=>`<option value="${s.id}"${s.id===current?" selected":""}>${esc(label(s))}</option>`).join("")}</select></label>
    <button class="btn ghost small" data-new="${esc(sc)}"${draft?` disabled title="There is already a draft: publish it or delete it first"`:""}>Start a new version</button></div>
   ${dlg}${banner}${add}
   ${rows.map((x,i)=>qCard(x,i,sc,mode)).join("")}
  </div></details>`;
}
function qView(){
 qMockSets();
 return `<div class="stack">
  <div class="note">Every question has Hebrew, Arabic and English wording. Students see the live version of each set. Answers are kept with the version they were given under, and a question that stays in a new version keeps its place in the analysis. Core questions and locked options can't be removed because uploads, file names and the analysis depend on them.</div>
  ${Q_SETS.map(([sc,key,title,sub])=>qSection(sc,key,title,sub)).join("")}
 </div>`;
}

const qFromEl=el=>{const sc=el.dataset.sc,rows=qRows(sc);return{sc,rows,i:+el.dataset.i,x:rows[+el.dataset.i]}};
function bindQuestions(){
 bindAnalysisSections();
 // Wording: a live version sends a wording fix, a draft saves the working copy.
 const saved=async(sc,x)=>{qMode(sc)==="draft"?await qPut(sc):await qFix(x)};
 document.querySelectorAll("[data-q]").forEach(inp=>inp.onchange=()=>{const{sc,x}=qFromEl(inp);x.text[inp.dataset.l]=inp.value;saved(sc,x)});
 document.querySelectorAll("[data-o]").forEach(inp=>inp.onchange=()=>{const{sc,x}=qFromEl(inp);x.opts[+inp.dataset.o][inp.dataset.l]=inp.value;saved(sc,x)});
 document.querySelectorAll("[data-ver]").forEach(sel=>sel.onchange=()=>qPick(sel.dataset.ver,+sel.value));
 document.querySelectorAll("[data-new]").forEach(b=>b.onclick=()=>{
  if(!LIVE)return toast("This test page doesn't keep versions.");
  qDlg=b.dataset.new;render()});
 const cancel=document.querySelector("[data-cancel]");if(cancel)cancel.onclick=()=>{qDlg=null;render()};
 document.querySelectorAll("[data-create]").forEach(b=>b.onclick=()=>busy(b,async()=>{
  const sc=b.dataset.create,from=document.querySelector('input[name="qfrom"]:checked').value;
  const r=await api("POST","/research/question-sets",{scope:sc,from});
  if(!r.ok)return toast(r.error==="draftExists"?"There is already a draft of this set.":"Couldn't start a new version.");
  qDlg=null;await qLoadSets();await qPick(sc,r.data.set.id);toast(`${r.data.set.name} started as a draft.`)}));
 document.querySelectorAll("[data-undraft]").forEach(b=>b.onclick=()=>busy(b,async()=>{
  const sc=b.dataset.undraft,s=qCur[sc];
  if(!confirm(`Delete the draft ${s.name}? Its changes are lost. Students and the live version aren't affected.`))return;
  const r=await api("DELETE","/research/question-sets/"+s.id);
  if(!r.ok)return toast("Couldn't delete the draft.");
  delete qCur[sc];delete qErr[sc];await qLoadSets();render();toast("Draft deleted.")}));
 document.querySelectorAll("[data-publish]").forEach(b=>b.onclick=()=>busy(b,async()=>{
  const sc=b.dataset.publish,s=qCur[sc];
  if(!confirm(`Publish ${s.name}? Students see it right away. The current live version is kept as an archive.`))return;
  const r=await api("POST",`/research/question-sets/${s.id}/publish`);
  if(!r.ok){qErr[sc]=r.data.problems||["Couldn't publish."];return render()}
  delete qCur[sc];delete qErr[sc];await qReloadLive();render();toast(`${s.name} is live.`)}));
 // Draft structure.
 const edit=async(el,change)=>{const{sc,rows,i,x}=qFromEl(el);change(x,rows,i);await qPut(sc);render()};
 document.querySelectorAll("[data-req]").forEach(b=>b.onclick=()=>edit(b,x=>{x.required=!x.required}));
 document.querySelectorAll("[data-rm]").forEach(b=>b.onclick=()=>edit(b,(x,rows,i)=>{rows.splice(i,1)}));
 document.querySelectorAll("[data-move]").forEach(b=>b.onclick=()=>edit(b,(x,rows,i)=>{const j=qMovable(rows,i,+b.dataset.move);if(j>=0)[rows[i],rows[j]]=[rows[j],rows[i]]}));
 document.querySelectorAll("[data-oadd]").forEach(b=>b.onclick=()=>edit(b,x=>{const o={he:"",ar:"",en:"",locked:false},oi=x.opts.findIndex(z=>z.v===OTHER);oi>=0?x.opts.splice(oi,0,o):x.opts.push(o)}));
 document.querySelectorAll("[data-oother]").forEach(b=>b.onclick=()=>edit(b,x=>{x.opts.push({v:OTHER,he:"אחר",ar:"آخر",en:OTHER,locked:true})}));
 document.querySelectorAll("[data-odel]").forEach(b=>b.onclick=()=>edit(b,x=>{x.opts.splice(+b.dataset.odel,1)}));
 document.querySelectorAll("[data-add]").forEach(b=>b.onclick=async()=>{
  const sc=b.dataset.add,type=document.getElementById("nq-type-"+b.dataset.key).value,blank=()=>({he:"",ar:"",en:"",locked:false});
  qCur[sc].questions.push({tmp:"n"+Date.now().toString(36),type,text:{he:"",ar:"",en:""},opts:hasOpts({type})?[blank(),blank()]:[],core:false,required:type!=="note"});
  await qPut(sc);render()});
}
