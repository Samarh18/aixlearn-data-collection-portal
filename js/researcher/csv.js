// Saving a CSV file.

// The emails of students who agreed to be contacted again (Lottery tab). The research downloads are in downloads.js.
function csv(kind){
 return [["email"],...participants.filter(p=>p.recontact&&!p.withdrawn).map(p=>[p.email])]
  .map(r=>r.map(v=>/[",\n]/.test(String(v))?`"${String(v).replace(/"/g,'""')}"`:v).join(",")).join("\n");
}
function downloadCsv(name,text){
 const a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob(["\uFEFF"+text],{type:"text/csv;charset=utf-8"}));
 a.download=name;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast(`Downloaded ${name}`);
}
