// Upload a conversation, submissions list and withdrawal.

const mk=r=>esc(r).replace("{u}",'<code dir="ltr">User:</code>').replace("{a}",'<code dir="ltr">AI:</code>');
const fileSection=()=>`<section class="filesec">
 <div class="filehead"><span class="fileicon">${DOC_ICON}</span><div><h3>${t("fileLabel")}${STAR}${ticketMark()}</h3><p class="muted">${t("fileIntro")}</p></div></div>
 <div class="must"><span class="tag">${t("reqTag")}</span><p>${mk(T[lang].reqs[1])}</p><pre dir="ltr">${esc(t("reqSample"))}</pre><p class="warn">${t("reqNoMarkers")}</p></div>
 <ul class="reqs">${T[lang].reqs.filter((_,i)=>i!==1).map(r=>`<li>${CHECK_ICON}<span>${mk(r)}</span></li>`).join("")}<li>${CHECK_ICON}<span>${esc(t("reqTurns",turnLimits()))}</span></li></ul>
 <label class="filepick"><input type="file" id="up-file" accept=".txt,text/plain"><span class="btn small" aria-hidden="true">${t("chooseFile")}</span><span id="up-fname" class="muted">${esc(pendingFile?pendingFile.name:t("noFileChosen"))}</span></label>
 <div id="up-file-status" role="status" hidden></div>
 <details class="howto"><summary>${t("howFile")}</summary>
  <ol>${T[lang].howSteps.map((x,i)=>i===1?`<li class="rec"><span>${esc(x)} <span class="tag">${t("tagRec")}</span></span><small>${t("promptNote")}</small></li>`:`<li>${esc(x)}</li>`).join("")}</ol>
  <div class="promptbox"><div class="promptbar"><span>${t("promptLabel")}</span><button class="btn ghost small" id="copy-prompt">${COPY_ICON}<span>${t("copyPrompt")}</span></button></div><pre id="prompt-text" dir="ltr">${esc(PROMPT)}</pre></div>
  <div class="examples"><h4>${t("examplesTitle")}</h4>
   <div class="exgrid">${T[lang].examples.map(e=>`<figure class="ex"><figcaption>${CHECK_ICON}<span>${esc(e[0])}</span></figcaption><pre>${esc(e[1])}</pre></figure>`).join("")}</div>
   <p class="muted notacc">${t("notAccepted")}</p>
  </div>
 </details>
 ${LIVE?"":`<div class="proto"><span class="lbl">${t("demoHint")}</span><div class="btns"><button class="btn ghost small" id="up-sample-ok">${t("sampleOk")}</button><button class="btn ghost small" id="up-sample-bad">${t("sampleBad")}</button><button class="btn ghost small" id="up-sample-dup">${t("sampleDup")}</button><button class="btn ghost small" id="up-sample-pdf" ${S.uploadDraft.purpose==="Assignment"?"":"hidden"}>${t("sampleOkPdf")}</button></div></div>`}
</section>`;
const partnerRow=(v="")=>`<div class="prow"><input type="email" class="partner-email" dir="ltr" maxlength="100" autocomplete="off" placeholder="name@campus.technion.ac.il" aria-label="${esc(t("partnerEmail"))}" value="${esc(v)}"><button type="button" class="iconbtn prm" aria-label="${esc(t("partnerRemove"))}" title="${esc(t("partnerRemove"))}">${X_ICON}</button></div>`;
const partnerFields=(show,list)=>`<div class="partners" id="up-partner-email-wrap" ${show?"":"hidden"}><span class="lt">${esc(t("partnerEmail"))}${STAR}</span><div id="up-partners">${(list&&list.length?list:[""]).map(partnerRow).join("")}</div><span class="hint">${esc(t("emailHint"))}</span><button type="button" class="linkbtn" id="up-partner-add">+ ${esc(t("partnerAdd"))}</button></div>`;
const partnerValues=()=>[...document.querySelectorAll(".partner-email")].map(i=>i.value.trim().toLowerCase());
function bindPartners(){
 const box=$("#up-partners"),add=$("#up-partner-add");
 // one row has nothing to remove; hide "add" at the limit
 const sync=()=>{box.querySelectorAll(".prm").forEach(b=>b.hidden=box.children.length===1);add.hidden=box.children.length>=MAX_PARTNERS};
 add.onclick=()=>{box.insertAdjacentHTML("beforeend",partnerRow());sync();box.lastElementChild.querySelector("input").focus()};
 box.onclick=e=>{const b=e.target.closest(".prm");if(b){b.parentElement.remove();sync();box.querySelector("input").focus()}};
 sync();
}
const pdfSection=show=>`<section class="pdfsec" id="up-pdf-wrap" ${show?"":"hidden"}>
 <div class="filehead"><span class="fileicon">${DOC_ICON}</span><div><h3>${t("pdfLabel")} <span class="muted">${t("opt")}</span>${ticketMark()}</h3><p>${t("pdfIntro")}</p></div></div>
 <span class="ticket big">${TICKET_ICON}<span>${esc(t("pdfBadge"))}</span></span>
 <label class="filepick"><input type="file" id="up-pdf"><span class="btn small" aria-hidden="true">${t("chooseFile")}</span><span id="up-pdfname" class="muted">${esc(pendingPdf?pendingPdf.name:t("noFileChosen"))}</span></label>
 <div class="row" id="up-pdf-state" hidden><span class="muted" id="up-pdf-counted">${esc(t("pdfCounted"))}</span><button type="button" class="linkbtn" id="up-pdf-remove">${esc(t("partnerRemove"))}</button></div>
 <div id="up-pdf-ok" class="result ok" role="status" hidden><b>${esc(t("pdfValid"))}</b></div>
 <div id="up-pdf-err" role="alert" hidden></div>
</section>`;
// File name, "already counted" line and the extra-ticket badge all follow pendingPdf.
function showPdf(){const name=$("#up-pdfname");if(!name)return;const counted=!!pendingPdf&&pdfCounted(S.me.pid,pendingPdf.id);
 name.textContent=pendingPdf?pendingPdf.name:t("noFileChosen");$("#up-pdf-state").hidden=!pendingPdf;$("#up-pdf-ok").hidden=!pendingPdf;$("#up-pdf-counted").hidden=!counted;$("#up-pdf-wrap .ticket").hidden=counted}
