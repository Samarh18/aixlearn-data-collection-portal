// Saving a CSV file.

// The course list (Courses tab) and the emails of students who agreed to be contacted again (Lottery tab). The research downloads are in downloads.js.
function csv(kind){
 const rows=kind==="courses"?[["course_number","name_he","name_en","faculty_he","faculty_en"],...courses.map(c=>[c.num,c.he,c.name,c.facHe,c.fac])]
  :[["email"],...participants.filter(p=>p.recontact&&!p.withdrawn).map(p=>[p.email])];
 return rows.map(r=>r.map(v=>/[",\n]/.test(String(v))?`"${String(v).replace(/"/g,'""')}"`:v).join(",")).join("\n");
}
// Rows of cells as CSV text.
// Text a spreadsheet would run as a formula (starting with = + - @ or a tab) gets a leading apostrophe; plain numbers are left alone.
const csvSafe=v=>typeof v==="string"&&/^[=+\-@\t\r]/.test(v)&&!/^[+-]?\d+(\.\d+)?$/.test(v)?"'"+v:v;
const csvOf=rows=>rows.map(r=>r.map(v=>{v=csvSafe(v);return /[",\n]/.test(String(v))?`"${String(v).replace(/"/g,'""')}"`:v}).join(",")).join("\n");
function downloadCsv(name,text){
 const a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob(["\uFEFF"+text],{type:"text/csv;charset=utf-8"}));
 a.download=name;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast(`Downloaded ${name}`);
}
