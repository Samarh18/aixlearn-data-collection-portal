// General questionnaire: asked once after registering, and editable later from the student's page.
// The questions come from the server (scope "Survey"), so researchers can change them in the Questions tab.

const surveyQs=()=>questions.filter(x=>x.scope==="Survey"&&!x.retired);
const surveyAsked=()=>surveyQs().filter(x=>x.type!=="note");
const surveyDoneFor=a=>surveyAsked().every(x=>!x.required||(a[x.id]!==undefined&&a[x.id].length>0));
const svLabel=o=>o[lang]||o.en||o.he;

function svField(x,a){
 const id="sv-"+x.id,v=a[x.id],text=esc(x.text[lang]||x.text.en);
 if(x.type==="note")return `<p class="svnote">${text}</p>`;
 const label=`<span class="lt" id="${id}-l">${text}${x.required?STAR:` <span class="muted">${t("opt")}</span>`}</span>`;
 let body;
 if(x.type==="choice"||x.type==="multi"){
  const multi=x.type==="multi",chosen=multi?(v||[]):[v],short=x.opts.every(o=>svLabel(o).length<=18);
  body=`<div class="svopts ${short?"short":""}" id="${id}" role="${multi?"group":"radiogroup"}" aria-labelledby="${id}-l" ${x.required?'aria-required="true"':""}>
   ${x.opts.map((o,j)=>`<label class="check"><input type="${multi?"checkbox":"radio"}" id="${id}-${j}" name="${id}" value="${esc(o.v)}" ${chosen.includes(o.v)?"checked":""}><span>${esc(svLabel(o))}</span></label>`).join("")}
   ${x.opts.some(o=>o.v===OTHER)?`<input type="text" id="${id}-other" class="other-input" dir="auto" maxlength="40" placeholder="${esc(t("pleaseSpecify"))}" value="${esc(a[x.id+"_other"]||"")}" ${chosen.includes(OTHER)?"":"hidden"}>`:""}</div>`;
 }else body=`<input type="${x.type==="number"?"number":"text"}" id="${id}" dir="auto" maxlength="100" value="${esc(v??"")}">`;
 return `<div class="svq">${label}${body}</div>`;
}
function surveyView(){
 const a=S.me.survey?.answers||{},first=!S.me.survey?.done;
 return `<div class="stack reg">
  ${first?`<div class="steps"><span class="done">${t("stepSigned")}</span><span class="done">${t("stepRegister")}</span><span class="on" aria-current="step">${t("stepSurvey")}</span><span>${t("stepUpload")}</span></div>`
   :`<div class="sectionhead"><h2>${t("surveyTitle")}</h2><button class="btn ghost small" id="sv-cancel">${t("cancel")}</button></div>`}
  <div class="panel stack">
   ${first?`<h2>${t("surveyTitle")}</h2>`:""}
   <p class="muted">${t("surveyIntro")}</p>
   ${surveyQs().map(x=>svField(x,a)).join("")}
   <div id="sv-err" class="result err" role="alert" hidden></div>
   <div class="row"><button class="btn" id="sv-save">${t(first?"saveContinue":"saveChanges")}</button></div>
  </div></div>`;
}
// Shows the typed text only while "Other" is ticked; "I don't use AI" excludes the other answers.
function syncSurvey(){document.querySelectorAll("#app .svopts").forEach(g=>{
 const other=g.querySelector(".other-input");if(other)other.hidden=![...g.querySelectorAll("input:checked")].some(i=>i.value===OTHER)});}
function readSurveyForm(need){
 const out={};
 surveyAsked().forEach(x=>{const g=$("#sv-"+x.id);if(!g)return;
  if(x.type==="choice"||x.type==="multi"){
   const c=[...g.querySelectorAll("input:checked")].map(i=>i.value);
   if(c.length)out[x.id]=x.type==="multi"?c:c[0];
   if(need&&x.required)need(c.length,g);
   if(c.includes(OTHER)){const o=$("#sv-"+x.id+"-other");out[x.id+"_other"]=o.value.trim();if(need)need(o.value.trim(),o)}
  }else{const val=g.value.trim();if(val!=="")out[x.id]=val;if(need&&x.required)need(val!=="",g)}});
 return out;
}
function bindSurvey(){
 if($("#sv-cancel"))$("#sv-cancel").onclick=()=>{S.step="home";render();window.scrollTo({top:0})};
 document.querySelectorAll("#app .svopts").forEach(g=>g.addEventListener("change",e=>{
  g.classList.remove("invalid");
  if(e.target.type==="checkbox"&&e.target.checked){ // "I don't use AI" can't go with a tool, and the reverse
   const none=g.querySelector('input[value="None"]');
   if(none)(e.target===none?[...g.querySelectorAll("input[type=checkbox]")].filter(i=>i!==none):[none]).forEach(i=>i.checked=false)}
  syncSurvey();if(e.target.value===OTHER&&e.target.checked)g.querySelector(".other-input").focus()}));
 syncSurvey();
 $("#sv-save").onclick=()=>{const e=$("#sv-err"),bad=[];
  const answers=readSurveyForm((ok,el)=>{if(!ok)bad.push(el)});
  if(bad.length){flag(bad);e.textContent=t("stillNeeded",{x:t("mSurvey")});e.hidden=false;return}
  e.hidden=true;
  const done=r=>{S.me.survey={answers:r,done:true};S.step="home";toast(t("surveySaved"));render();window.scrollTo({top:0})};
  if(!LIVE)return done(answers);
  busy($("#sv-save"),async()=>{
   const r=await api("PUT","/me/survey",{answers});
   if(r.status===401)return signedOut();
   if(!r.ok){e.textContent=t(r.error==="invalid"?"errSave":"errServer");e.hidden=false;
    const fields=(r.data?.fields||[]).map(f=>$("#sv-"+f.replace(/_other$/,"-other"))).filter(Boolean);if(fields.length)flag(fields);return}
   done(r.data.answers)})};
}
