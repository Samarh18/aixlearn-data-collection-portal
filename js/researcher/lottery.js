// Lottery tab.

// Draws made so far (the server keeps them). A winner who has since withdrawn has no code.
let pastDraws=[];
const winnerItem=w=>w.pid?`<li><span class="mono">${esc(w.short||w.pid)}</span> ${w.email?`<span class="muted">${esc(w.email)}</span>`:`<button class="linkbtn" data-win="${w.pid}">Show email</button>`}</li>`:`<li class="muted">Withdrawn from the study</li>`;
const allWinners=()=>[...winners,...pastDraws.flatMap(d=>d.winners)];
function lotView(){
 const pool=participants.filter(p=>!p.withdrawn).map(p=>({p,n:ticketTotal(p.pid)})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);
 const total=pool.reduce((a,x)=>a+x.n,0);
 return `<div class="stack">
  <div class="panel stack"><div class="sectionhead"><h3>Lottery</h3><span class="ticket">${total} tickets</span></div>
   <div class="row"><label class="f" style="width:140px"><span class="lt">Winners to draw</span><input type="number" id="lt-n" value="10" min="1" max="${pool.length}"></label><button class="btn" id="lt-draw" style="align-self:flex-end">Run draw</button></div>
   ${winners.length?`<div class="result ok"><b>Draw recorded · ${winners.length} winners</b>
    <ul class="winners">${winners.map(winnerItem).join("")}</ul></div>`:""}
   ${pastDraws.length?`<details><summary>Earlier draws (${pastDraws.length})</summary>${pastDraws.map(d=>`<div class="stack" style="margin:10px 0"><b>${esc(new Date(d.at).toLocaleString("en-GB",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}))}</b> <span class="muted">· ${d.winners.length} winner${d.winners.length===1?"":"s"} · ${esc(d.by)}</span><ul class="winners">${d.winners.map(winnerItem).join("")}</ul></div>`).join("")}</details>`:""}
   <div class="tablewrap"><table><thead><tr><th>Participant</th><th class="num">Tickets</th><th class="num">Chance per pick</th></tr></thead><tbody>
   ${pool.map(x=>`<tr><td class="mono">${esc(x.p.short||x.p.pid)}</td><td class="num">${x.n}</td><td class="num">${(x.n/total*100).toFixed(1)}%</td></tr>`).join("")}</tbody></table></div></div>
 </div>`;
}
function bindLottery(){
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
