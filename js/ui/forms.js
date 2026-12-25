// Select and field helpers: "Other" text box, custom questions, option lists.

const OTHER="Other";
// Red * on every required field; the page footer explains it.
const STAR='<span class="star" data-tipk="tipReq" aria-hidden="true">*</span>';
// A small ticket icon for anything that earns a ticket; tapping or hovering it says so.
const ticketMark=()=>`<span class="tki" data-tipk="tipTicket" role="img" aria-label="${esc(t("tipTicket"))}">${TICKET_ICON}</span>`;
// The key under every student page: what the red star and the ticket icon mean.
const legendHtml=()=>`${STAR}${esc(t("legReq"))}<span class="lgsep"></span>${ticketMark()}${esc(t("legTicket"))}`;
const markRequired=()=>document.querySelectorAll("#app .star").forEach(s=>s.closest("label,.partners,.filesec")?.querySelectorAll("input:not(.other-input),select,.dd-btn").forEach(el=>{if(!el.closest(".proto,.howto"))el.setAttribute("aria-required","true")}));
const selO=(id,qid,sel,oth)=>`<select id="${id}" data-other="${id}-other">${optsQ(qid,sel)}</select><input type="text" id="${id}-other" class="other-input" dir="auto" maxlength="40" placeholder="${esc(t("pleaseSpecifyOpt"))}" value="${esc(oth||"")}" ${sel===OTHER?"":"hidden"}>`;
const otherVal=id=>$("#"+id).value===OTHER?$("#"+id+"-other").value.trim():"";
function syncSelects(){document.querySelectorAll("#app select").forEach(s=>{syncDropdown(s);if(s.dataset.other){const o=document.getElementById(s.dataset.other);if(o)o.hidden=s.value!==OTHER}})}
function bindSelects(){document.querySelectorAll("#app select").forEach(enhanceSelect);syncSelects();document.querySelectorAll("#app select").forEach(s=>s.addEventListener("change",()=>{syncSelects();if(s.dataset.other&&s.value===OTHER)document.getElementById(s.dataset.other).focus()}))}
const optsQ=(qid,sel)=>`<option value="">${esc(t("choose"))}</option>`+qById(qid).opts.map(o=>`<option value="${esc(o.v)}" ${sel===o.v?"selected":""}>${esc(o[lang]||o.en||o.he)}</option>`).join("");
// Questions whose answers are the numbers 1 to N (a scale) are shown as a row of dots to tap or drag across.
const isScale=x=>x.type==="choice"&&x.opts.length>=3&&x.opts.length<=7&&x.opts.every(o=>/^\d+$/.test(o.v));
const optLabel=o=>o[lang]||o.en||o.he;
function scaleField(x,v){
 const id="cq-"+x.id,n=x.opts.length,sel=x.opts.findIndex(o=>o.v===v);
 return `<div class="scalef"><span class="lt" id="${id}-l">${esc(x.text[lang]||x.text.en)}${x.required?STAR:` <span class="muted">${t("opt")}</span>`}</span>
  <div class="scale" id="${id}" role="radiogroup" aria-labelledby="${id}-l" ${x.required?'aria-required="true"':""} data-n="${n}">
   <div class="strack"><div class="sfill"></div></div>
   <div class="stops">${x.opts.map((o,j)=>`<label class="stop"><input type="radio" id="${id}-${j}" name="${id}" value="${esc(o.v)}" data-pick="${esc(optLabel(o))}" ${j===sel?"checked":""} aria-label="${esc(optLabel(o))}"><span class="dot">${j+1}</span></label>`).join("")}</div>
   <div class="ends"><span>${esc(optLabel(x.opts[0]))}</span><span>${esc(optLabel(x.opts[n-1]))}</span></div>
   <div class="spick" aria-live="polite" data-hint="${esc(t("scaleHint"))}"></div></div></div>`;
}
// Fills the track up to the chosen dot and shows the chosen wording. Dragging across the dots changes the answer.
function syncScales(){document.querySelectorAll("#app .scale").forEach(sc=>{
 const radios=[...sc.querySelectorAll("input")],i=radios.findIndex(r=>r.checked),pick=sc.querySelector(".spick");
 sc.style.setProperty("--p",i<0?"0%":`${i/(radios.length-1)*100}%`);sc.classList.toggle("answered",i>=0);
 pick.textContent=i<0?pick.dataset.hint:radios[i].dataset.pick})}
function bindScales(){document.querySelectorAll("#app .scale").forEach(sc=>{
 sc.addEventListener("change",()=>{sc.classList.remove("invalid");syncScales()});
 const at=e=>{const el=document.elementFromPoint(e.clientX,e.clientY)?.closest(".stop");const r=el&&sc.contains(el)&&el.querySelector("input");if(r&&!r.checked){r.checked=true;r.dispatchEvent(new Event("change",{bubbles:true}))}};
 sc.addEventListener("pointerdown",()=>{sc.dataset.drag="1"});
 sc.addEventListener("pointermove",e=>{if(sc.dataset.drag)at(e)});
 ["pointerup","pointerleave","pointercancel"].forEach(ev=>sc.addEventListener(ev,()=>delete sc.dataset.drag))});syncScales()}
const customQs=sc=>questions.filter(x=>!x.core&&!x.retired&&x.scope===sc);
const customFields=(sc,ans={})=>customQs(sc).map(x=>{if(isScale(x))return scaleField(x,ans[x.id]??"");const id="cq-"+x.id,v=ans[x.id]??"",oth=x.type==="choice"&&x.opts.some(o=>o.v===OTHER);
 const ctl=x.type==="choice"?`<select id="${id}" ${oth?`data-other="${id}-other"`:""}>${optsQ(x.id,v)}</select>${oth?`<input type="text" id="${id}-other" class="other-input" dir="auto" maxlength="40" placeholder="${esc(t("pleaseSpecifyOpt"))}" value="${esc(ans[x.id+"_other"]||"")}" ${v===OTHER?"":"hidden"}>`:""}`
  :x.type==="number"?`<input type="number" id="${id}" value="${esc(v)}">`:`<input type="text" id="${id}" dir="auto" maxlength="100" value="${esc(v)}">`;
 return `<label class="f"><span class="lt">${esc(x.text[lang]||x.text.en)}${x.required?STAR:` <span class="muted">${t("opt")}</span>`}</span><span class="ctl">${ctl}</span><span class="hint"></span></label>`}).join("");
const readCustom=(sc,need)=>{const o={};customQs(sc).forEach(x=>{const id="cq-"+x.id,el=$("#"+id);if(!el)return;
 if(isScale(x)){const c=el.querySelector("input:checked");o[x.id]=c?c.value:"";if(need&&x.required)need(c,el,x.text[lang]||x.text.en);return}o[x.id]=el.value.trim();if(el.value===OTHER)o[x.id+"_other"]=otherVal(id);
 if(need&&x.required){need(el.value.trim(),el,x.text[lang]||x.text.en)}});return o};
const opts=(list,sel)=>`<option value="">${esc(t("choose"))}</option>`+list.map(v=>`<option value="${esc(v)}" ${sel===v?"selected":""}>${esc(lbl(v))}</option>`).join("");
