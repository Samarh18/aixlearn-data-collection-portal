// Consent page: the approved text (Hebrew only), the separate grades box, and the drawn signature.
// Nothing is saved until registration is submitted, together with the profile.

// Bold the opening words of the paragraphs that start with a heading-like phrase (formatting only: the text is the approved text).
const CONSENT_LEADS=["חשוב להדגיש","הסיכונים והתועלות שבמחקר זה הן:","השתתפותך במחקר זה תזכה אותך בתמורה סמלית:","תשובותיך הינן חסויות:","ההשתתפות במחקר הינה בהתנדבות:","אם יש לך שאלות:"];
function lead(p){const l=CONSENT_LEADS.find(x=>p.startsWith(x));return l?`<b>${l}</b>${p.slice(l.length)}`:p}
function consentView(){
 const C=CONSENT_HE,c=S.consent;
 const contact=`<bdi dir="ltr">${esc(CONTACT)}</bdi>`;
 return `<div class="stack reg">
  ${stepsBar("consent")}
  <div class="panel stack consent-panel">
   <header class="consent-head" dir="rtl" lang="he">
    <h2>${esc(C.title)}</h2>
    <p class="consent-sub">${esc(C.meta[0][1])}</p>
    <p class="consent-by"><b>${esc(C.meta[1][0])}</b> ${esc(C.meta[1][1])}</p>
   </header>
   <article class="consent-doc" dir="rtl" lang="he" tabindex="0" aria-label="${esc(C.title)}">
    ${C.paras.map(p=>`<p>${lead(esc(p))}</p>`).join("")}
    <p>${lead(esc(C.questions)).replace("{email}",contact)}</p>
   </article>
   <div class="consent-act">
    <label class="check" dir="rtl" lang="he"><input type="checkbox" id="c-grades" ${c.grades?"checked":""}><span>${esc(C.gradesLabel)}</span></label>
    <p class="hint">${t("gradesTicket")}</p>
    <p class="consent-decl" dir="rtl" lang="he"><b>${esc(C.declarationLabel)}</b> ${esc(C.declaration)}</p>
   <div class="sigbox">
    <div class="sig-top"><span class="lt">${t("sigLabel")}${STAR}</span><button class="linkbtn" id="sig-clear" type="button">${t("sigClear")}</button></div>
    <canvas id="sig" role="img" aria-label="${esc(t("sigLabel"))}"></canvas>
    <p class="hint">${t("sigHint")}</p>
    <p class="hint">${t("sigDate")}: <bdi dir="ltr">${new Date().toLocaleDateString("en-GB")}</bdi></p>
   </div>
   </div>
  </div>
  <div id="cs-err" class="result err" role="alert" hidden></div>
  <div class="row"><button class="btn" id="cs-agree">${t("consentContinue")}</button><button class="btn ghost" id="cs-back" type="button">${t("backBtn")}</button></div>
 </div>`;
}
// The signature is saved at a fixed size (not the screen's pixel density), so the file stays small.
function exportSignature(cv,w,h){const o=document.createElement("canvas");o.width=600;o.height=Math.round(600*h/w);const x=o.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,o.width,o.height);x.drawImage(cv,0,0,o.width,o.height);return o.toDataURL("image/png")}
function bindConsent(){
 const c=S.consent,cv=$("#sig"),err=$("#cs-err");
 const ratio=window.devicePixelRatio||1,w=Math.max(cv.clientWidth,280),h=170;
 cv.width=w*ratio;cv.height=h*ratio;
 const x=cv.getContext("2d");x.scale(ratio,ratio);
 const blank=()=>{x.fillStyle="#fff";x.fillRect(0,0,w,h)};
 x.lineWidth=2.4;x.lineCap="round";x.lineJoin="round";x.strokeStyle="#111";
 blank();
 if(c.signature){const img=new Image();img.onload=()=>x.drawImage(img,0,0,w,h);img.src=c.signature} // kept when the language changes
 let last=null;
 const at=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*w/r.width,(e.clientY-r.top)*h/r.height]};
 cv.onpointerdown=e=>{e.preventDefault();cv.setPointerCapture(e.pointerId);last=at(e);x.beginPath();x.moveTo(...last);x.lineTo(last[0]+.1,last[1]);x.stroke()};
 cv.onpointermove=e=>{if(!last)return;const p=at(e);x.beginPath();x.moveTo(...last);x.lineTo(...p);x.stroke();c.len+=Math.hypot(p[0]-last[0],p[1]-last[1]);last=p};
 const end=()=>{if(!last)return;last=null;c.signature=exportSignature(cv,w,h);err.hidden=true;cv.classList.remove("invalid")};
 cv.onpointerup=end;cv.onpointercancel=end;
 $("#sig-clear").onclick=()=>{x.setTransform(ratio,0,0,ratio,0,0);blank();c.signature="";c.len=0};
 $("#c-grades").onchange=e=>{c.grades=e.target.checked};
 $("#cs-agree").onclick=()=>{
  if(!c.signature||c.len<40){err.textContent=t("errSignature");err.hidden=false;flag([cv]);return}
  err.hidden=true;
  if(LIVE)return busy($("#cs-agree"),submitRegistration);
  const p=Object.assign({pid:"P"+(1001+participants.length),email:S.email,consentGrades:c.grades,withdrawn:false,joined:"R1"},S.draft);participants.push(p);S.me=p;S.draft=null;S.step="home";toast(t("registered"));render();window.scrollTo({top:0})};
 $("#cs-back").onclick=()=>{S.step="register";render();window.scrollTo({top:0})};
}
// Profile and consent go to the server together: a student exists only once both are there.
async function submitRegistration(){
 const c=S.consent,r=await api("POST","/me",{...S.draft,consentParticipate:true,consentGrades:c.grades,consentSignature:c.signature,language:lang});
 if(r.status===401)return signedOut();
 if(r.error==="alreadyRegistered"){await enterStudent();return}
 if(!r.ok){
  const fields=(r.data.fields||[]).filter(x=>x!=="consent");
  if(fields.length){ // a profile answer was refused: back to the profile page to fix it
   S.step="register";render();
   const bad=fields.map(x=>$(FIELD_INPUT[x]||"#cq-"+x.replace(/_other$/,"-other"))).filter(Boolean);if(bad.length)flag(bad);
   const e=$("#rg-err");e.textContent=t("errSave");e.hidden=false;return}
  const e=$("#cs-err");e.textContent=t(r.status===0?"errServer":"errSave");e.hidden=false;return}
 S.draft=null;S.consent=fresh().consent;
 showMe(r.data);toast(t("registered"));render();window.scrollTo({top:0});
}