// Checks run the moment a file is chosen, not on Submit. A file that fails is not attached.
function fileStatus(kind,html){const e=$("#up-file-status");e.className=kind==="check"?"note":"result "+kind;e.innerHTML=html;e.hidden=false}
function rejectFile(key,params){pendingFile=null;$("#up-fname").textContent=t("noFileChosen");fileStatus("err",`<b>${esc(t("fileRejected"))}</b>${esc(t(key,params))}${rejectHelpHtml()}`)}
function attachFile(name,text,turns,blob){pendingFile={name,text,turns,blob};$("#up-fname").textContent=name;
 fileStatus("ok",`<b>${esc(t("fileValid"))}</b>${esc(t("msgsFound",{t:turns}))}`)}
function acceptFile(name,text,problem){
 $(".filesec .filepick").classList.remove("invalid");
 let v=validate(name,text,problem);if(v.ok&&isDuplicate(text))v={ok:false,key:"vDup"};
 if(!v.ok)return rejectFile(v.key,v.params);
 attachFile(name,text,v.turns)}
// Counts picks so a slow answer about an earlier file is ignored; checking is true while the server looks.
const picks={file:0,pdf:0},checking={file:false,pdf:false};
const MAX_BYTES={file:25*1024*1024,pdf:25*1024*1024},MAX_BOTH=28*1024*1024;   // the two travel in one request; Azure refuses over 30 MB
// Asks the server about a chosen file. Returns null if the answer no longer matters.
async function serverCheck(kind,f){
 const n=++picks[kind];
 if(f.size>MAX_BYTES[kind])return{ok:false,error:"vTooBig",data:{params:{mb:MAX_BYTES[kind]/1024/1024}}};
 const form=new FormData();if(kind==="pdf")form.append("kind","pdf");form.append("file",f);
 checking[kind]=true;
 const r=await api("POST","/files/check",form);
 if(n!==picks[kind])return null;
 checking[kind]=false;
 if(r.status===401||r.status===403){signedOut();return null}
 return $("#up-file")?r:null;
}
function syncCond(){const pu=$("#up-purpose");if(!pu)return;const ex=pu.value==="Exam prep";$("#up-pdf-wrap").hidden=pu.value!=="Assignment";if($("#up-sample-pdf"))$("#up-sample-pdf").hidden=pu.value!=="Assignment";const as=pu.value==="Assignment";$("#up-partner-wrap").hidden=!as;$("#up-asgn-wrap").hidden=!as;$("#up-partner-email-wrap").hidden=!(as&&$("#up-partner").value==="Yes");$("#up-moed-wrap").hidden=!ex;$("#up-reason-wrap").hidden=!(ex&&$("#up-moed").value==="Moed B")}
// The assignment's number: optional, a list from 1 to 20 and a way to type any other number.
const asgnField=d=>`<label class="f" id="up-asgn-wrap" ${d.purpose==="Assignment"?"":"hidden"}><span class="lt">${esc(t("asgnNo"))}</span><span class="ctl"><select id="up-asgn" data-other="up-asgn-other"><option value="">${esc(t("asgnNone"))}</option>${Array.from({length:20},(_,i)=>`<option value="${i+1}" ${String(d.asgn)===String(i+1)?"selected":""}>${i+1}</option>`).join("")}<option value="${OTHER}" ${d.asgn===OTHER?"selected":""}>${esc(t("asgnOther"))}</option></select><input type="text" id="up-asgn-other" class="other-input" dir="ltr" inputmode="numeric" maxlength="3" placeholder="${esc(t("asgnEnter"))}" aria-label="${esc(t("asgnNo"))}" value="${esc(d.asgnOther||"")}" ${d.asgn===OTHER?"":"hidden"}></span><span class="hint">${esc(t("asgnHint"))}</span></label>`;
function homeView(){
 const mine=submissions.filter(s=>s.pid===S.me.pid);
 const n=ticketTotal(S.me.pid);
 const d=S.uploadDraft;
 const LR=S.lastResult;
 const exam=d.purpose==="Exam prep",moedB=exam&&d.moed==="Moed B";
 return `<div class="stack reg">
  <h2>${t("uploadTitle")}</h2>
  <section class="tkstrip" aria-label="${esc(t("haveNow"))}">
   <div class="tkstub">
    <span class="tk-icon" aria-hidden="true">${TICKET_ICON}</span>
    <div class="tk-body"><span class="tk-eye">${t("haveNow")}</span><span class="tk-count">${esc(tp(n))}</span><span class="tk-sub">${t("tkSub")}</span></div>
   </div>
   <details class="howto"><summary>${t("tkHow")}</summary><p class="tkwhen">${t("tkWhen")}</p><ul class="tkpts">${T[lang].howTicketPts.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></details>
  </section>
   ${LR&&LR.ok?`<div class="panel stack">
    <div class="result ok" role="status"><b>${t("fileAccepted")}</b>${esc(t("acceptedMsg",{t:LR.turns,tp:tp(LR.tickets),x:LR.pdf?t("pdfEarned"):""}))}</div>
    <div class="row"><button class="btn" id="up-again">${t("againSame")}</button><button class="btn ghost" id="up-new">${t("againNew")}</button></div>
   </div>`:`<div class="panel stack">
    ${S.reused?`<div class="note">${esc(t("reusedNote"))}</div>`:""}
    <label class="f"><span class="lt">${esc(q("q_course"))}${STAR}</span><span class="ctl">${courseSelect(d.course,d.courseOther)}</span><span class="hint"></span></label>
    <label class="f"><span class="lt">${esc(q("q_tool"))}${STAR}</span><span class="ctl">${selO("up-tool","q_tool",d.tool,d.toolOther)}</span><span class="hint"></span></label>
    <label class="f"><span class="lt">${esc(q("q_purpose"))}${STAR}</span><span class="ctl">${selO("up-purpose","q_purpose",d.purpose,d.purposeOther)}</span><span class="hint"></span></label>
    <label class="f" id="up-moed-wrap" ${exam?"":"hidden"}><span class="lt">${esc(q("q_moed"))}${STAR}</span><span class="ctl"><select id="up-moed">${optsQ("q_moed",d.moed)}</select></span><span class="hint"></span></label>
    <label class="f" id="up-reason-wrap" ${moedB?"":"hidden"}><span class="lt">${esc(q("q_reason"))}${STAR}</span><span class="ctl">${selO("up-reason","q_reason",d.reason,d.reasonOther)}</span><span class="hint"></span></label>
    <label class="f" id="up-partner-wrap" ${d.purpose==="Assignment"?"":"hidden"}><span class="lt">${esc(q("q_partner"))}${STAR}</span><span class="ctl"><select id="up-partner">${optsQ("q_partner",d.partner)}</select></span><span class="hint">${esc(t("partnerHint"))}</span></label>
    ${partnerFields(d.purpose==="Assignment"&&d.partner==="Yes",d.partnerEmails)}
    ${asgnField(d)}
    ${customFields("Each upload",d.custom||{})}
    ${pdfSection(d.purpose==="Assignment")}
    ${fileSection()}
    <div id="up-err" class="result err" role="alert" hidden></div>
    ${LR?`<div class="result err" role="alert"><b>${t("fileRejected")}</b>${esc(t(LR.key,LR.params))}${rejectHelpHtml()}</div>`:""}
    <div class="row"><button class="btn" id="up-submit">${t("submit")}</button></div>
   </div>`}
  <div class="panel stack">
   <h3>${t("mySubs")}</h3>
   ${mine.length?`<div class="tablewrap"><table><thead><tr><th>${t("thCourse")}</th><th>${t("thDate")}</th><th>${t("thStatus")}</th><th class="num">${t("thTickets")}</th></tr></thead><tbody>
    ${mine.map(s=>`<tr><td class="wrapcell">${courseHtml(s)}</td><td class="mono"><bdi>${s.date}</bdi></td><td>${s.ok?`<span class="chip ok">${t("accepted")}</span>`:`<span class="chip err">${t("needsFix")}</span>`}${s.pdf?` <span class="chip acc">${t("pdfChip")}</span>`:""}</td><td class="num">${ticketsFor(s)}</td></tr>`).join("")}
   </tbody></table></div>`:`<p class="muted">${t("nothingYet")}</p>`}
  </div>
  <div class="panel stack withdraw">
   <h3>${t("wdTitle")}</h3>
   <p class="muted">${t("wdIntro")}</p>
   <div class="wdpart"><h4>${t("wdSomeTitle")}</h4>
    ${mine.length?`<ul class="rmlist">${mine.map(s=>`<li><span>${courseHtml(s)} <span class="muted">· <bdi class="mono">${s.date}</bdi></span></span><button class="btn danger-ghost small" data-rm="${s.sid}">${t("removeOne")}</button></li>`).join("")}</ul>`:`<p class="muted">${t("nothingYet")}</p>`}
   </div>
   <div class="wdpart"><h4>${t("wdAllTitle")}</h4><p class="muted">${t("wdBody")}</p><div class="row"><button class="btn danger-ghost small" id="me-withdraw">${t("withdraw")}</button></div></div>
  </div>
  ${contactHtml()}
  <div class="modal" id="wd-modal" hidden><div class="modal-box stack" role="dialog" aria-modal="true" aria-labelledby="wd-q">
   <h2 id="wd-q"></h2>
   <p class="muted" id="wd-body"></p>
   <div class="row" style="justify-content:flex-end"><button class="btn ghost" id="wd-cancel">${t("cancel")}</button><button class="btn danger" id="wd-yes"></button></div>
  </div></div>
 </div>`;
}
function bindUploadForm(){
 const save=()=>{const pu=$("#up-purpose").value,ex=pu==="Exam prep",mo=ex?$("#up-moed").value:"";
  const co=$("#up-course").dataset.value;const pa=pu==="Assignment"?$("#up-partner").value:"";
  const ag=pu==="Assignment"?$("#up-asgn").value:"",ao=ag===OTHER?$("#up-asgn-other").value.trim():"";
  S.uploadDraft={asgn:ag,asgnOther:ao,assignmentNo:ag===OTHER?(/^\d{1,3}$/.test(ao)&&+ao>=1?+ao:null):ag?+ag:null,partner:pa,partnerEmails:pa==="Yes"?partnerValues():[],course:co,courseOther:co===OTHER?$("#up-course-other").value.trim():"",tool:$("#up-tool").value,toolOther:otherVal("up-tool"),purpose:pu,purposeOther:otherVal("up-purpose"),moed:mo,reason:mo==="Moed B"?$("#up-reason").value:"",reasonOther:mo==="Moed B"?otherVal("up-reason"):""}};
 bindCoursePicker();bindPartners();
 $("#up-purpose").addEventListener("change",()=>{if($("#up-purpose").value!=="Assignment"){pendingPdf=null;showPdf();$("#up-pdf-err").hidden=true}syncCond()});$("#up-moed").addEventListener("change",syncCond);$("#up-partner").addEventListener("change",syncCond);
 $("#up-file").onchange=async e=>{const f=e.target.files[0];if(!f)return;e.target.value="";
  pendingFile=null;$("#up-fname").textContent=t("noFileChosen");$(".filesec .filepick").classList.remove("invalid");fileStatus("check",esc(t("fileChecking")));
  if(!LIVE){const d=Transcript.decodeText(new Uint8Array(await f.arrayBuffer()));return acceptFile(f.name,d.text,d.problem)}
  const r=await serverCheck("file",f);if(!r)return;
  if(!r.ok)return rejectFile(r.error,r.data.params);
  attachFile(f.name,Transcript.decodeText(new Uint8Array(await f.arrayBuffer())).text,r.data.turns,f)};
 if(pendingFile)fileStatus("ok",`<b>${esc(t("fileValid"))}</b>${esc(t("msgsFound",{t:pendingFile.turns}))}`);
 const pdfMsg=(kind,text)=>{const e=$("#up-pdf-err");e.className=kind==="check"?"note":"result err";e.textContent=text;e.hidden=false};
 const setPdf=(name,size,body)=>{const r=validatePdf(name,body.slice(0,5));$("#up-pdf-wrap .filepick").classList.remove("invalid");
  if(!r.ok){pendingPdf=null;showPdf();pdfMsg("err",t(r.key,{f:"\u2068"+name+"\u2069"}));return}
  $("#up-pdf-err").hidden=true;pendingPdf={name,size,id:fileId(body)};showPdf()};
 $("#up-pdf").onchange=async e=>{const f=e.target.files[0];if(!f)return;e.target.value="";pdfMsg("check",t("fileChecking"));
  if(!LIVE){const fr=new FileReader();fr.onload=()=>setPdf(f.name,f.size,fr.result);return fr.readAsText(f,"latin1")}
  pendingPdf=null;showPdf();
  const r=await serverCheck("pdf",f);if(!r)return;
  if(!r.ok)return pdfMsg("err",t(r.error,{...r.data.params,f:"\u2068"+f.name+"\u2069"}));
  $("#up-pdf-err").hidden=true;pendingPdf={name:f.name,size:f.size,id:r.data.id,blob:f};showPdf()};
 $("#up-pdf-remove").onclick=()=>{pendingPdf=null;showPdf()};
 showPdf();
 if(!LIVE){
  $("#up-sample-pdf").onclick=()=>{setPdf("assignment_sample.pdf",184320,"%PDF-sample");toast(t("sampleAttached",{f:"assignment_sample.pdf"}))};
  $("#up-sample-ok").onclick=()=>acceptFile("bayes_chat.txt",SAMPLE_OK+`\nUser: sample ${++sampleSeq}\nAI: ok`);
  $("#up-sample-bad").onclick=()=>acceptFile("my_notes.txt",SAMPLE_BAD);
  $("#up-sample-dup").onclick=()=>{const x=submissions.filter(s=>s.ok).pop();if(x)acceptFile("same_chat.txt",x.text)};
 }
 $("#up-submit").onclick=()=>{const e=$("#up-err");
  // Don't send while a chosen file is still being checked, or it would be left out.
  if(checking.file||checking.pdf){e.textContent=t("fileChecking");e.hidden=false;return}
  save();const d=S.uploadDraft;const miss=[];const ex=d.purpose==="Exam prep";
  const bad=[];const need=(ok,el,msg)=>{if(!ok){bad.push(el);if(!miss.includes(msg))miss.push(msg)}};
  need(d.course,$("#up-course"),t("mCourse"));need(d.course!==OTHER||d.courseOther,$("#up-course-other"),t("mOther"));
  need(d.tool,$("#up-tool"),t("mTool"));
  need(d.purpose,$("#up-purpose"),t("mPurpose"));
  if(d.purpose==="Assignment"){need(d.partner,$("#up-partner"),t("mPartner"));
   if(d.partner==="Yes"){const me=S.me.email.toLowerCase();document.querySelectorAll(".partner-email").forEach((el,i)=>{const v=d.partnerEmails[i];
    need(v!==me,el,t("mPartnerSelf"));if(v!==me)need(isTechnion(v),el,t("mPartnerEmail"));need(!v||d.partnerEmails.indexOf(v)===i,el,t("mPartnerDup"))})}}
  if(d.purpose==="Assignment"&&d.asgn===OTHER)need(d.assignmentNo!==null,$("#up-asgn-other"),t("mAsgn"));
  if(ex)need(d.moed,$("#up-moed"),t("mMoed"));
  if(d.moed==="Moed B"){need(d.reason,$("#up-reason"),t("mReason"))}
  const cust=readCustom("Each upload",need);d.custom=cust;
  need(pendingFile,$(".filesec .filepick"),t("mFile"));
  if(bad.length){flag(bad);e.textContent=t("stillNeeded",{x:listJoin(miss)});e.hidden=false;return}
  e.hidden=true;
  if(LIVE)return busy($("#up-submit"),()=>submitLive(d));
  let v=validate(pendingFile.name,pendingFile.text);if(v.ok&&isDuplicate(pendingFile.text))v={ok:false,key:"vDup"};const num=d.course===OTHER?"other":d.course;
  if(!v.ok){S.lastResult={ok:false,key:v.key,params:v.params};render();return}
  const s={sid:"S"+String(submissions.length+1).padStart(4,"0"),pid:S.me.pid,course:num,courseText:d.course===OTHER?d.courseOther:"",tool:d.tool,toolOther:d.toolOther,moed:d.moed,reason:d.reason,reasonOther:d.reasonOther,purpose:d.purpose,purposeOther:d.purposeOther,partner:d.partner,partnerEmails:d.partnerEmails,assignmentNo:d.purpose==="Assignment"?d.assignmentNo:null,date:"2027-02-14",ok:true,error:"",turns:v.turns,text:pendingFile.text,round:"R1",custom:cust};s.file=fname(s);if(d.purpose==="Assignment"&&pendingPdf)s.pdf={name:pdfName(s),size:pendingPdf.size,id:pendingPdf.id};
  submissions.push(s);S.lastResult={ok:true,turns:v.turns,tickets:ticketsFor(s),pdf:earnsPdf(s)};S.lastDetails={draft:{...d},pdf:s.pdf?pendingPdf:null};S.reused=false;S.uploadDraft={};pendingFile=null;pendingPdf=null;render()};
}
async function submitLive(d){
 const form=new FormData();form.append("details",JSON.stringify(d));form.append("file",pendingFile.blob,pendingFile.name);
 const pdf=d.purpose==="Assignment"?pendingPdf:null;if(pdf)form.append("pdf",pdf.blob,pdf.name);
 if(pdf&&pdf.blob.size+pendingFile.blob.size>MAX_BOTH)return rejectFile("vTooBigBoth",{mb:MAX_BOTH/1024/1024});
 const r=await api("POST","/submissions",form);
 if(r.error==="errSurvey"){S.me.survey={answers:S.me.survey?.answers||{},done:false};S.step="survey";render();window.scrollTo({top:0});return}
 if(r.status===401||r.status===403)return signedOut();
 const here=!!$("#up-submit");
 if(!r.ok){if(!here)return;
  if(/^v(Pdf|NotPdf)/.test(r.error)){pendingPdf=null;showPdf();const m=$("#up-pdf-err");m.className="result err";m.textContent=t(r.error,{f:pdf?.name});m.hidden=false;return}
  if(r.error.startsWith("v"))return rejectFile(r.error,r.data.params);
  const e=$("#up-err");e.textContent=t(r.error==="invalid"?"errSave":r.error);e.hidden=false;return}
 submissions=toSubmissions(r.data.submissions);
 const s=submissions.find(x=>x.sid===r.data.sid);
 S.lastResult={ok:true,turns:r.data.turns,tickets:ticketsFor(s),pdf:earnsPdf(s)};S.lastDetails={draft:{...d},pdf};S.reused=false;S.uploadDraft={};pendingFile=null;pendingPdf=null;
 if(here)render();
}
// Removal and withdrawal on the server. Nothing changes on screen unless the server did it.
async function removeLive(sid,close){
 const r=await api("DELETE","/submissions/"+sid);close();
 if(r.status===401||r.status===403)return signedOut();
 if(!r.ok)return toast(t("errServer"));
 submissions=toSubmissions(r.data.submissions);S.lastResult=null;render();toast(t("deleted"));
}
async function withdrawLive(close){
 const r=await api("DELETE","/me");close();
 if(r.status===401||r.status===403)return signedOut();
 if(!r.ok)return toast(t("errServer"));
 S=fresh();submissions=[];pendingFile=null;pendingPdf=null;render();toast(t("withdrawn"));window.scrollTo({top:0});
}
function bindHome(){
 if($("#up-submit"))bindUploadForm();
 else{const again=reuse=>{const d=reuse?S.lastDetails:null;S.uploadDraft=d?{...d.draft}:{};pendingPdf=d?d.pdf:null;pendingFile=null;S.reused=!!d;S.lastResult=null;render();window.scrollTo({top:0})};
  $("#up-again").onclick=()=>again(true);$("#up-new").onclick=()=>again(false)}
 const md=$("#wd-modal");let back=null;
 const closeMd=()=>{md.hidden=true;if(back)back.focus()};
 const openMd=(btn,q,body,yes,act)=>{back=btn;$("#wd-q").textContent=q;$("#wd-body").textContent=body;$("#wd-yes").textContent=yes;$("#wd-yes").onclick=act;md.hidden=false;$("#wd-cancel").focus()};
 $("#wd-cancel").onclick=closeMd;
 md.onclick=e=>{if(e.target===md)closeMd()};
 md.onkeydown=e=>{if(e.key==="Escape")closeMd()};
 document.querySelectorAll("[data-rm]").forEach(b=>b.onclick=()=>openMd(b,t("rmQ"),t("rmQBody"),t("rmYes"),()=>{if(LIVE)return removeLive(b.dataset.rm,closeMd);submissions=submissions.filter(s=>s.sid!==b.dataset.rm);S.lastResult=null;toast(t("deleted"));render()}));
 $("#me-withdraw").onclick=e=>openMd(e.currentTarget,t("wdQ"),t("wdQBody"),t("wdYes"),()=>{if(LIVE)return withdrawLive(closeMd);S.me.withdrawn=true;submissions=submissions.filter(s=>s.pid!==S.me.pid);submissions.forEach(s=>{if(s.partnerEmails)s.partnerEmails=s.partnerEmails.filter(e=>e!==S.me.email.toLowerCase())});S=fresh();toast(t("withdrawn"));render();window.scrollTo({top:0})});
}
