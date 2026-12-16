// Small chart pieces for the Analysis tab: plain HTML and CSS, no libraries. Every chart has a hover tooltip.
// Text from the data (tool names, speaker labels) always goes through esc().

const vzSum=a=>a.reduce((x,y)=>x+y,0);
const vzAvg=a=>a.length?vzSum(a)/a.length:0;
const vzMed=a=>{if(!a.length)return 0;const b=[...a].sort((x,y)=>x-y),m=b.length>>1;return b.length%2?b[m]:(b[m-1]+b[m])/2};
const vzNum=(n,d=1)=>Number.isInteger(n)?n.toLocaleString("en"):n.toLocaleString("en",{maximumFractionDigits:d});
// 1, 2 or 5 times a power of ten, at least raw.
const vzNice=raw=>{const p=10**Math.floor(Math.log10(Math.max(raw,1e-9)));return[1,2,5,10].map(m=>m*p).find(s=>s>=raw)};

// The tooltip text lives in data-t (what it is) and data-v (the value), .
const vzTip=(t,v)=>`data-t="${esc(t)}" data-v="${esc(v)}" tabindex="0"`;

const vzLegend=items=>`<div class="vlegend">${items.map(([c,l])=>`<span><i style="background:${c}"></i>${esc(l)}</span>`).join("")}</div>`;

// Horizontal bars, one per row: [label, value, share]. The label sits above its bar; on the same line, at the end,
// are the share (when given) and the count in brackets, e.g. "50% (4)".
// With {avg:true,max:5} the rows are averages on a fixed scale: the value is shown as it is, with the note in brackets.
// Every chart drawn is also noted here, so the Analysis and Patterns pages can offer their numbers as a CSV (see anPanel).
const vzLog=[];
function vzBars(rows,{unit="",avg=false,max:fixedMax=0}={}){
 if(!rows.length)return `<p class="muted">Nothing to show.</p>`;
 vzLog.push({t:"bars",rows:rows.map(r=>[r[0],r[1],r[2]||""])});
 const max=fixedMax||Math.max(1,...rows.map(r=>r[1]));
 return `<div class="vbars">${rows.map(([l,n,share])=>`<div class="vrow one" ${vzTip(l,vzNum(n)+unit+(share?" · "+share:""))}><div class="vtop"><span class="lbl" title="${esc(l)}">${esc(l)}</span><span class="n">${avg?`<b>${vzNum(n)}</b>${share?` <span class="cnt">(${esc(share)})</span>`:""}`:share?`<b>${esc(share)}</b> <span class="cnt">(${vzNum(n)})</span>`:vzNum(n)}</span></div><div class="track"><div class="vfill" style="width:${n/max*100}%"></div></div></div>`).join("")}</div>`;
}

// Two bars per row for two series that share one scale. series: [[name,color],[name,color]]; rows: [label,a,b].
function vzPairs(rows,series,{note=""}={}){
 if(!rows.length)return `<p class="muted">Nothing to show.</p>`;
 vzLog.push({t:"pairs",rows,series:series.map(s=>s[0])});
 const max=Math.max(1,...rows.flatMap(r=>[r[1],r[2]]));
 return vzLegend(series.map(s=>[s[1],s[0]]))
  +`<div class="vbars">${rows.map(([l,a,b])=>`<div class="vrow two" ${vzTip(l,`${series[0][0]} ${vzNum(a)} · ${series[1][0]} ${vzNum(b)}`)}><span class="lbl" title="${esc(l)}">${esc(l)}</span><div class="pair"><div class="track"><div class="vfill" style="width:${a/max*100}%;background:${series[0][1]}"></div></div><div class="track"><div class="vfill" style="width:${b/max*100}%;background:${series[1][1]}"></div></div></div><span class="n">${vzNum(a)}<br>${vzNum(b)}</span></div>`).join("")}</div>`
;
}

// Histogram of numbers. fixed: {step,count} to force the bins (for percentages).
function vzHist(values,{unit="",fixed=null}={}){
 if(!values.length)return `<p class="muted">Nothing to show.</p>`;
 const mx=Math.max(...values);
 const step=fixed?fixed.step:Math.max(1,vzNice(mx/10));
 const count=fixed?fixed.count:Math.floor(mx/step)+1;
 const bins=Array.from({length:count},(_,i)=>({from:i*step,to:(i+1)*step,n:0}));
 values.forEach(v=>bins[Math.min(count-1,Math.floor(v/step))].n++);
 const top=Math.max(...bins.map(b=>b.n)),ystep=Math.max(1,vzNice(top/4)),ymax=ystep*Math.ceil(top/ystep);
 const ticks=[];for(let t=ymax;t>=0;t-=ystep)ticks.push(t);
 const range=(b,last)=>step===1?String(b.from):fixed&&last?`${b.from}–${b.to}`:`${b.from}–${b.to-1}`;
 const skip=Math.ceil(count/8);
 vzLog.push({t:"hist",rows:bins.map((b,i)=>[range(b,i===count-1)+unit,b.n,""])});
 return `<div class="hist"><div class="hy">${ticks.map(t=>`<span>${vzNum(t)}</span>`).join("")}</div>
  <div class="hplot"><div class="hgrid">${ticks.map(()=>"<i></i>").join("")}</div>
   <div class="hcols">${bins.map((b,i)=>`<div class="hcell" ${vzTip(range(b,i===count-1)+unit,vzNum(b.n)+(b.n===1?" item":" items"))}><div class="hb" style="height:${b.n/ymax*100}%"></div></div>`).join("")}</div>
   <div class="hx">${bins.map((b,i)=>`<span>${i%skip?"":esc(String(b.from))}</span>`).join("")}</div></div></div>`
;
}

// One tooltip for every mark, on hover and on keyboard focus. Text is set with textContent.
let vzTipEl=null;
function vzShow(el){
 if(!vzTipEl){vzTipEl=document.createElement("div");vzTipEl.className="vtip";vzTipEl.hidden=true;vzTipEl.innerHTML="<b></b><span></span>";document.body.append(vzTipEl)}
 vzTipEl.firstChild.textContent=el.dataset.v;vzTipEl.lastChild.textContent=el.dataset.t;vzTipEl.hidden=false;
 const r=el.getBoundingClientRect(),w=vzTipEl.offsetWidth,h=vzTipEl.offsetHeight;
 vzTipEl.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+"px";
 vzTipEl.style.top=(r.top>h+16?r.top-h-8:r.bottom+8)+"px";
}
const vzHide=()=>{if(vzTipEl)vzTipEl.hidden=true};
document.addEventListener("pointerover",e=>{const el=e.target.closest?.(".viz [data-v]");el?vzShow(el):vzHide()});
document.addEventListener("focusin",e=>{const el=e.target.closest?.(".viz [data-v]");el?vzShow(el):vzHide()});
document.addEventListener("focusout",vzHide);
document.addEventListener("scroll",vzHide,true);
