// DOM helpers: query, escape, toast, and flag() for invalid fields.

const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let toastT;function toast(m){const el=$("#toast");el.textContent=m;el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>el.hidden=true,2600)}
function flag(els){els.forEach(el=>{el.classList.add("invalid");el.classList.remove("shake");void el.offsetWidth;el.classList.add("shake")});const f=els[0];f.scrollIntoView({block:"center",behavior:"smooth"});const c=f.matches("input,select")?f:f.querySelector("input");if(c)setTimeout(()=>c.focus({preventScroll:true}),350)}
["input","change"].forEach(ev=>document.addEventListener(ev,e=>{const el=e.target;if(!el.classList)return;el.classList.remove("invalid");const w=el.closest(".check,.filepick");if(w)w.classList.remove("invalid")}));

// Every error box reacts each time it is filled: even the same message shakes again, as does the button
// beside it, and a box scrolled out of view is brought back. Works for all forms without per-form code.
(()=>{
 const react=e=>{
  if(e.hidden||!e.textContent.trim())return;
  const btn=e.parentElement&&e.parentElement.querySelector("button.btn:not(.ghost):not(.small)");
  [e,btn].forEach(x=>{if(!x)return;x.classList.remove("shake");void x.offsetWidth;x.classList.add("shake")});
  const r=e.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight)e.scrollIntoView({block:"center",behavior:"smooth"})};
 new MutationObserver(ms=>{const seen=new Set();
  ms.forEach(m=>{const n=m.target.nodeType===1?m.target:m.target.parentElement,e=n&&n.closest&&n.closest(".result.err");if(e&&!seen.has(e)){seen.add(e);react(e)}})
 }).observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["hidden"]});
})();
