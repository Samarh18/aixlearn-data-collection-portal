// Sign-in code limits, matching the server: one a minute, 5 an hour for each address.

const CODE_GAP=60,CODE_LIMIT=5;
const codeLog={};
const recentCodes=e=>codeLog[e]=(codeLog[e]||[]).filter(at=>Date.now()-at<3600e3);
// What the server said, which also covers codes requested before a reload.
const codeHeld={},codeFull={},codeUsed={};
// A used code lifts the one-a-minute wait (not the hourly limit).
const noteUsed=e=>{codeUsed[e]=Date.now();delete codeHeld[e]};
const codeWait=e=>{const l=recentCodes(e),own=l.length&&l[l.length-1]>=(codeUsed[e]||0)?l[l.length-1]+CODE_GAP*1000:0;
 return Math.max(0,Math.ceil((Math.max(own,codeHeld[e]||0)-Date.now())/1000))};
const codeLimited=e=>recentCodes(e).length>=CODE_LIMIT||(codeFull[e]||0)>Date.now();
const canSend=e=>!codeWait(e)&&!codeLimited(e);
const noteCode=e=>recentCodes(e).push(Date.now());
// Prototype: records a new code if one may be sent now.
const requestCode=e=>{if(!canSend(e))return false;noteCode(e);return true};
// Live: asks the server. Resolves to "sent", "held" (a code was sent earlier) or an error key.
async function sendCodeLive(email,role,language){
 const r=await api("POST","/auth/code",{email,role,language});
 if(r.ok){noteCode(email);return"sent"}
 if(r.error==="errWait"){codeHeld[email]=Date.now()+r.data.retryAfter*1000;return"held"}
 if(r.error==="errTooMany"){codeFull[email]=Date.now()+r.data.retryAfter*1000;return"held"}
 return r.error;
}
// The "new code" link: greyed out with a countdown, or replaced by the limit message.
let codeTimer;
function codeCountdown(btn,email,idle,waiting,limit){
 clearInterval(codeTimer);
 const tick=()=>{if(!btn.isConnected)return clearInterval(codeTimer);
  if(codeLimited(email)){clearInterval(codeTimer);const m=document.createElement("span");m.className="muted";m.setAttribute("role","status");m.textContent=limit;btn.replaceWith(m);return}
  const s=codeWait(email);btn.disabled=s>0;
  btn.textContent=s?waiting("\u2066"+Math.floor(s/60)+":"+String(s%60).padStart(2,"0")+"\u2069"):idle;
  if(!s)clearInterval(codeTimer)};
 codeTimer=setInterval(tick,1000);tick();
}
