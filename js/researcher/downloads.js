// Downloads for the Participants and Submissions tabs. The server builds the files;
// this page only asks for a few at a time and joins them.

const DL_CHUNK={conversations:300,turns:40,files:40,participants:300,assignments:300,pdfs:1};

// The buttons for the Participants and Submissions tabs. Each downloads exactly what the tab's filters show.
const DL_LABELS={participants:"Participants (CSV)",conversations:"Conversations (CSV)",turns:"Turns for coding (CSV)",files:"Conversation files (ZIP)",assignments:"Assignments list (CSV)",pdfs:"Assignment PDFs (ZIP)"};
const dlButtons=kinds=>`<div style="display:flex;flex-wrap:wrap;gap:8px">${kinds.map(k=>`<button class="btn ghost small" id="dl-${k}">${DL_ICON}<span>${DL_LABELS[k]}</span></button>`).join("")}</div>`;
async function dlFetch(kind,ids,label,button,extra){
 const chunk=DL_CHUNK[kind],out=[],span=button.querySelector("span"),was=span.textContent;
 button.disabled=true;
 try{
  for(let i=0;i<ids.length;i+=chunk){
   span.textContent=`${label}… ${Math.min(i+chunk,ids.length)} of ${ids.length}`;
   const r=await api("POST","/research/export",{kind,ids:ids.slice(i,i+chunk),header:i===0,...extra});
   if(!r.ok){toast("The download didn't finish. Nothing was saved.");return null}
   out.push(r.data);
  }
  return out;
 }finally{button.disabled=false;span.textContent=was}
}
// group() gives what is shown right now: { sids: conversation ids, pids: participant ids, withPdf: ids of conversations with a PDF }.
function bindDownloads(kinds,group,extra){
 const today=new Date().toISOString().slice(0,10);
 const run=(kind,label,pick,save)=>{const b=$("#dl-"+kind);if(!b)return;b.onclick=async e=>{
  if(!LIVE)return toast("Downloads work on the live site only.");
  const ids=pick(group());if(!ids.length)return toast("Nothing to download for these filters.");
  const parts=await dlFetch(kind,ids,label,e.currentTarget,extra&&extra());if(parts)save(parts)}};
 const saveCsv=name=>parts=>downloadCsv(`aixlearn_${name}_${today}.csv`,parts.map(p=>p.csv).join(""));
 const saveZip=(name,files,what)=>{const a=document.createElement("a");a.href=URL.createObjectURL(makeZip(files));a.download=`aixlearn_${name}_${today}.zip`;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast(`Downloaded ${files.length} ${what}`)};
 run("conversations","Preparing",g=>g.sids,saveCsv("conversations"));
 run("turns","Preparing",g=>g.sids,saveCsv("turns_for_coding"));
 run("participants","Preparing",g=>g.pids,saveCsv("participants"));
 run("assignments","Preparing",g=>g.withPdf,saveCsv("assignments"));
 run("pdfs","Preparing",g=>g.withPdf,parts=>saveZip("assignment_pdfs",parts.flatMap(p=>p.files).map(f=>({name:f.name,bytes:Uint8Array.from(atob(f.data),c=>c.charCodeAt(0))})),"assignment PDFs"));
 run("files","Preparing",g=>g.sids,parts=>{
  const enc=new TextEncoder(),bom=[0xef,0xbb,0xbf];
  saveZip("conversations",parts.flatMap(p=>p.files).map(f=>({name:f.name,bytes:new Uint8Array([...bom,...enc.encode(f.text)])})),"conversation files")});
}
