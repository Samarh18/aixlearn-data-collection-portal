// Student sign-in: email + 6-digit code.

function signinView(){
 return `<div class="narrow">
 <div class="panel stack">
  <h2>${t("signinTitle")}</h2>
  <p class="muted">${t("signinIntro")}</p>
  <label class="f"><span class="lt">${t("emailLabel")}${STAR}</span><span class="ctl"><input type="email" id="si-email" dir="ltr" value="${esc(S.email)}" placeholder="name@campus.technion.ac.il" autocomplete="email" ${S.codeSent?"readonly":""}></span><span class="hint">${t("emailHint")}</span></label>
  ${S.codeSent?`<p>${esc(t("codeSentTo",{e:"⁨"+S.email+"⁩"}))}</p>
  ${LIVE?`<p class="muted" style="font-size:13px">${t("codeSlow")}</p>`:""}
  ${LIVE?"":`<div class="note">${esc(t("protoCode",{c:DEMO_CODE}))}</div>`}
  <label class="f"><span class="lt">${t("codeLabel")}${STAR}</span><input type="text" id="si-code" dir="ltr" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="••••••"></label>
  <div class="row"><button class="btn" id="si-verify">${t("verify")}</button><button class="linkbtn" id="si-resend">${t("resend")}</button><button class="linkbtn" id="si-back">${t("diffEmail")}</button></div>`
  :`<div class="row"><button class="btn" id="si-send">${t("sendCode")}</button></div>`}
  <div id="si-err" class="result err" role="alert" hidden></div>
  ${LIVE?"":`<div class="proto"><span class="lbl">${t("demoHint")}</span><div class="btns"><button class="btn ghost small" id="si-demo">${t("demoReturning")}</button><button class="btn ghost small" id="si-new">${t("demoNew")}</button></div></div>`}
  ${contactHtml()}
 </div>
 </div>`;
}
function bindSignin(){
 // Every failed try visibly reacts: the message is replaced and shakes, and so does the button.
 const err=m=>{const e=$("#si-err");e.hidden=true;e.textContent=m;e.hidden=false;
  [e,$("#si-send")||$("#si-verify")].forEach(x=>{if(!x)return;x.classList.remove("shake");void x.offsetWidth;x.classList.add("shake")})};
 if(!LIVE){$("#si-demo").onclick=()=>{S.me=participants[0];S.step="home";render()};
  $("#si-new").onclick=()=>{S.email="new.student@campus.technion.ac.il";S.step="register";render()}}
 if(!S.codeSent){const send=$("#si-send");send.onclick=()=>{const v=$("#si-email").value;if(!isTechnion(v))return err(t("errEmail"));S.email=v.trim().toLowerCase();
  const next=()=>{S.codeSent=true;render()};
  if(!LIVE){requestCode(S.email);return next()}
  if(!canSend(S.email))return next();
  busy(send,async()=>{const out=await sendCodeLive(S.email,"student",lang);if(out==="sent"||out==="held")next();else err(t(out))})}}
 else{$("#si-back").onclick=()=>{S.codeSent=false;render()};
  const countdown=()=>{const b=$("#si-resend");if(b)codeCountdown(b,S.email,t("resend"),s=>t("resendIn",{s}),t("codeLimit"))};
  $("#si-resend").onclick=async()=>{
   if(!LIVE){if(requestCode(S.email))toast(t("newCode"))}
   else if(canSend(S.email)){const out=await sendCodeLive(S.email,"student",lang);if(out==="sent")toast(t("newCode"));else if(out!=="held")err(t(out))}
   countdown()};
  countdown();
  const verify=$("#si-verify");verify.onclick=()=>{const code=$("#si-code").value.trim();
   if(LIVE)return busy(verify,async()=>{const r=await api("POST","/auth/verify",{email:S.email,role:"student",code});if(!r.ok)return err(t(r.error));noteUsed(S.email);S.codeSent=false;if(!await enterStudent())err(t("errServer"))});
   if(code!==DEMO_CODE)return err(t("errCode"));
   noteUsed(S.email);const ex=participants.find(p=>p.email===S.email&&!p.withdrawn);if(ex){S.me=ex;S.step="home"}else S.step="register";render()}}
}
