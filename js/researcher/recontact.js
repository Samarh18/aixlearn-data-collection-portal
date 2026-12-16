// Recontact tab: who gets the weekly upload reminder, and the students who agreed to be contacted about future studies.

// The students who asked for reminders, loaded from the server (it works out who is due).
let remindList=null;
const remindWhen=iso=>iso?new Date(iso).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}):"never";
function remindTable(){
 if(!LIVE)return `<p class="muted">Reminders work on the live site only.</p>`;
 if(!remindList)return `<p class="muted">Loading…</p>`;
 if(!remindList.students.length)return `<p class="muted">Nobody has asked for reminders yet. Students can tick the box on their profile page.</p>`;
 const l=remindList;
 return `<p class="muted" aria-live="polite"><b>${vzNum(l.optedIn)}</b> student${l.optedIn===1?"":"s"} asked for reminders · <b>${vzNum(l.due)}</b> would get one right now.</p>
  <div class="tablewrap"><table><thead><tr><th>Student</th><th class="num">Conversations</th><th>Last upload</th><th>Last reminder</th><th>Next Sunday</th></tr></thead><tbody>
  ${l.students.map(s=>`<tr><td class="mono">${esc(s.short||s.pid)}</td><td class="num">${s.conversations}</td><td class="mono">${s.lastUpload?esc(s.lastUpload):"never"}</td><td class="mono">${esc(remindWhen(s.remindedAt))}</td><td>${s.due?'<span class="chip acc">Gets a reminder</span>':'<span class="chip neutral">No reminder</span>'}</td></tr>`).join("")}</tbody></table></div>`;
}
function recView(){
 const rc=participants.filter(p=>p.recontact&&!p.withdrawn);
 return `<div class="stack"><div class="panel stack"><div class="sectionhead"><h3>Upload reminders</h3><button class="btn ghost small" id="rm-send">Send reminders now</button></div>
   <p class="muted vsub">Every Sunday morning, students who asked for reminders and have not uploaded a conversation in the last 7 days get an email.</p>
   <div id="rm-out" class="stack">${remindTable()}</div></div>
  <div class="panel stack"><div class="sectionhead"><h3>Recontact pool</h3><button class="btn ghost small" data-csv="recontact">${DL_ICON}<span>Download emails</span></button></div>
   <p class="muted">${rc.length} participants agreed to be contacted about future studies. Past Qualtrics participants join after they opt in.</p>
   <div class="tablewrap"><table><thead><tr><th>Participant</th><th>Joined</th><th>Faculty</th></tr></thead><tbody>
   ${rc.map(p=>`<tr><td class="mono">${esc(p.short||p.pid)}</td><td>${LIVE?esc(rounds.find(r=>r.id===p.joined)?.name.en||"—"):p.joined==="R0"?"Pilot":"Winter 2026"}</td><td>${esc(p.faculty)}</td></tr>`).join("")}</tbody></table></div></div></div>`;
}
function bindRecontact(){
 const send=$("#rm-send");
 const load=async()=>{if(!LIVE)return;const r=await api("GET","/research/reminders");if(!r.ok)return toast("Couldn't load the reminder list.");
  remindList=r.data;$("#rm-out").innerHTML=remindTable();send.disabled=!r.data.due};
 send.disabled=true;load();
 send.onclick=()=>busy(send,async()=>{
  if(!LIVE)return toast("Reminders work on the live site only.");
  if(!confirm("Send the upload reminder now to every student who gets one?"))return;
  const r=await api("POST","/research/reminders",{});if(!r.ok)return toast("Couldn't send the reminders.");
  toast(r.data.failed?`Sent ${r.data.sent}, ${r.data.failed} failed.`:`Sent ${r.data.sent} reminder${r.data.sent===1?"":"s"}.`);load()});
}
