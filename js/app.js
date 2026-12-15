// Entry point: render() and language switching. Loaded last.

function setView(v){view=v;render();window.scrollTo({top:0})}
function snapshotForm(){const m={};document.querySelectorAll("#app input[id],#app select[id]").forEach(el=>{if(el.type==="file"||el.id.startsWith("up-"))return;m[el.id]=el.type==="checkbox"||el.type==="radio"?el.checked:el.value});return m}
function restoreForm(m){for(const[id,v] of Object.entries(m)){const el=document.getElementById(id);if(!el)continue;if(el.type==="checkbox"||el.type==="radio")el.checked=v;else el.value=v}
 syncCond();syncSelects();syncScales();syncSurvey()}
// Upload answers are read raw (hidden ones too) so render() can rebuild them in the new language.
function readUploadDraft(){const val=id=>$("#"+id).value;
 return{course:$("#up-course").dataset.value,courseOther:val("up-course-other"),tool:val("up-tool"),toolOther:val("up-tool-other"),purpose:val("up-purpose"),purposeOther:val("up-purpose-other"),moed:val("up-moed"),reason:val("up-reason"),reasonOther:val("up-reason-other"),partner:val("up-partner"),partnerEmails:partnerValues()}}
function setLang(l){
 const m=snapshotForm(),up=view==="student"&&!!$("#up-course");
 const typed=up&&!$("#up-course").dataset.value?$("#up-course").value:"",howto=!!$(".howto")?.open;
 if(up)S.uploadDraft=readUploadDraft();
 lang=l;render();restoreForm(m);
 if(typed)$("#up-course").value=typed;
 if(howto)$(".howto").open=true;
}
function render(){
 const shell=$("#shell");
 document.documentElement.lang=view==="student"?lang:"en";
 if(view==="student"){shell.lang=lang;shell.dir=LANGS[lang].dir}else{shell.lang="en";shell.dir="ltr"}
 $("#skip").textContent=view==="student"?t("skipLink"):T.en.skipLink;$("#brand-sub").textContent=view==="student"?t("brandSub"):T.en.brandSub;
 $("#brand-sub").dir=view==="student"?LANGS[lang].dir:"ltr";$("#whoami").dir=view==="student"?LANGS[lang].dir:"ltr";
 const seg=$("#langseg");seg.hidden=view!=="student";
 seg.innerHTML=Object.entries(LANGS).map(([k,v])=>`<button lang="${k}" data-lang="${k}" aria-pressed="${k===lang}">${v.label}</button>`).join("");
 seg.querySelectorAll("[data-lang]").forEach(b=>b.onclick=()=>setLang(b.dataset.lang));
 $("#whoami").innerHTML=view!=="student"&&R.in?`${esc(R.email)}<button class="btn small hdr-btn" id="ra-out">Sign out</button>`:"";
 $("#subnav").hidden=true; // the old top bar; the student's navigation is now a side panel
 const side=view!=="student"||S.step==="signin"||S.step==="landing"?"":`<aside class="stside">${S.me?`<p class="signed">${esc(t("signedInAs",{e:"\u2068"+S.me.email+"\u2069"}))}</p>`:""}
   <nav class="stnav">${S.me?`<button data-nav="home" class="primary" ${S.step==="home"?'aria-current="page"':""}>${UP_ICON}<span>${esc(t("uploadTitle"))}</span></button>
    <button data-nav="profile" ${S.step==="profile"?'aria-current="page"':""}>${USER_ICON}<span>${esc(t("editProfile"))}</span></button>
    ${surveyQs().length?`<button data-nav="survey" ${S.step==="survey"?'aria-current="page"':""}>${LIST_ICON}<span>${esc(t("navSurvey"))}</span></button>`:""}`:""}
    <button id="st-out" class="out">${OUT_ICON}<span>${esc(t("backToSignin"))}</span></button></nav></aside>`;
 const note=$("#reqnote");note.hidden=view!=="student"||S.step==="landing";
 note.firstElementChild.innerHTML=note.hidden?"":esc(t("reqNote")).replace("*",STAR);
 document.body.classList.toggle("rwide",view!=="student"&&R.in);
 if(view==="student"){const body=renderStudent();$("#app").innerHTML=side?`<div class="stdash">${side}<div class="stmain">${body}</div></div>`:body;bindStudent()}
 else if(R.in){$("#app").innerHTML=renderResearch();bindResearch();$("#ra-out").onclick=()=>{if(LIVE){api("POST","/auth/signout",{});submissions=[];participants.length=0}R={email:"",codeSent:false,in:false};setView(RESEARCH_PATH?"research":"student")}}
 else{$("#app").innerHTML=rSigninView();bindRSignin()}
 if($("#st-out"))$("#st-out").onclick=()=>{if(LIVE){api("POST","/auth/signout",{});submissions=[]}S=fresh();S.step="signin";pendingFile=null;pendingPdf=null;render();window.scrollTo({top:0})};
 document.querySelectorAll("[data-nav]").forEach(b=>b.onclick=()=>{S.uploadDraft={};pendingFile=null;pendingPdf=null;S.lastResult=null;S.lastDetails=null;S.reused=false;S.step=b.dataset.nav;render();window.scrollTo({top:0})});
}
if(LIVE)startLive();else render();
