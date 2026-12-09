// Downloads for the group chosen in the Analysis tab's filters. The server builds the files
// (and writes every request to the audit log); this page only asks for a few at a time and joins them.

const DL_CHUNK={conversations:300,turns:40,files:40,participants:300};

function dlGroup(){
 const list=anPick(),filtered=Object.values(an).some(Boolean);
 const pids=filtered?[...new Set(list.map(s=>s.pid))]:participants.map(p=>p.pid);
 return{list,sids:list.map(s=>s.sid),pids};
}
function dlSummary(){
 const g=dlGroup();
 return `${g.list.length} conversation${g.list.length===1?"":"s"} · ${g.pids.length} participant${g.pids.length===1?"":"s"} in this group`;
}
function downloadsPanel(){
 const btn=(id,label)=>`<button class="btn ghost small" id="${id}">${DL_ICON}<span>${label}</span></button>`;
 return `<div class="panel stack"><div><h3>Download this group</h3><p class="muted vsub" id="dl-n">${dlSummary()}</p></div>
  <div style="display:flex;flex-wrap:wrap;gap:8px">${btn("dl-conversations","Conversations (CSV)")}${btn("dl-turns","Turns for coding (CSV)")}${btn("dl-participants","Participants (CSV)")}${btn("dl-files","Conversation files (ZIP)")}</div>
  <p class="muted vsub">Students appear only as their code. Every download is written to the audit log. Assignment PDFs are not offered here.</p></div>`;
}
async function dlFetch(kind,ids,label,button){
 const chunk=DL_CHUNK[kind],out=[],span=button.querySelector("span"),was=span.textContent;
 button.disabled=true;
 try{
  for(let i=0;i<ids.length;i+=chunk){
   span.textContent=`${label}… ${Math.min(i+chunk,ids.length)} of ${ids.length}`;
   const r=await api("POST","/research/export",{kind,ids:ids.slice(i,i+chunk),header:i===0});
   if(!r.ok){toast("The download didn't finish. Nothing was saved.");return null}
   out.push(r.data);
  }
  return out;
 }finally{button.disabled=false;span.textContent=was}
}
function bindDownloads(){
 const today=new Date().toISOString().slice(0,10);
 const run=(kind,label,pick,save)=>{$("#dl-"+kind).onclick=async e=>{
  if(!LIVE)return toast("Downloads work on the live site only.");
  const ids=pick(dlGroup());if(!ids.length)return toast("Nothing to download for this group.");
  const parts=await dlFetch(kind,ids,label,e.currentTarget);if(parts)save(parts)}};
 const saveCsv=name=>parts=>downloadCsv(`aixlearn_${name}_${today}.csv`,parts.map(p=>p.csv).join(""));
 run("conversations","Preparing",g=>g.sids,saveCsv("conversations"));
 run("turns","Preparing",g=>g.sids,saveCsv("turns_for_coding"));
 run("participants","Preparing",g=>g.pids,saveCsv("participants"));
 run("files","Preparing",g=>g.sids,parts=>{
  const enc=new TextEncoder(),bom=[0xef,0xbb,0xbf];
  const files=parts.flatMap(p=>p.files).map(f=>({name:f.name,bytes:new Uint8Array([...bom,...enc.encode(f.text)])}));
  const a=document.createElement("a");a.href=URL.createObjectURL(makeZip(files));a.download=`aixlearn_conversations_${today}.zip`;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast(`Downloaded ${files.length} conversation files`)});
}
