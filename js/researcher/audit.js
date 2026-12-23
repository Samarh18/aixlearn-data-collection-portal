// Audit log tab: who did what in the researcher area (identity shown, conversations opened, downloads, reminders, rounds...).
// Read only. The newest 2000 entries come from the server.

let auditData=null,auditAction="";
const auditRows=()=>(auditData?auditData.entries:[]).filter(e=>!auditAction||e.action===auditAction);
function auditTable(){
 if(!LIVE)return `<p class="muted">The audit log is on the live site only.</p>`;
 if(!auditData)return `<p class="muted">Loading…</p>`;
 const rows=auditRows();
 if(!rows.length)return `<p class="muted">No entries${auditAction?" for this action":" yet"}.</p>`;
 return `<div class="tablewrap"><table><thead><tr><th>When (Israel time)</th><th>Who</th><th>Action</th><th>About</th></tr></thead><tbody>
  ${rows.map(e=>`<tr><td class="mono">${esc(e.at)}</td><td>${esc(e.actor)}</td><td>${esc(e.action)}</td><td class="mono">${esc(e.target)}</td></tr>`).join("")}</tbody></table></div>`;
}
function auditView(){
 return `<div class="stack"><div class="panel stack"><div class="sectionhead"><h3>What researchers did</h3><button class="btn ghost small" id="au-csv">${DL_ICON}<span>Download these entries (CSV)</span></button></div>
  <p class="muted vsub">Every time a researcher shows a student's identity, opens a conversation, downloads data, sends reminders, changes questions, rounds or courses, or runs a draw, it is written here. Entries cannot be edited from the website.</p>
  <label class="field">Action <select id="au-action"><option value="">All actions</option></select></label>
  <p class="muted" id="au-count" aria-live="polite"></p>
  <div id="au-out" class="stack">${auditTable()}</div></div></div>`;
}
function bindAudit(){
 const sel=$("#au-action"),csv=$("#au-csv"),count=$("#au-count");
 const paint=()=>{$("#au-out").innerHTML=auditTable();
  count.textContent=auditData?`${auditRows().length} shown of ${auditData.total} in the log${auditData.total>auditData.entries.length?` (the newest ${auditData.entries.length} are loaded)`:""}.`:""};
 sel.onchange=()=>{auditAction=sel.value;paint()};
 csv.onclick=()=>{if(!auditRows().length)return toast("Nothing to download.");
  downloadCsv("audit-log.csv",csvOf([["when","who","action","about"],...auditRows().map(e=>[e.at,e.actor,e.action,e.target])]))};
 if(!LIVE)return;
 (async()=>{const r=await api("GET","/research/audit");if(!r.ok)return toast("Couldn't load the audit log.");
  auditData=r.data;
  sel.innerHTML=`<option value="">All actions</option>`+[...new Set(auditData.entries.map(e=>e.action))].sort().map(a=>`<option value="${esc(a)}"${a===auditAction?" selected":""}>${esc(a)}</option>`).join("");
  paint()})();
}
