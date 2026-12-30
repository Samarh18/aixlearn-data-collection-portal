// Costs tab: what the study costs on Azure, last month and this month so far (read from Azure, updated about once a day).

let costData=null;
const costMoney=(n,c)=>new Intl.NumberFormat("en",{style:"currency",currency:c||"USD"}).format(n);
function costBlock(m,cur){
 return `<div class="panel stack"><h3>${esc(m.label)}</h3><p><b>${costMoney(m.total,cur)}</b> in total</p>
  ${m.services.length?`<div class="tablewrap"><table><thead><tr><th>Service</th><th>Cost</th></tr></thead><tbody>${m.services.map(s=>`<tr><td>${esc(s.name)}</td><td class="mono">${costMoney(s.cost,cur)}</td></tr>`).join("")}</tbody></table></div>`:`<p class="muted">No charges.</p>`}</div>`;
}
function costOut(){
 if(!LIVE)return `<p class="muted">Costs are shown on the live site only.</p>`;
 if(!costData)return `<p class="muted">Loading…</p>`;
 if(!costData.available)return `<p class="muted">${esc(costData.reason||"The costs are not available here.")}</p>`;
 return `<div class="vgrid">${costBlock(costData.lastMonth,costData.currency)}${costBlock(costData.thisMonth,costData.currency)}</div>
  <p class="muted vsub">Azure updates these figures about once a day, so today's use may not be included yet. Last updated ${esc(new Date(costData.updated).toLocaleString("en-GB",{timeZone:"Asia/Jerusalem",dateStyle:"medium",timeStyle:"short"}))} (Israel time).</p>`;
}
function costView(){
 return `<div class="stack"><div class="panel stack"><h3>Azure costs</h3>
  <p class="muted vsub">What running the portal costs: the database, the website, the functions, the email and the file storage. No student information is involved.</p>
  <div id="co-out" class="stack">${costOut()}</div></div></div>`;
}
function bindCosts(){
 if(!LIVE)return;
 (async()=>{const r=await api("GET","/research/costs");if(!r.ok)return toast("Couldn't load the costs.");
  costData=r.data;const o=$("#co-out");if(o)o.innerHTML=costOut()})();
}
