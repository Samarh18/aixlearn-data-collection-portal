// First-visit registration and profile edit.

function registerView(){
 const ed=S.step==="profile",P=ed?S.me:(S.draft||{}); // a first-time student coming back from the consent page sees what they typed
 const v=k=>esc(P[k]??"");
 return `<div class="stack reg">
  ${ed?`<div class="sectionhead"><h2>${t("myProfile")}</h2><button class="btn ghost small" id="pf-cancel">${t("cancel")}</button></div>`
  :stepsBar("register")}
  <div class="panel stack">
   <h2>${t("aboutYou")}</h2>
   <p class="muted">${t("aboutIntro")}</p>
   <div class="grid2">
    <label class="f"><span class="lt">${t("first")}${STAR}</span><span class="ctl"><input type="text" id="rg-first" dir="auto" maxlength="60" value="${v("first")}"></span><span class="hint"></span></label>
    <label class="f"><span class="lt">${t("last")}${STAR}</span><span class="ctl"><input type="text" id="rg-last" dir="auto" maxlength="60" value="${v("last")}"></span><span class="hint"></span></label>
    <label class="f"><span class="lt">${t("idnum")}${STAR}</span><span class="ctl"><input type="text" id="rg-id" dir="ltr" inputmode="numeric" maxlength="9" value="${v("idnum")}"></span><span class="hint"></span></label>
    <label class="f"><span class="lt">${t("backup")}</span><span class="ctl"><input type="email" id="rg-backup" dir="ltr" maxlength="100" value="${v("backup")}"></span></label>
   </div>
  </div>
  <div class="panel stack">
   <h2>${t("background")}</h2>
   <div class="grid2">
    <label class="f"><span class="lt">${esc(q("q_year"))}${STAR}</span><span class="ctl">${selO("rg-year","q_year",P.year,P.yearOther)}</span><span class="hint"></span></label>
    <label class="f"><span class="lt">${esc(q("q_faculty"))}${STAR}</span><span class="ctl">${selO("rg-fac","q_faculty",P.faculty,P.facultyOther)}</span><span class="hint">${t("doubleMajor")}</span></label>
    <label class="f"><span class="lt">${esc(q("q_gpa"))}${STAR}</span><span class="ctl"><input type="number" id="rg-gpa" min="0" max="100" value="${v("gpa")}"></span><span class="hint"></span></label>
    <label class="f"><span class="lt">${esc(q("q_prev"))}${STAR}</span><span class="ctl"><select id="rg-prev">${optsQ("q_prev",P.prev)}</select></span><span class="hint"></span></label>
    ${customFields("Profile",P.custom||{})}
   </div>
   <label class="check"><input type="checkbox" id="c-recontact" ${P.recontact?"checked":""}><span>${t("cRecontact")} <span class="muted">${t("opt")}</span></span></label>
   <label class="check" dir="rtl" lang="he"><input type="checkbox" id="c-grades" ${P.consentGrades?"checked":""}><span>${esc(CONSENT_HE.gradesLabel)}</span></label>
   <p class="hint">${t("gradesTicket")}</p>
   <label class="check"><input type="checkbox" id="c-remind" ${P.remind?"checked":""}><span>${t("cRemind")} <span class="muted">${t("opt")}</span></span></label>
  </div>
  <div id="rg-err" class="result err" role="alert" hidden></div>
  <div class="row"><button class="btn" id="rg-save">${t(ed?"saveChanges":"saveContinue")}</button></div>
 </div>`;
}
function bindRegister(){
 const ed=S.step==="profile";
 if(ed)$("#pf-cancel").onclick=()=>{S.step="home";render();window.scrollTo({top:0})};
 $("#rg-save").onclick=()=>{const g=id=>$(id).value.trim();const e=$("#rg-err");
  const miss=[],bad=[];const need=(ok,el,msg)=>{if(!ok){bad.push(el);if(!miss.includes(msg))miss.push(msg)}};
  need(g("#rg-first"),$("#rg-first"),t("first"));need(g("#rg-last"),$("#rg-last"),t("last"));need(/^\d{9}$/.test(g("#rg-id")),$("#rg-id"),t("mId"));
  need(g("#rg-year"),$("#rg-year"),t("mYear"));
  need(g("#rg-fac"),$("#rg-fac"),t("mFaculty"));
  const gp=g("#rg-gpa");need(gp!==""&&+gp>=0&&+gp<=100,$("#rg-gpa"),t("mGpa"));need(g("#rg-prev"),$("#rg-prev"),t("mPrev"));
  const cust=readCustom("Profile",need);
  if(bad.length){flag(bad);e.textContent=t("stillNeeded",{x:listJoin(miss)});e.hidden=false;return}
  e.hidden=true;
  const f={first:g("#rg-first"),last:g("#rg-last"),idnum:g("#rg-id"),backup:g("#rg-backup"),year:g("#rg-year"),yearOther:otherVal("rg-year"),faculty:g("#rg-fac"),facultyOther:otherVal("rg-fac"),gpa:Number(g("#rg-gpa"))||0,prev:g("#rg-prev"),recontact:$("#c-recontact").checked,remind:$("#c-remind").checked,custom:cust};
  f.consentGrades=$("#c-grades").checked;
  if(!ed){S.draft=f;S.step="consent";render();window.scrollTo({top:0});return} // nothing is saved until consent is given
  if(LIVE)return busy($("#rg-save"),()=>saveProfile(f));
  Object.assign(S.me,f);S.step="home";toast(t("profileUpdated"));
  render();window.scrollTo({top:0})};
}
// Server field name -> the input to highlight.
const FIELD_INPUT={first:"#rg-first",last:"#rg-last",idnum:"#rg-id",backup:"#rg-backup",year:"#rg-year",yearOther:"#rg-year-other",faculty:"#rg-fac",facultyOther:"#rg-fac-other",gpa:"#rg-gpa",prev:"#rg-prev"};
async function saveProfile(f){
 const r=await api("PUT","/me",f);
 if(r.status===401)return signedOut();
 if(!r.ok){const e=$("#rg-err");e.textContent=t(r.status===0?"errServer":"errSave");e.hidden=false;
  const bad=(r.data.fields||[]).map(x=>$(FIELD_INPUT[x]||"#cq-"+x.replace(/_other$/,"-other"))).filter(Boolean);if(bad.length)flag(bad);return}
 showMe(r.data);toast(t("profileUpdated"));render();window.scrollTo({top:0});
}
