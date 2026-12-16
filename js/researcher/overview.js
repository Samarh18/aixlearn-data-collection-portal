// Overview tab.

function ovView(){
 const active=participants.filter(p=>!p.withdrawn);
 const keyCount=(list,key)=>{const m=new Map();list.forEach(x=>{const k=key(x);m.set(k,(m.get(k)||0)+1)});return[...m.entries()].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0])))};
 const wave=liveWave(),inWave=wave?{people:active.filter(p=>p.joined===wave.id).length,files:submissions.filter(s=>s.round===wave.id).length,name:anRoundName(wave)}:null;
 // A box in two halves: everything so far | the wave that is open now.
 const half=(k,all,part)=>`<div class="stat split"><div><div class="k">${k}</div><div class="v">${all}</div></div><div><div class="k">${k} in the current wave</div>${inWave?`<div class="v">${part}</div><div class="sub" title="${esc(inWave.name)}">${esc(inWave.name)}</div>`:`<div class="v none">No wave</div>`}</div></div>`;
 const bars=rows=>{const m=Math.max(1,...rows.map(x=>x[1]));return `<div class="bars">${rows.map(([l,n])=>`<div class="bar"><span class="lbl" title="${esc(l)}">${esc(l)}</span><div class="track"><div class="fill" style="width:${n/m*100}%"></div></div><span class="n">${n}</span></div>`).join("")}</div>`};
 // Uploads in each of the last 12 weeks (weeks start on Monday), portal uploads only.
 const iso=x=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`;
 const monday=d=>{const x=new Date(d+"T00:00:00");x.setDate(x.getDate()-((x.getDay()+6)%7));return iso(x)};
 const thisWeek=monday(iso(new Date()));
 const weeks=[...Array(12)].map((_,i)=>{const x=new Date(thisWeek+"T00:00:00");x.setDate(x.getDate()-7*(11-i));return iso(x)});
 const perWeek=new Map(weeks.map(w=>[w,0]));
 submissions.filter(s=>!s.prePortal&&/^\d{4}-\d{2}-\d{2}/.test(s.date||"")).forEach(s=>{const w=monday(s.date.slice(0,10));if(perWeek.has(w))perWeek.set(w,perWeek.get(w)+1)});
 const weekLabel=w=>new Date(w+"T00:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"short"});
 const counts=new Map();submissions.forEach(s=>counts.set(s.pid,(counts.get(s.pid)||0)+1));
 const never=active.filter(p=>!counts.get(p.pid)&&!p.legacySource).length;
 const flagged=submissions.filter(s=>s.ok&&(s.warnings||[]).length).length;
 // One line for each round: who joined, how many conversations, how many students uploaded.
 const byRound=rounds.map(r=>{const files=submissions.filter(s=>s.round===r.id);return{r,joined:active.filter(p=>p.joined===r.id).length,files:files.length,uploaders:new Set(files.map(s=>s.pid)).size}}).filter(x=>x.joined||x.files);
 return `<div class="stack">
  <div class="stats">
   ${half("Participants",active.length,inWave&&inWave.people)}
   ${half("Submissions",submissions.length,inWave&&inWave.files)}
   <div class="stat"><div class="k">Registered, not uploaded yet</div><div class="v">${never}</div><div class="sub">portal sign-ups with no conversation</div></div>
   <div class="stat"><div class="k">Recontact pool</div><div class="v">${active.filter(p=>p.recontact).length}</div></div>
  </div>
  <div class="split">
   <div class="panel stack"><h3>Conversations per week</h3><p class="muted vsub">The last 12 weeks, portal uploads. A week starts on Monday.</p>${bars(weeks.map(w=>[weekLabel(w),perWeek.get(w)]))}</div>
   <div class="panel stack"><h3>By round</h3><div class="tablewrap"><table><thead><tr><th>Round</th><th class="num">Students joined</th><th class="num">Conversations</th><th class="num">Students who uploaded</th></tr></thead><tbody>
    ${byRound.map(x=>`<tr><td>${esc(anRoundName(x.r))}${x.r.open?' <span class="chip ok">open</span>':""}</td><td class="num">${vzNum(x.joined)}</td><td class="num">${vzNum(x.files)}</td><td class="num">${vzNum(x.uploaders)}</td></tr>`).join("")||'<tr><td colspan="4" class="muted">Nothing yet.</td></tr>'}</tbody></table></div></div>
  </div>
  <div class="panel stack"><h3>Worth a look</h3><ul class="muted" style="margin:0;padding-inline-start:20px">
   <li><b>${vzNum(flagged)}</b> accepted conversation${flagged===1?"":"s"} flagged for researchers (see Submissions).</li>
   <li><b>${vzNum(never)}</b> student${never===1?"":"s"} registered but never uploaded. They are who the weekly reminder is for (Lottery &amp; recontact).</li>
  </ul></div>
 </div>`;
}
