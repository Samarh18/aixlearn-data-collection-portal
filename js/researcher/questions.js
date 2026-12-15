// Questions tab.

// Saving: on the live site every change is sent to the server. A question that isn't complete yet
// (a blank option, a missing language) stays on the page as a draft and is saved once it is.
const hasOpts=x=>x.type==="choice"||x.type==="multi";
const qComplete=x=>["he","ar","en"].every(l=>(x.text[l]||"").trim())&&(!hasOpts(x)||(x.opts.length>=2&&x.opts.every(o=>["he","ar","en"].every(l=>(o[l]||"").trim()))));
async function qSync(x){
 if(!LIVE)return true;
 const note=document.querySelector(`[data-draft="${x.id}"]`);
 if(!qComplete(x)){x.draft=true;if(note)note.hidden=false;return false}
 x.draft=false;if(note)note.hidden=true;
 const opts=x.opts.map(({v,he,ar,en,isNew})=>isNew?{he,ar,en}:{v,he,ar,en});
 const r=x.saved?await api("POST","/research/questions/"+encodeURIComponent(x.id),{text:x.text,required:x.required,retired:x.retired,options:opts})
  :await api("POST","/research/questions",{scope:x.scope,type:x.type,required:x.required,text:x.text,options:opts.filter(o=>o.v!==OTHER),other:x.opts.some(o=>o.v===OTHER)});
 if(!r.ok){toast("Couldn't save this question. Check every field is filled in.");return false}
 const was=x.id;Object.assign(x,r.data.question,{saved:true,draft:false});
 if(was!==x.id)render();
 toast("Saved.");return true;
}
const qMovable=(x,i,dir)=>{for(let j=i+dir;j>=0&&j<questions.length;j+=dir)if(questions[j].scope===x.scope&&!questions[j].core)return j;return -1};
const TYPE_LABEL={choice:"Multiple choice",multi:"Several answers",text:"Short text",number:"Number",course:"Course list",note:"Text only"};
// One group of questions that can be folded away. How many there are is shown beside the heading.
const qSection=(key,title,sub,scope,body)=>{const n=questions.filter(x=>x.scope===scope&&!x.retired&&x.type!=="note").length;
 return `<details class="vsec" data-sec="${key}"${anOpen[key]===false?"":" open"}><summary><h3>${title} <span class="muted" style="font-weight:400">${sub} · ${n} question${n===1?"":"s"}</span></h3></summary>${body}</details>`};
