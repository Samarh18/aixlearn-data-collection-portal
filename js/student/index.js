// Student side: picks the view for S.step.

// The first-time progress bar: what is done, where the student is, and what is left before uploading.
// The first steps are done once; uploading can be repeated, so it sits in its own group.
function stepsBar(current){
 const once=[["signed","stepSigned"],["register","stepRegister"],["consent","stepConsent"],...(surveyAsked().length?[["survey","stepSurvey"]]:[])];
 const all=[...once,["upload","stepUpload"]];
 const at=all.findIndex(x=>x[0]===current);
 const item=(x,i)=>`<li class="${i<at?"done":i===at?"on":""}"${i===at?' aria-current="step"':""}><span class="sl">${t(x[1])}</span></li>`;
 const arrow='<li class="arr" aria-hidden="true">\u2192</li>';
 return `<div class="steps-wrap" role="group" aria-label="${esc(t("stepsLabel"))}">
  <div class="grp"><small class="grp-note">${t("stepOnce")}</small><ol class="steps">${once.map((x,i)=>item(x,i)).join(arrow)}</ol></div>
  <span class="arr arr-top" aria-hidden="true">\u2192</span>
  <div class="grp"><small class="grp-note">${t("stepRepeat")}</small><ol class="steps">${item(all[all.length-1],all.length-1)}</ol></div>
 </div>`;
}
function renderStudent(){
 // Everyone completes the questionnaire before uploading.
 if(S.me&&S.step==="home"&&!surveyDoneFor(S.me.survey?.answers||{}))S.step="survey";
 if(S.step==="landing")return landingView();
 if(S.step==="signin")return signinView();
 if(S.step==="consent"&&!S.draft)S.step="register"; // the profile comes before consent
 if(S.step==="consent")return consentView();
 if(S.step==="register"||S.step==="profile")return registerView();
 if(S.step==="survey")return surveyView();
 return homeView();
}
function bindStudent(){
 bindCopy();bindSelects();bindScales();markRequired();
 if(S.step==="landing")bindLanding();
 else if(S.step==="signin")bindSignin();
 else if(S.step==="consent")bindConsent();
 else if(S.step==="register"||S.step==="profile")bindRegister();
 else if(S.step==="survey")bindSurvey();
 else if(S.step==="home")bindHome();
}
