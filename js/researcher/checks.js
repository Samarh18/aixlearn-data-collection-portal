// File checks tab: the minimum number of turns, and what is checked right now.

function checksView(){
 const r=Transcript.describeRules(checkLimits);
 const list=a=>`<ul>${a.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`;
 const labels=a=>a.map(x=>`<bdi class="chip">${esc(x)}</bdi>`).join(" ");
 const num=(id,label,v)=>`<label class="f"><span class="lt">${label}</span><input type="number" id="${id}" min="0" max="50" step="1" value="${v}"></label>`;
 return `<div class="stack">
  <div class="panel stack"><h3>Minimum messages</h3>
   <p class="muted">A conversation with fewer is not accepted. Changes apply to new uploads only.</p>
   <div class="grid2">${num("ck-student","From the student",checkLimits.minStudent)}${num("ck-model","From the AI model",checkLimits.minModel)}</div>
   <div id="ck-err" class="result err" hidden></div>
   <div class="row"><button class="btn small" id="ck-save">Save</button></div></div>
  <div class="panel stack"><h3>What is checked now: conversation file</h3>
   <h4>The file is rejected</h4>${list(r.rejected)}
   <h4>Accepted, but flagged for researchers</h4>${list(r.warnings)}
   <details><summary>Recognised speaker labels</summary>
    <h4>Student</h4><p>${labels(r.studentLabels)}</p><h4>AI model</h4><p>${labels(r.modelLabels)}</p></details></div>
 </div>`;
}
function bindChecks(){
 $("#ck-save").onclick=()=>{const read=id=>{const v=$(id).value.trim();return /^\d+$/.test(v)&&+v<=50?+v:null};
  const s=read("#ck-student"),m=read("#ck-model");
  if(s===null||m===null){flag([s===null?$("#ck-student"):null,m===null?$("#ck-model"):null].filter(Boolean));const e=$("#ck-err");e.textContent="Enter a whole number from 0 to 50.";e.hidden=false;return}
  const done=()=>{checkLimits={minStudent:s,minModel:m};toast("Saved.");render()};
  if(!LIVE)return done();
  busy($("#ck-save"),async()=>{const r=await api("PUT","/research/checks",{minStudent:s,minModel:m});if(!r.ok)return toast("Couldn't save.");done()})};
}
