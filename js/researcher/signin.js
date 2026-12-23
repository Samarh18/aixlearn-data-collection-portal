// Researcher sign-in (English only).

function rSigninView(){
 return `<div class="panel stack" style="max-width:520px">
  <h2>Researcher sign-in</h2>
  <p class="muted">The dashboard is for approved research staff only. We'll email a 6-digit code to your approved address.</p>
  <label class="f">Staff email<input type="email" id="ra-email" dir="ltr" value="${esc(R.email)}" placeholder="name@technion.ac.il" autocomplete="email" ${R.codeSent?"readonly":""}></label>
  ${R.codeSent?`<p>${LIVE?"If this address has access, we sent":"We sent"} a code to ${esc(R.email)}. It expires in 10 minutes.</p>
  ${LIVE?`<p class="muted" style="font-size:13px">The email can take a minute or two. If it doesn't arrive, check your spam folder.</p>`:""}
  <label class="f">6-digit code<input type="text" id="ra-code" dir="ltr" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="••••••"></label>
  <div class="row"><button class="btn" id="ra-verify">Sign in</button><button class="linkbtn" id="ra-resend">Send a new code</button><button class="linkbtn" id="ra-back">Use a different email</button></div>`
  :`<div class="row"><button class="btn" id="ra-send">Send code</button></div>`}
  <div id="ra-err" class="result err" hidden></div>
  ${LIVE?"":`<div class="proto"><span class="lbl">For testing the prototype only</span><p style="font-size:13px">Only ${ADMINS.join(", ")} has access for now. The code is ${DEMO_CODE}.</p></div>`}
  <p style="font-size:13px"><button class="linkbtn" id="ra-student">Back to student sign-in</button></p>
 </div>`;
}
function bindRSignin(){
 const err=m=>{const e=$("#ra-err");e.hidden=true;e.textContent=m;e.hidden=false;
  [e,$("#ra-send")||$("#ra-verify")].forEach(x=>{if(!x)return;x.classList.remove("shake");void x.offsetWidth;x.classList.add("shake")})};
 $("#ra-student").onclick=()=>{if(RESEARCH_PATH)location.assign("/");else setView("student")};
 const TEXT={errNotOpen:"The portal isn't open yet.",errServer:"We couldn't reach the server. Check your connection and try again.",errSend:"We couldn't send the email. Try again in a few minutes.",errBusy:"Too many requests from this network. Try again later.",errEmail:"Enter a valid email address.",errCode:"That code is incorrect or expired. Check the latest email and try again."};
 if(!R.codeSent){const send=$("#ra-send");send.onclick=()=>{const v=$("#ra-email").value.trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))return err(TEXT.errEmail);
  const next=()=>{R.email=v;R.codeSent=true;render()};
  if(!LIVE){if(!ADMINS.includes(v))return err("This address doesn't have researcher access. Ask the study lead to add it.");requestCode(v);return next()}
  if(!canSend(v))return next();
  busy(send,async()=>{const out=await sendCodeLive(v,"researcher","en");if(out==="sent"||out==="held")next();else err(TEXT[out]||TEXT.errServer)})}}
 else{$("#ra-back").onclick=()=>{R.codeSent=false;render()};
  const countdown=()=>{const b=$("#ra-resend");if(b)codeCountdown(b,R.email,"Send a new code",s=>"You can send a new code in "+s,"You've reached the limit of 5 codes. Try again in an hour.")};
  $("#ra-resend").onclick=async()=>{
   if(!LIVE){if(requestCode(R.email))toast("We sent a new code.")}
   else if(canSend(R.email)){const out=await sendCodeLive(R.email,"researcher","en");if(out==="sent")toast("We sent a new code.");else if(out!=="held")err(TEXT[out]||TEXT.errServer)}
   countdown()};
  countdown();
  const verify=$("#ra-verify");verify.onclick=()=>{const code=$("#ra-code").value.trim();
   const enter=()=>{noteUsed(R.email);R.in=true;if(LIVE){S=fresh();submissions=[];participants.length=0}render();if(LIVE)loadResearch()};
   if(LIVE)return busy(verify,async()=>{const r=await api("POST","/auth/verify",{email:R.email,role:"researcher",code});if(!r.ok)return err(TEXT[r.error]||TEXT.errServer);enter()});
   if(code!==DEMO_CODE)return err(TEXT.errCode);enter()}}
}
