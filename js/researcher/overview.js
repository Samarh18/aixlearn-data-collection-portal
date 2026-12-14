// Overview tab.

function ovView(){
 const active=participants.filter(p=>!p.withdrawn);
 const keyCount=(list,key)=>{const m=new Map();list.forEach(x=>{const k=key(x);m.set(k,(m.get(k)||0)+1)});return[...m.entries()].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0])))};
 const courseAll=keyCount(submissions,courseKey),byCourse=courseAll.slice(0,8).map(([k,n])=>[courseLabel(k),n]);
 const byTool=keyCount(submissions,toolKey).map(([k,n])=>[toolLabel(k),n]).slice(0,8);
 const wave=liveWave(),inWave=wave?{people:active.filter(p=>p.joined===wave.id).length,files:submissions.filter(s=>s.round===wave.id).length,name:anRoundName(wave)}:null;
 // A box in two halves: everything so far | the wave that is open now.
 const half=(k,all,part)=>`<div class="stat split"><div><div class="k">${k}</div><div class="v">${all}</div></div><div><div class="k">${k} in the current wave</div>${inWave?`<div class="v">${part}</div><div class="sub" title="${esc(inWave.name)}">${esc(inWave.name)}</div>`:`<div class="v none">No wave</div>`}</div></div>`;
 const bars=rows=>{const m=Math.max(1,...rows.map(x=>x[1]));return `<div class="bars">${rows.map(([l,n])=>`<div class="bar"><span class="lbl" title="${esc(l)}">${esc(l)}</span><div class="track"><div class="fill" style="width:${n/m*100}%"></div></div><span class="n">${n}</span></div>`).join("")}</div>`};
 return `<div class="stack">
  <div class="stats">
   ${half("Participants",active.length,inWave&&inWave.people)}
   ${half("Submissions",submissions.length,inWave&&inWave.files)}
   <div class="stat"><div class="k">Recontact pool</div><div class="v">${active.filter(p=>p.recontact).length}</div></div>
  </div>
  <div class="split">
   <div class="panel stack"><h3>Submissions by course</h3>${bars(byCourse)}${courseAll.length>8?`<p class="muted vsub">The 8 largest of ${courseAll.length} courses. "Other" answers are counted by the text the student typed.</p>`:""}</div>
   <div class="panel stack"><h3>Submissions by AI tool</h3>${bars(byTool)}</div>
  </div>
 </div>`;
}
