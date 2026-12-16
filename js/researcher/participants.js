// Participants tab: filter the students, see how many, download the participants CSV for exactly those.
// Students are shown by code only. Earlier-wave participants did not answer the portal's consent boxes, so those show "—".

const pf={q:"",round:"",faculty:"",year:"",uploads:""};
const ptNorm=v=>String(v||"").trim().toLowerCase().replace(/\s+/g,"");
const ptCounts=()=>{const m=new Map();submissions.forEach(s=>m.set(s.pid,(m.get(s.pid)||0)+1));return m};
const ptList=()=>{
 const n=ptCounts(),q=ptNorm(pf.q);
 return participants.filter(p=>(!q||[p.code,p.short,p.pid].some(v=>ptNorm(v).includes(q)))&&(!pf.round||p.joined===pf.round)
  &&(!pf.faculty||p.faculty===pf.faculty)&&(!pf.year||p.year===pf.year)
  &&(!pf.uploads||(pf.uploads==="yes")===((n.get(p.pid)||0)>0)));
};
// Choices come from the questions, plus anything found in the data that is not among them.
const ptChoices=(id,key)=>{
 const x=questions.find(q=>q.id===id),base=x?x.opts.filter(o=>o.v!=="Other").map(o=>[o.v,o.en]):[];
 const seen=new Set(base.map(o=>o[0]));
 return base.concat([...new Set(participants.map(key).filter(Boolean))].filter(v=>!seen.has(v)).sort().map(v=>[v,v]));
};
const ptConsent=(p,yes)=>p.legacySource?'<span class="muted">—</span>':yes?'<span class="chip ok">Yes</span>':'<span class="chip neutral">No</span>';
function ptOut(){
 const l=ptList(),n=ptCounts(),uploaded=l.filter(p=>n.get(p.pid)).length;
 return `<p class="muted" aria-live="polite"><b>${vzNum(l.length)}</b> of ${vzNum(participants.length)} students · ${vzNum(uploaded)} with at least one conversation</p>
 <div class="tablewrap"><table><thead><tr><th>Code</th><th>Joined</th><th>Faculty</th><th>Year</th><th>Grades consent</th><th>Recontact</th><th class="num">Files</th><th class="num">Tickets</th><th>Status</th></tr></thead><tbody>
 ${l.map(p=>{const r=rounds.find(x=>x.id===p.joined);return `<tr><td class="mono" title="${esc(p.code||"")}">${esc(p.short||"—")}</td><td>${esc(r?anRoundName(r):p.joined||"—")}</td><td>${esc(p.faculty)}${p.facultyOther?": "+esc(p.facultyOther):""}</td><td>${esc(p.year)}${p.yearOther?": "+esc(p.yearOther):""}</td><td>${ptConsent(p,p.consentGrades)}</td><td>${p.legacySource?'<span class="muted">—</span>':p.recontact?'<span class="chip acc">Opted in</span>':'<span class="chip neutral">No</span>'}</td><td class="num">${n.get(p.pid)||0}</td><td class="num">${ticketTotal(p.pid)}</td><td>${p.withdrawn?'<span class="chip err">Withdrawn</span>':'<span class="chip ok">Active</span>'}</td></tr>`}).join("")}
 </tbody></table></div>`;
}
function partView(){
 const sel=(k,label,opts)=>`<label class="f"><span class="lt">${label}</span><span class="ctl"><select data-pf="${k}"><option value="">All</option>${opts.map(([v,t])=>`<option value="${esc(v)}"${pf[k]===v?" selected":""}>${esc(t)}</option>`).join("")}</select></span></label>`;
 return `<div class="stack"><p class="muted">Students are shown by code only. A winner's email is shown in the Lottery tab. Choose a group with the filters, then download exactly what is shown.</p>
 <div class="vfilters"><label class="f" style="flex:1 1 220px;max-width:300px"><span class="lt">Student code</span><span class="ctl"><input type="text" id="pf-q" list="pf-codes" dir="ltr" autocomplete="off" spellcheck="false" placeholder="Search or pick a code" value="${esc(pf.q)}"><datalist id="pf-codes">${participants.map(p=>`<option value="${esc(p.short||p.pid)}"></option>`).join("")}</datalist></span></label>
  ${sel("round","Joined in",rounds.map(r=>[r.id,anRoundName(r)]))}
  ${sel("faculty","Faculty",ptChoices("q_faculty",p=>p.faculty))}
  ${sel("year","Year of study",ptChoices("q_year",p=>p.year))}
  ${sel("uploads","Conversations",[["yes","Has uploaded"],["no","Not uploaded yet"]])}
  <button class="linkbtn" id="pf-clear">Clear filters</button></div>
 <div class="panel stack">${dlButtons(["participants"])}</div>
 <div id="pt-out" class="stack">${ptOut()}</div></div>`;
}
function bindParticipants(){
 const redraw=()=>{$("#pt-out").innerHTML=ptOut()};
 $("#pf-q").oninput=e=>{pf.q=e.target.value;redraw()};
 document.querySelectorAll("[data-pf]").forEach(el=>el.onchange=()=>{pf[el.dataset.pf]=el.value;redraw()});
 $("#pf-clear").onclick=()=>{Object.assign(pf,{q:"",round:"",faculty:"",year:"",uploads:""});render()};
 bindDownloads(["participants"],()=>({sids:[],pids:ptList().map(p=>p.pid),withPdf:[]}));
}
