// Filters for conversations, used by the Analysis and Submissions tabs (each keeps its own choices).
// The lists come from the questions and the rounds themselves, so every choice is there from the start
// (plus anything students typed under "Other" that is in the data). The course is searched, not picked from a list.

const newFilter=()=>({round:"",course:"",tool:"",purpose:"",moed:"",from:"",to:"",warn:""});
// The file check's warnings without their counts ("2 empty turn(s)" is the kind "empty turn(s)"), so they can be filtered.
const WARNING_KINDS=["no student message","no AI message","turns do not alternate","empty turn(s)","label(s) found mid-line, so some turns may not be split"];
const warningKind=w=>w.replace(/^\d+ /,"");
const hasWarning=(s,kind)=>(s.warnings||[]).some(w=>kind==="any"||warningKind(w)===kind);
const anRoundName=r=>typeof r.name==="string"?r.name:(r.name&&r.name.en)||r.id;
// Accepted conversations with counts from the file check.
const anPool=()=>submissions.filter(s=>s.ok&&typeof s.studentTurns==="number");
const convPick=f=>anPool().filter(s=>(!f.round||s.round===f.round)&&(!f.course||courseKey(s)===f.course)&&(!f.tool||toolKey(s)===f.tool)
 &&(!f.purpose||s.purpose===f.purpose)&&(!f.moed||s.moed===f.moed)&&(!f.from||s.date>=f.from)&&(!f.to||s.date<=f.to)&&(!f.warn||hasWarning(s,f.warn)));
const convFiltered=f=>Object.values(f).some(Boolean);

const anChoices=(id,key,label)=>{
 const q=questions.find(x=>x.id===id),base=q?q.opts.filter(o=>o.v!=="Other").map(o=>[o.v,o.en]):[];
 const seen=new Set(base.map(o=>o[0])),extra=[...new Set(anPool().map(key).filter(Boolean))].filter(v=>!seen.has(v)).sort().map(v=>[v,label?label(v):v]);
 return base.concat(extra);
};
// Courses to offer for a search: the Technion list, then typed-in courses found in the data.
const anCourseHits=q=>{
 const words=q.toLowerCase().split(/\s+/).filter(Boolean);
 const listed=courses.map(c=>[c.num,`${c.num} ${c.name}`,`${c.num} ${courseSix(c.num)} ${c.name} ${c.he}`]);
 const known=new Set(courses.map(c=>c.num));
 const typed=[...new Set(anPool().map(courseKey))].filter(k=>!known.has(k)).map(k=>[k,courseLabel(k),courseLabel(k)]);
 return listed.concat(typed).filter(r=>words.every(w=>r[2].toLowerCase().includes(w)));
};

// pre names this set of filters ("an" or "sub"), so the two tabs never share element ids.
function convFilters(f,pre){
 const sel=(k,label,opts)=>`<label class="f"><span class="lt">${label}</span><span class="ctl"><select data-flt="${pre}" data-key="${k}"><option value="">All</option>${opts.map(([v,l])=>`<option value="${esc(v)}"${f[k]===v?" selected":""}>${esc(l)}</option>`).join("")}</select></span></label>`;
 return `<div class="vfilters">
  ${sel("round","Round",rounds.map(r=>[r.id,anRoundName(r)]))}
  <label class="f" style="flex:1 1 240px;max-width:320px"><span class="lt">Course</span><span class="ctl"><span class="combo" style="display:block"><input type="text" id="${pre}-course" role="combobox" aria-expanded="false" aria-controls="${pre}-course-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="All. Search by number or name" value="${esc(f.course?courseLabel(f.course):"")}"><ul id="${pre}-course-list" role="listbox" hidden></ul></span></span></label>
  ${sel("tool","AI tool",anChoices("q_tool",toolKey,toolLabel))}
  ${sel("purpose","Purpose",anChoices("q_purpose",s=>s.purpose))}
  ${sel("moed","Exam sitting",anChoices("q_moed",s=>s.moed))}
  <label class="f"><span class="lt">From</span><span class="ctl"><input type="date" data-flt="${pre}" data-key="from" value="${esc(f.from)}"></span></label>
  <label class="f"><span class="lt">To</span><span class="ctl"><input type="date" data-flt="${pre}" data-key="to" value="${esc(f.to)}"></span></label>
  ${pre==="sub"?sel("warn","Warnings",[["any","Any warning"],...WARNING_KINDS.map(k=>[k,k])]):""}
  <button class="linkbtn" id="${pre}-clear">Clear filters</button></div>`;
}

// onChange runs after any filter changes (the page then redraws what depends on it).
function bindConvFilters(pre,f,onChange){
 document.querySelectorAll(`[data-flt="${pre}"]`).forEach(el=>el.onchange=()=>{f[el.dataset.key]=el.value;onChange()});
 $(`#${pre}-clear`).onclick=()=>{Object.assign(f,newFilter());render()};
 const inp=$(`#${pre}-course`),list=$(`#${pre}-course-list`);let active=-1;
 const items=()=>[...list.querySelectorAll("[data-v]")];
 const close=()=>{list.hidden=true;inp.setAttribute("aria-expanded","false");inp.removeAttribute("aria-activedescendant");active=-1};
 const mark=i=>{const all=items();if(!all.length)return;active=(i+all.length)%all.length;all.forEach((li,k)=>li.setAttribute("aria-selected",k===active));inp.setAttribute("aria-activedescendant",all[active].id);all[active].scrollIntoView({block:"nearest"})};
 const open=()=>{
  const hits=anCourseHits(f.course?"":inp.value);
  list.innerHTML=hits.slice(0,50).map((r,i)=>`<li role="option" id="${pre}c-${i}" data-v="${esc(r[0])}" aria-selected="false">${esc(r[1])}</li>`).join("")
   +(hits.length>50?`<li class="none" role="presentation">${hits.length-50} more. Keep typing to narrow the list.</li>`:"")
   +(hits.length?"":`<li class="none" role="presentation">No course matches.</li>`);
  list.hidden=false;inp.setAttribute("aria-expanded","true");active=-1};
 const pick=v=>{f.course=v;inp.value=courseLabel(v);close();onChange()};
 inp.onfocus=inp.onclick=()=>{open();inp.select()};
 inp.oninput=()=>{if(f.course){f.course="";onChange()}open()};
 inp.onblur=()=>{close();if(!inp.value.trim()&&f.course){f.course="";onChange()}};
 inp.onkeydown=e=>{
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();if(list.hidden)open();mark(active<0?(e.key==="ArrowDown"?0:-1):active+(e.key==="ArrowDown"?1:-1))}
  else if(e.key==="Enter"&&!list.hidden&&active>=0){e.preventDefault();pick(items()[active].dataset.v)}
  else if(e.key==="Escape")close()};
 list.onmousedown=e=>e.preventDefault();
 list.onclick=e=>{e.preventDefault();const li=e.target.closest("[data-v]");if(li)pick(li.dataset.v)};
}
