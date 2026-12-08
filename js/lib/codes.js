// Sign-in code limits, matching the server: one a minute, 5 an hour for each address.

const CODE_GAP=60,CODE_LIMIT=5;
const codeLog={};
const recentCodes=e=>codeLog[e]=(codeLog[e]||[]).filter(at=>Date.now()-at<3600e3);
const codeWait=e=>{const l=recentCodes(e);return l.length?Math.max(0,Math.ceil(CODE_GAP-(Date.now()-l[l.length-1])/1000)):0};
const codeLimited=e=>recentCodes(e).length>=CODE_LIMIT;
// Records a new code if one may be sent now.
const requestCode=e=>{if(codeWait(e)||codeLimited(e))return false;recentCodes(e).push(Date.now());return true};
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
