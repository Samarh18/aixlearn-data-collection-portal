// Researcher dashboard shell: tabs and per-tab wiring.

const TABS=[["overview","Overview"],["participants","Participants"],["submissions","Submissions"],["analysis","Analysis"],["patterns","Patterns"],["codebook","Codebook"],["history","Student history"],["courses","Courses & rounds"],["questions","Questions"],["checks","File checks"],["lottery","Lottery"],["recontact","Recontact"],["audit","Audit log"],["costs","Costs"]];
function renderResearch(){
 return `<h1 class="dash-title">Researcher dashboard</h1>
  <div class="dash"><div class="tabs" role="tablist" aria-orientation="vertical">${TABS.map(([k,l])=>`<button role="tab" data-tab="${k}" aria-selected="${tab===k}">${l}</button>`).join("")}</div>
  <div class="dash-body"><h2 class="tab-heading">${TABS.find(x=>x[0]===tab)[1]}</h2>${({overview:ovView,participants:partView,submissions:subView,analysis:analysisView,patterns:patView,codebook:cbView,history:historyView,courses:courseView,questions:qView,checks:checksView,lottery:lotView,recontact:recView,audit:auditView,costs:costView})[tab]()}</div></div>`;
}
function bindResearch(){
 document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{tab=b.dataset.tab;preview=null;render();if(LIVE)loadResearch()});
 const today=new Date().toISOString().slice(0,10);
 document.querySelectorAll("[data-csv]").forEach(b=>b.onclick=async()=>{const kind=b.dataset.csv;
  if(LIVE&&kind==="recontact"){const r=await api("POST","/research/recontact",{});if(!r.ok)return toast("Couldn't load the emails.");participants.forEach(p=>p.email=r.data.emails[p.pid])}
  downloadCsv(`aixlearn_${kind}_${today}.csv`,csv(kind))});
 const bindTab={participants:bindParticipants,submissions:bindSubmissions,analysis:bindAnalysis,patterns:bindPatterns,codebook:bindCodebook,history:bindHistory,courses:bindCourses,questions:bindQuestions,checks:bindChecks,lottery:bindLottery,recontact:bindRecontact,audit:bindAudit,costs:bindCosts}[tab];
 if(bindTab)bindTab();
}
