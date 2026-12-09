// Researcher dashboard shell: tabs and per-tab wiring.

const TABS=[["overview","Overview"],["participants","Participants"],["submissions","Submissions"],["analysis","Analysis"],["history","Student history"],["courses","Courses & rounds"],["questions","Questions"],["checks","File checks"],["lottery","Lottery & recontact"]];
function renderResearch(){
 return `<h1 class="dash-title">Researcher dashboard</h1>
  ${LIVE?`<div class="proto"><span class="lbl">${LOCAL_SITE?"Local test":"Test version"}</span><p>Not saved yet: changes in Courses &amp; rounds and Questions, and lottery draws. They reset on reload.</p></div>`:""}
  <div class="dash"><div class="tabs" role="tablist" aria-orientation="vertical">${TABS.map(([k,l])=>`<button role="tab" data-tab="${k}" aria-selected="${tab===k}">${l}</button>`).join("")}</div>
  <div class="dash-body">${({overview:ovView,participants:partView,submissions:subView,analysis:analysisView,history:historyView,courses:courseView,questions:qView,checks:checksView,lottery:lotView})[tab]()}</div></div>`;
}
function bindResearch(){
 document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{tab=b.dataset.tab;preview=null;render();if(LIVE)loadResearch()});
 const today=new Date().toISOString().slice(0,10);
 document.querySelectorAll("[data-csv]").forEach(b=>b.onclick=async()=>{const kind=b.dataset.csv;
  if(LIVE&&kind==="recontact"){const r=await api("POST","/research/recontact",{});if(!r.ok)return toast("Couldn't load the emails.");participants.forEach(p=>p.email=r.data.emails[p.pid])}
  downloadCsv(`aixlearn_${kind}_${today}.csv`,csv(kind))});
 const bindTab={participants:bindParticipants,submissions:bindSubmissions,analysis:bindAnalysis,history:bindHistory,courses:bindCourses,questions:bindQuestions,checks:bindChecks,lottery:bindLottery}[tab];
 if(bindTab)bindTab();
}
