// File checks tab: the minimum number of turns, and what is checked right now.

// The daily self-check: every stored file is read again and compared with what was saved at upload.
let healthRuns=null;
const hcWhen=iso=>new Date(iso).toLocaleString("en-GB",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
function hcHtml(){
 if(!LIVE)return `<p class="muted">The self-check runs on the live site only.</p>`;
 if(!healthRuns)return `<p class="muted">Loading…</p>`;
 if(!healthRuns.length)return `<p class="muted">It has not run yet. The first run is tonight, or press “Run now”.</p>`;
 const [last,...older]=healthRuns,partial=last.filesChecked<last.filesTotal;
 const verdict=last.problemCount?`<span class="chip err">${last.problemCount} problem${last.problemCount===1?"":"s"}</span>`:partial?`<span class="chip">Partial run</span>`:`<span class="chip ok">No problems</span>`;
 return `<p>${verdict} <span class="muted">Last run ${esc(hcWhen(last.at))} (${last.trigger==="daily"?"nightly":"started by a researcher"}): ${last.filesChecked} of ${last.filesTotal} conversation${last.filesTotal===1?"":"s"} checked${last.orphanFiles===null?"":`, ${last.orphanFiles} unreferenced file${last.orphanFiles===1?"":"s"} in storage`}, ${last.seconds} s.</span></p>
  ${partial?`<p class="muted">Not everything was checked in the time available. The nightly run checks all files.</p>`:""}
  ${last.problems.length?`<div class="tablewrap"><table><thead><tr><th>Conversation</th><th>Problem</th></tr></thead><tbody>${last.problems.map(p=>`<tr><td class="mono">${esc(p.sid)}</td><td>${esc(p.issue)}</td></tr>`).join("")}</tbody></table></div>${last.problemCount>last.problems.length?`<p class="muted">Showing the first ${last.problems.length}.</p>`:""}`:""}
  ${older.length?`<details><summary>Earlier runs</summary><div class="tablewrap"><table><thead><tr><th>When</th><th>Run</th><th class="num">Checked</th><th class="num">Problems</th></tr></thead><tbody>${older.map(r=>`<tr><td>${esc(hcWhen(r.at))}</td><td>${r.trigger==="daily"?"Nightly":"Manual"}</td><td class="num">${r.filesChecked} of ${r.filesTotal}</td><td class="num">${r.problemCount}</td></tr>`).join("")}</tbody></table></div></details>`:""}`;
}
async function hcLoad(method="GET"){
 const r=await api(method,"/research/health",method==="POST"?{}:undefined);
 if(!r.ok){toast("Couldn't load the self-check.");return false}
 healthRuns=r.data.runs;const out=$("#hc-out");if(out)out.innerHTML=hcHtml();return true;
}
// Speaker labels: the built-in ones, and the ones the researchers add. New labels apply to new uploads.
let customLabels=[];
function lblPanel(r,labels){
 const mine=sp=>customLabels.filter(l=>l.speaker===sp);
 const chips=sp=>mine(sp).map(l=>`<span class="chip acc"><bdi>${esc(l.label)}</bdi> <button class="iconbtn" data-lbl-del="${l.id}" aria-label="Remove the label ${esc(l.label)}" title="Remove">${X_ICON}</button></span>`).join(" ");
 return `<div class="panel stack"><div><h3>Recognised speaker labels</h3><p class="muted">A line that starts with one of these, followed by a colon, marks who is speaking. Add the labels students use that are missing here. A new label applies to new uploads only.</p></div>
  <h4>Student</h4><p>${labels(r.studentLabels)} ${chips("student")}</p>
  <h4>AI model</h4><p>${labels(r.modelLabels)} ${chips("model")}</p>
  <div class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><label class="f" style="margin:0"><span class="lt">Add a label for</span><select id="lb-who"><option value="student">Student</option><option value="model">AI model</option></select></label>
   <label class="f" style="margin:0"><span class="lt">Label (2 to 30 characters, no colon)</span><input type="text" id="lb-text" maxlength="30" autocomplete="off"></label>
   <button class="btn small" id="lb-add">Add label</button></div>
  <div id="lb-err" class="result err" role="alert" hidden></div></div>`;
}
function checksView(){
 const r=Transcript.describeRules(checkLimits);
 const list=a=>`<ul>${a.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`;
 const labels=a=>a.map(x=>`<bdi class="chip">${esc(x)}</bdi>`).join(" ");
 const num=(id,label,v)=>`<label class="f"><span class="lt">${label}</span><input type="number" id="${id}" min="0" max="50" step="1" value="${v}"></label>`;
 return `<div class="stack">
  <div class="panel stack"><div class="sectionhead"><div><h3>Daily self-check</h3><p class="muted">Every night, each stored conversation is read again, run through the file checker and compared with what was saved at upload. Expected result: no problems.</p></div><button class="btn ghost small" id="hc-run">Run now</button></div><div id="hc-out" class="stack">${hcHtml()}</div></div>
  <div class="panel stack"><h3>Minimum messages</h3>
   <p class="muted">A conversation with fewer is not accepted. Changes apply to new uploads only.</p>
   <div class="grid2">${num("ck-student","From the student",checkLimits.minStudent)}${num("ck-model","From the AI model",checkLimits.minModel)}</div>
   <div id="ck-err" class="result err" hidden></div>
   <div class="row"><button class="btn small" id="ck-save">Save</button></div></div>
  <div class="panel stack"><h3>What is checked now: conversation file</h3>
   <h4>The file is rejected</h4>${list(r.rejected)}
   <h4>Accepted, but flagged for researchers</h4>${list(r.warnings)}
  </div>
  ${lblPanel(r,labels)}
 </div>`;
}
function bindChecks(){
 const lbErr=m=>{const e=$("#lb-err");e.textContent=m;e.hidden=false};
 $("#lb-add").onclick=()=>busy($("#lb-add"),async()=>{
  const label=$("#lb-text").value.trim();
  if(label.length<2||/[:;：；]/.test(label)){flag([$("#lb-text")]);return lbErr("Write 2 to 30 characters, without a colon.")}
  if(!LIVE)return toast("Labels can be added on the live site only.");
  const r=await api("POST","/research/labels",{speaker:$("#lb-who").value,label});
  if(!r.ok)return lbErr(r.error==="exists"?"This label is already recognised.":"Couldn't add the label.");
  customLabels.push(r.data.label);toast("Label added. It applies to new uploads.");render()});
 document.querySelectorAll("[data-lbl-del]").forEach(b=>b.onclick=()=>busy(b,async()=>{
  if(!LIVE)return;
  const r=await api("DELETE","/research/labels/"+b.dataset.lblDel);
  if(!r.ok)return toast(r.error==="inUse"?"A stored conversation was read with this label, so it can't be removed.":"Couldn't remove the label.");
  customLabels=customLabels.filter(l=>String(l.id)!==b.dataset.lblDel);render()}));
 if(LIVE){hcLoad();$("#hc-run").onclick=()=>busy($("#hc-run"),async()=>{if(await hcLoad("POST"))toast("Self-check finished.")})}
 else $("#hc-run").hidden=true;
 $("#ck-save").onclick=()=>{const read=id=>{const v=$(id).value.trim();return /^\d+$/.test(v)&&+v<=50?+v:null};
  const s=read("#ck-student"),m=read("#ck-model");
  if(s===null||m===null){flag([s===null?$("#ck-student"):null,m===null?$("#ck-model"):null].filter(Boolean));const e=$("#ck-err");e.textContent="Enter a whole number from 0 to 50.";e.hidden=false;return}
  const done=()=>{checkLimits={minStudent:s,minModel:m};toast("Saved.");render()};
  if(!LIVE)return done();
  busy($("#ck-save"),async()=>{const r=await api("PUT","/research/checks",{minStudent:s,minModel:m});if(!r.ok)return toast("Couldn't save.");done()})};
}
