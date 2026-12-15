// Codebook tab: pick the conversations (and which side of them) to code, then download one row per turn.
// Turns are split with the student and AI markers, the same way the file checks read them.

const cb=newFilter();let cbWho="";
const cbList=()=>convPick(cb);
const cbGroup=()=>({sids:cbList().map(s=>s.sid)});
function cbOut(){
 const l=cbList(),people=new Set(l.map(s=>s.pid)).size,turns=l.reduce((n,s)=>n+(s.turns||0),0);
 return `<p class="muted" aria-live="polite"><b>${vzNum(l.length)}</b> of ${vzNum(submissions.length)} conversations · <b>${vzNum(people)}</b> student${people===1?"":"s"} · about <b>${vzNum(turns)}</b> turns in all${cbWho?" (the file keeps only the "+(cbWho==="student"?"student's":"AI's")+" side)":""}</p>`;
}
function cbView(){
 return `<div class="stack"><div class="sectionhead"><p class="muted">Choose the conversations with the filters, then download the turns to code. Each row is one turn, with the conversation, round, purpose, exam sitting and course beside it, and empty <span class="mono">code</span> and <span class="mono">notes</span> columns to fill in.</p></div>
  ${convFilters(cb,"cb")}
  <div class="panel stack"><div class="row" style="gap:12px;align-items:flex-end;flex-wrap:wrap">
   <label class="f" style="margin:0"><span class="lt">Which turns</span><select id="cb-who"><option value=""${cbWho?"":" selected"}>Student and AI</option><option value="student"${cbWho==="student"?" selected":""}>Student turns only</option><option value="model"${cbWho==="model"?" selected":""}>AI turns only</option></select></label>
   ${dlButtons(["turns"])}</div>
   <div id="cb-out">${cbOut()}</div></div></div>`;
}
function bindCodebook(){
 bindConvFilters("cb",cb,()=>{$("#cb-out").innerHTML=cbOut()});
 $("#cb-who").onchange=e=>{cbWho=e.target.value;$("#cb-out").innerHTML=cbOut()};
 bindDownloads(["turns"],cbGroup,()=>({who:cbWho}));
}
