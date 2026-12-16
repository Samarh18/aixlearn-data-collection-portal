// Courses & rounds tab.

let courseQ={q:"",fac:""};
// Same matching as the students' search (the short 6-digit number works too), plus the faculty filter.
const courseRows=()=>{const words=courseQ.q.toLowerCase().split(/\s+/).filter(Boolean);
 return courses.filter(c=>(!courseQ.fac||c.fac===courseQ.fac)&&words.every(w=>`${c.num} ${courseSix(c.num)} ${c.name} ${c.he} ${c.fac} ${c.facHe}`.toLowerCase().includes(w)))};
const courseRowsHtml=()=>{const r=courseRows();
 return r.length?r.map(c=>`<tr><td class="mono">${c.num}</td><td dir="rtl">${esc(c.he)}</td><td>${esc(c.name)}</td><td>${esc(c.fac)}</td></tr>`).join(""):`<tr><td colspan="4" class="muted">No matching course.</td></tr>`};
const courseFaculties=()=>[...new Map(courses.map(c=>[c.fac,c.facHe])).entries()].sort((a,b)=>a[0].localeCompare(b[0]));
function courseView(){
 const facs=courseFaculties();
 return `<div class="stack">
  <div class="panel stack" style="min-width:0"><div class="sectionhead"><h3>Courses</h3><button class="btn ghost small" data-csv="courses">${DL_ICON}<span>Download course list</span></button></div>
   <div class="vfilters"><label class="f" style="flex:1 1 280px;max-width:420px"><span class="lt">Search</span><span class="ctl"><input type="text" id="cs-q" value="${esc(courseQ.q)}" placeholder="Course number or name" autocomplete="off"></span></label>
    <label class="f"><span class="lt">Faculty</span><span class="ctl"><select id="cs-fac"><option value="">All faculties</option>${facs.map(([en])=>`<option value="${esc(en)}" ${courseQ.fac===en?"selected":""}>${esc(en)}</option>`).join("")}</select></span></label></div>
   <p class="muted" id="cs-count" aria-live="polite">${courseRows().length} of ${courses.length} courses</p>
   <div class="tablewrap" style="max-height:340px;overflow:auto"><table><thead><tr><th>Number</th><th>Hebrew name</th><th>English name</th><th>Faculty</th></tr></thead><tbody id="cs-rows">${courseRowsHtml()}</tbody></table></div>
   <h4>Add a course</h4>
   <div class="grid3"><label class="f"><span class="lt">Course number (8 digits)</span><input type="text" id="nc-num" inputmode="numeric" maxlength="8"></label><label class="f"><span class="lt">Hebrew name</span><input type="text" id="nc-he" dir="rtl" maxlength="200"></label><label class="f"><span class="lt">English name</span><input type="text" id="nc-name" maxlength="200"></label></div>
   <label class="f" style="max-width:420px"><span class="lt">Faculty</span><span class="ctl"><select id="nc-fac">${facs.map(([en,he],i)=>`<option value="${i}">${esc(en)}</option>`).join("")}</select></span></label>
   <div class="row"><button class="btn small" id="nc-add">Add course</button></div></div>
  <div class="panel stack" style="min-width:0"><h3>Collection rounds</h3>
   ${rounds.map((x,i)=>`<div class="row" style="justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:12px"><div><b>${esc(x.name.en)}</b><div class="muted mono" style="font-size:12.5px">${x.opens?`${x.opens} → ${x.closes}`:"no dates"}</div></div><div class="row">${x.open?'<span class="chip ok">Open</span>':'<span class="chip neutral">Closed</span>'}<button class="btn ghost small" data-round="${i}">${x.open?"Close":"Open"}</button></div></div>`).join("")}
   <p class="muted" style="font-size:13px">Only one round is open at a time.</p>
   <h4>Add a round</h4>
   <label class="f"><span class="lt">Round name</span><input type="text" id="nr-name" maxlength="60" placeholder="e.g. Spring 2027 · Moed A"></label>
   <div class="grid2"><label class="f"><span class="lt">Opens</span><input type="date" id="nr-open"></label><label class="f"><span class="lt">Closes</span><input type="date" id="nr-close"></label></div>
   <div class="row"><button class="btn small" id="nr-add">Add round</button></div></div>
 </div>`;
}
function bindCourses(){
 const refresh=()=>{$("#cs-rows").innerHTML=courseRowsHtml();$("#cs-count").textContent=`${courseRows().length} of ${courses.length} courses`};
 $("#cs-q").oninput=e=>{courseQ.q=e.target.value;refresh()};
 $("#cs-fac").onchange=e=>{courseQ.fac=e.target.value;refresh()};
 $("#nc-add")&&($("#nc-add").onclick=async()=>{const n=$("#nc-num").value.trim(),he=$("#nc-he").value.trim(),m=$("#nc-name").value.trim(),[fac,facHe]=courseFaculties()[+$("#nc-fac").value];const bad=[];if(!/^\d{8}$/.test(n))bad.push($("#nc-num"));if(!he)bad.push($("#nc-he"));if(!m)bad.push($("#nc-name"));if(bad.length){flag(bad);return toast("Enter an 8-digit course number, a Hebrew name and an English name.")}if(courses.some(c=>c.num===n))return toast("That course number is already on the list.");
  if(LIVE){const r=await api("POST","/research/courses",{num:n,name:m,he,fac,facHe});if(!r.ok)return toast(r.error==="exists"?"That course number is already on the list.":"Couldn't add the course.")}
  courses.push({num:n,name:m,he,fac,facHe});toast("Course added.");render()});
 document.querySelectorAll("[data-round]").forEach(b=>b.onclick=()=>busy(b,async()=>{const i=+b.dataset.round;const was=rounds[i].open;
  if(LIVE){const r=await api("POST","/research/rounds/"+encodeURIComponent(rounds[i].id),{open:!was});if(!r.ok)return toast("Couldn't change the round.")}
  rounds.forEach(x=>x.open=false);rounds[i].open=!was;toast(was?"Round closed. Students can't upload until a round is open.":"Round opened.");render()}));
 $("#nr-add")&&($("#nr-add").onclick=()=>{const nm=$("#nr-name").value.trim(),o=$("#nr-open").value,c=$("#nr-close").value;const bad=[];if(!nm)bad.push($("#nr-name"));if(!o)bad.push($("#nr-open"));if(!c)bad.push($("#nr-close"));if(bad.length){flag(bad);return toast("Enter a name and both dates.")}if(c<o){flag([$("#nr-close")]);return toast("The closing date must be after the opening date.")}busy($("#nr-add"),async()=>{let round={id:"R"+(rounds.length+1),name:{en:nm,he:nm,ar:nm},opens:o,closes:c,open:false};
  if(LIVE){const r=await api("POST","/research/rounds",{name:nm,opens:o,closes:c});if(!r.ok)return toast("Couldn't add the round.");round=r.data.round}
  rounds.unshift(round);toast("Round added. Open it when you're ready.");render()})});
}