function qView(){
 const card=(x,i)=>`<div class="qcard ${x.retired?"retired":""}">
  <div class="qhead"><div class="row" style="gap:6px"><span class="chip neutral">${TYPE_LABEL[x.type]}</span>${x.core?'<span class="chip acc">Core question</span>':'<span class="chip ok">Added by you</span>'}${x.type==="note"?"":x.required?'<span class="chip neutral">Required</span>':'<span class="chip neutral">Optional</span>'}${x.retired?'<span class="chip err">Retired</span>':""}</div>
   ${x.core?"":`<div class="row" style="gap:6px">${x.type==="note"?"":`<button class="btn ghost small" data-req="${i}">Make ${x.required?"optional":"required"}</button>`}${qMovable(x,i,-1)>=0?`<button class="btn ghost small" data-move="${i}" data-dir="-1" aria-label="Move up">↑</button>`:""}${qMovable(x,i,1)>=0?`<button class="btn ghost small" data-move="${i}" data-dir="1" aria-label="Move down">↓</button>`:""}<button class="btn ghost small" data-retire="${i}">${x.retired?"Restore":"Retire"}</button></div>`}</div>
  <p class="muted" data-draft="${x.id}" style="font-size:13px" ${x.draft?"":"hidden"}>Not saved yet: fill in every language and every option and it saves.</p>
  <div class="qlangs">
   <label>HE<input type="text" dir="rtl" lang="he" data-q="${i}" data-l="he" maxlength="160" value="${esc(x.text.he)}"></label>
   <label>AR<input type="text" dir="rtl" lang="ar" data-q="${i}" data-l="ar" maxlength="160" value="${esc(x.text.ar)}"></label>
   <label>EN<input type="text" dir="ltr" data-q="${i}" data-l="en" maxlength="160" value="${esc(x.text.en)}"></label>
  </div>
  ${hasOpts(x)?`<div class="opts"><div class="optrow opthead"><span>Option · HE</span><span>AR</span><span>EN</span><span></span></div>
   ${x.opts.map((o,j)=>`<div class="optrow"><input type="text" dir="rtl" data-o="${i}.${j}" data-l="he" maxlength="60" value="${esc(o.he)}" aria-label="Option ${j+1} Hebrew"><input type="text" dir="rtl" data-o="${i}.${j}" data-l="ar" maxlength="60" value="${esc(o.ar)}" aria-label="Option ${j+1} Arabic"><input type="text" data-o="${i}.${j}" data-l="en" maxlength="60" value="${esc(o.en)}" aria-label="Option ${j+1} English"><button class="iconbtn" data-odel="${i}.${j}" ${o.locked?`disabled title="The form's logic uses this option"`:`title="Remove option"`} aria-label="Remove option">${o.locked?LOCK_ICON:X_ICON}</button></div>`).join("")}
   <div class="row"><button class="btn ghost small" data-oadd="${i}">+ Add option</button></div></div>`:""}
  ${x.type==="course"?'<p class="muted" style="font-size:13px">The options come from the course list in Courses & rounds.</p>':""}
 </div>`;
 const grp=sc=>questions.map((x,i)=>x.scope===sc?card(x,i):"").join("");
 return `<div class="stack">
  <div class="note">Every question has Hebrew, Arabic and English wording. Edits apply to new answers only. Retiring a question hides it from students and keeps every past answer. Core questions and locked options can't be removed because uploads, file names and the analysis depend on them. You can still reword them.</div>
  <div class="panel stack"><h3>Add a question</h3>
   <div class="grid3">
    <label class="f"><span class="lt">Where it's asked</span><select id="nq-scope"><option value="Profile">Profile (asked once)</option><option value="Each upload">With every conversation</option><option value="Survey">General questionnaire (asked once)</option></select></label>
    <label class="f"><span class="lt">Answer type</span><select id="nq-type"><option value="choice">Multiple choice</option><option value="multi">Several answers (questionnaire only)</option><option value="text">Short text</option><option value="number">Number</option><option value="note">Text only, no answer (questionnaire only)</option></select></label>
    <label class="f"><span class="lt">Required</span><select id="nq-req"><option value="1">Required</option><option value="0">Optional</option></select></label>
   </div>
   <div class="qlangs">
    <label>HE<input type="text" id="nq-he" dir="rtl" maxlength="160" placeholder="נוסח השאלה בעברית"></label>
    <label>AR<input type="text" id="nq-ar" dir="rtl" maxlength="160" placeholder="نص السؤال بالعربية"></label>
    <label>EN<input type="text" id="nq-en" maxlength="160" placeholder="Question wording in English"></label>
   </div>
   <div id="nq-opts" class="opts" hidden><div class="optrow opthead"><span>Option · HE</span><span>AR</span><span>EN</span><span></span></div>
    <div id="nq-rows"></div><div class="row"><button class="btn ghost small" id="nq-oadd" type="button">+ Add option</button></div></div>
   <label class="check" id="nq-other-wrap"><input type="checkbox" id="nq-other"><span>Include an "Other" option with a text box</span></label>
   <div class="row"><button class="btn small" id="nq-add">Add question</button></div>
  </div>
  ${qSection("q-profile","Profile questions","asked once, at sign-up","Profile",grp("Profile"))}
  ${qSection("q-survey","General questionnaire","asked once after registering; students can edit their answers later","Survey",grp("Survey"))}
  ${qSection("q-upload","Per-conversation questions","asked with every file","Each upload",grp("Each upload"))}
 </div>`;
}
const nqRow=()=>`<div class="optrow"><input type="text" dir="rtl" class="nq-o" data-l="he" maxlength="60" aria-label="Option Hebrew"><input type="text" dir="rtl" class="nq-o" data-l="ar" maxlength="60" aria-label="Option Arabic"><input type="text" class="nq-o" data-l="en" maxlength="60" aria-label="Option English"><span></span></div>`;
function bindQuestions(){
 bindAnalysisSections();
 document.querySelectorAll("[data-q]").forEach(inp=>inp.onchange=()=>{const x=questions[inp.dataset.q];x.text[inp.dataset.l]=inp.value;qSync(x)});
 document.querySelectorAll("[data-o]").forEach(inp=>inp.onchange=()=>{const[i,j]=inp.dataset.o.split(".").map(Number);questions[i].opts[j][inp.dataset.l]=inp.value;qSync(questions[i])});
 document.querySelectorAll("[data-oadd]").forEach(b=>b.onclick=()=>{const x=questions[+b.dataset.oadd];const o={v:"opt_"+(++optSeq),he:"",ar:"",en:"",isNew:true};const oi=x.opts.findIndex(z=>z.v===OTHER);oi>=0?x.opts.splice(oi,0,o):x.opts.push(o);x.draft=LIVE;render()});
 document.querySelectorAll("[data-odel]").forEach(b=>b.onclick=async()=>{const[i,j]=b.dataset.odel.split(".").map(Number);const x=questions[i];x.opts.splice(j,1);render();await qSync(x);render()});
 document.querySelectorAll("[data-retire]").forEach(b=>b.onclick=async()=>{const x=questions[b.dataset.retire];x.retired=!x.retired;if(!await qSync(x)&&LIVE)x.retired=!x.retired;render()});
 document.querySelectorAll("[data-req]").forEach(b=>b.onclick=async()=>{const x=questions[b.dataset.req];x.required=!x.required;if(!await qSync(x)&&LIVE)x.required=!x.required;render()});
 document.querySelectorAll("[data-move]").forEach(b=>b.onclick=async()=>{const i=+b.dataset.move,dir=+b.dataset.dir,j=qMovable(questions[i],i,dir);if(j<0)return;
  if(LIVE&&questions[i].saved){const r=await api("POST","/research/questions/"+encodeURIComponent(questions[i].id),{move:dir<0?"up":"down"});if(!r.ok)return toast("Couldn't move this question.")}
  [questions[i],questions[j]]=[questions[j],questions[i]];render()});
 const nt=$("#nq-type");if(nt){
  const rows=$("#nq-rows");rows.innerHTML=nqRow()+nqRow();
  const sc=$("#nq-scope"),sync=()=>{
   const survey=sc.value==="Survey";
   [...nt.options].forEach(o=>{o.hidden=o.disabled=(o.value==="multi"||o.value==="note")&&!survey});
   if(nt.selectedOptions[0].disabled)nt.value="choice";
   const opts=nt.value==="choice"||nt.value==="multi";
   $("#nq-other-wrap").hidden=!opts;$("#nq-opts").hidden=!opts;$("#nq-req").closest("label").hidden=nt.value==="note"};
  nt.onchange=sync;sc.onchange=sync;sync();
  $("#nq-oadd").onclick=()=>rows.insertAdjacentHTML("beforeend",nqRow());
  $("#nq-add").onclick=async()=>{const he=$("#nq-he").value.trim(),ar=$("#nq-ar").value.trim(),en=$("#nq-en").value.trim();const bad=[];if(!he)bad.push($("#nq-he"));if(!ar)bad.push($("#nq-ar"));if(!en)bad.push($("#nq-en"));if(bad.length){flag(bad);return toast("Write the question in all three languages.")}
   const type=nt.value,x={id:"cq_"+(++qSeq),scope:$("#nq-scope").value,type,required:$("#nq-req").value==="1",retired:false,core:false,text:{he,ar,en},opts:[],saved:false};
   if(type==="note")x.required=false;
   if(type==="choice"||type==="multi"){
    x.opts=[...rows.querySelectorAll(".optrow")].map(r=>({v:"opt_"+(++optSeq),isNew:true,he:r.querySelector('[data-l="he"]').value.trim(),ar:r.querySelector('[data-l="ar"]').value.trim(),en:r.querySelector('[data-l="en"]').value.trim()})).filter(o=>o.he||o.ar||o.en);
    if(x.opts.length<2||!x.opts.every(o=>o.he&&o.ar&&o.en)){flag([...rows.querySelectorAll(".nq-o")].filter(i=>!i.value.trim()));return toast("Give at least two options, each in all three languages.")}
    if($("#nq-other").checked)x.opts.push({v:OTHER,he:"אחר",ar:"آخر",en:"Other",locked:true});
   }
   if(LIVE){const ok=await qSync(x);if(!ok)return}
   questions.push(x);toast(LIVE?"Question added.":"Question added (this test page doesn't save it).");render()}}
}
