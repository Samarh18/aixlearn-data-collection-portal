// Student side: picks the view for S.step.

// The first-time progress bar: what is done, where the student is, and what is left before uploading.
function stepsBar(current){
 const all=[["signed","stepSigned"],["register","stepRegister"],["consent","stepConsent"],...(surveyAsked().length?[["survey","stepSurvey"]]:[]),["upload","stepUpload"]];
 const at=all.findIndex(x=>x[0]===current);
 return `<ol class="steps" aria-label="${esc(t("stepsLabel"))}">${all.map((x,i)=>`<li class="${i<at?"done":i===at?"on":""}"${i===at?' aria-current="step"':""}>${t(x[1])}</li>`).join("")}</ol>`;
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
