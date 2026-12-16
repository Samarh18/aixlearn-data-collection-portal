// Lottery & recontact tab.

// Draws made so far (the server keeps them). A winner who has since withdrawn has no code.
let pastDraws=[];
const winnerItem=w=>w.pid?`<li><span class="mono">${esc(w.short||w.pid)}</span> ${w.email?`<span class="muted">${esc(w.email)}</span>`:`<button class="linkbtn" data-win="${w.pid}">Show email</button>`}</li>`:`<li class="muted">Withdrawn from the study</li>`;
const allWinners=()=>[...winners,...pastDraws.flatMap(d=>d.winners)];
function lotView(){
 const pool=participants.filter(p=>!p.withdrawn).map(p=>({p,n:ticketTotal(p.pid)})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);
 const total=pool.reduce((a,x)=>a+x.n,0);const rc=participants.filter(p=>p.recontact&&!p.withdrawn);
 return `<div class="stack"><div class="panel stack"><div class="sectionhead"><h3>Upload reminders</h3><button class="btn ghost small" id="rm-send">Send reminders now</button></div>
   <p class="muted" id="rm-info">${LIVE?"Loading…":"Reminders work on the live site only."}</p>
   <p class="muted vsub">Every Sunday morning, students who asked for reminders (a box on their profile page) and have not uploaded a conversation in the last 7 days get an email that mentions the tickets. Only while a round is open, and never twice in one week. "Send now" sends to the same students straight away.</p></div>
  <div class="split">
  <div class="panel stack" style="min-width:0"><div class="sectionhead"><h3>Lottery</h3><span class="ticket">${total} tickets</span></div>
   <div class="row"><label class="f" style="width:140px"><span class="lt">Winners to draw</span><input type="number" id="lt-n" value="10" min="1" max="${pool.length}"></label><button class="btn" id="lt-draw" style="align-self:flex-end">Run draw</button></div>
   ${winners.length?`<div class="result ok"><b>Draw recorded · ${winners.length} winners</b>
    <ul class="winners">${winners.map(winnerItem).join("")}</ul></div>`:""}
   ${pastDraws.length?`<details><summary>Earlier draws (${pastDraws.length})</summary>${pastDraws.map(d=>`<div class="stack" style="margin:10px 0"><b>${esc(new Date(d.at).toLocaleString("en-GB",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}))}</b> <span class="muted">· ${d.winners.length} winner${d.winners.length===1?"":"s"} · ${esc(d.by)}</span><ul class="winners">${d.winners.map(winnerItem).join("")}</ul></div>`).join("")}</details>`:""}
   <div class="tablewrap"><table><thead><tr><th>Participant</th><th class="num">Tickets</th><th class="num">Chance per pick</th></tr></thead><tbody>
   ${pool.map(x=>`<tr><td class="mono">${esc(x.p.short||x.p.pid)}</td><td class="num">${x.n}</td><td class="num">${(x.n/total*100).toFixed(1)}%</td></tr>`).join("")}</tbody></table></div></div>
  <div class="panel stack" style="min-width:0"><div class="sectionhead"><h3>Recontact pool</h3><button class="btn ghost small" data-csv="recontact">${DL_ICON}<span>Download emails</span></button></div>
   <p class="muted">${rc.length} participants agreed to be contacted about future studies. Past Qualtrics participants join after they opt in.</p>
   <div class="tablewrap"><table><thead><tr><th>Participant</th><th>Joined</th><th>Faculty</th></tr></thead><tbody>
   ${rc.map(p=>`<tr><td class="mono">${esc(p.short||p.pid)}</td><td>${LIVE?esc(rounds.find(r=>r.id===p.joined)?.name.en||"—"):p.joined==="R0"?"Pilot":"Winter 2026"}</td><td>${esc(p.faculty)}</td></tr>`).join("")}</tbody></table></div></div>
 </div></div>`;
}
function bindLottery(){
 const info=$("#rm-info"),send=$("#rm-send");
 const showCounts=async()=>{if(!LIVE)return;const r=await api("GET","/research/reminders");if(!r.ok)return info.textContent="Couldn't load the reminder numbers.";
  info.innerHTML=`<b>${vzNum(r.data.optedIn)}</b> student${r.data.optedIn===1?"":"s"} asked for reminders · <b>${vzNum(r.data.due)}</b> would get one right now.`;send.disabled=!r.data.due};
 if(send){send.disabled=true;showCounts();send.onclick=()=>busy(send,async()=>{
  if(!LIVE)return toast("Reminders work on the live site only.");
  if(!confirm("Send the upload reminder now to every student who is due one?"))return;
  const r=await api("POST","/research/reminders",{});if(!r.ok)return toast("Couldn't send the reminders.");
  toast(r.data.failed?`Sent ${r.data.sent}, ${r.data.failed} failed.`:`Sent ${r.data.sent} reminder${r.data.sent===1?"":"s"}.`);showCounts()})}
 document.querySelectorAll("[data-win]").forEach(b=>b.onclick=async()=>{const same=allWinners().filter(x=>x.pid===b.dataset.win);
  if(LIVE){const r=await api("POST","/research/identity/"+b.dataset.win,{});if(!r.ok)return toast("Couldn't show this email.");same.forEach(w=>w.email=r.data.email)}
  render()});
 $("#lt-draw")&&($("#lt-draw").onclick=()=>busy($("#lt-draw"),async()=>{
  const n=Math.max(1,Math.min(+$("#lt-n").value||1,200));
  if(LIVE){const r=await api("POST","/research/draws",{winners:n});
   if(!r.ok)return toast(r.error==="noTickets"?"Nobody has tickets yet.":"Couldn't run the draw.");
   winners=r.data.draw.winners;pastDraws=[r.data.draw,...pastDraws];return render()}
  let pool=[];participants.filter(p=>!p.withdrawn).forEach(p=>{for(let i=0;i<ticketTotal(p.pid);i++)pool.push(p)});
  const m=Math.min(n,new Set(pool.map(p=>p.pid)).size);winners=[];
  while(winners.length<m&&pool.length){const w=pool[Math.floor(Math.random()*pool.length)];winners.push(w);pool=pool.filter(p=>p.pid!==w.pid)}render()}));
}
