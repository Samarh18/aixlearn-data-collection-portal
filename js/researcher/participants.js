// Participants tab.

function partView(){
 return `<div class="stack"><div class="sectionhead"><p class="muted">Participants are shown by code only. A winner's email is shown in the Lottery tab.</p></div>
 <div class="tablewrap"><table><thead><tr><th>Code</th><th>Faculty</th><th>Year</th><th>Grades consent</th><th>Recontact</th><th class="num">Files</th><th class="num">Tickets</th><th>Status</th></tr></thead><tbody>
 ${participants.map(p=>`<tr><td class="mono" title="${esc(p.code||"")}">${esc(p.short||"—")}</td><td>${esc(p.faculty)}${p.facultyOther?": "+esc(p.facultyOther):""}</td><td>${esc(p.year)}${p.yearOther?": "+esc(p.yearOther):""}</td><td>${p.consentGrades?'<span class="chip ok">Yes</span>':'<span class="chip neutral">No</span>'}</td><td>${p.recontact?'<span class="chip acc">Opted in</span>':'<span class="chip neutral">No</span>'}</td><td class="num">${submissions.filter(s=>s.pid===p.pid).length}</td><td class="num">${ticketTotal(p.pid)}</td><td>${p.withdrawn?'<span class="chip err">Withdrawn</span>':'<span class="chip ok">Active</span>'}</td></tr>`).join("")}
 </tbody></table></div></div>`;
}
