// Student side: picks the view for S.step.

function renderStudent(){
 // Everyone completes the questionnaire before uploading.
 if(S.me&&S.step==="home"&&!surveyDoneFor(S.me.survey?.answers||{}))S.step="survey";
 if(S.step==="landing")return landingView();
 if(S.step==="signin")return signinView();
 if(S.step==="register"||S.step==="profile")return registerView();
 if(S.step==="survey")return surveyView();
 return homeView();
}
function bindStudent(){
 bindCopy();bindSelects();bindScales();markRequired();
 if(S.step==="landing")bindLanding();
 else if(S.step==="signin")bindSignin();
 else if(S.step==="register"||S.step==="profile")bindRegister();
 else if(S.step==="survey")bindSurvey();
 else if(S.step==="home")bindHome();
}
