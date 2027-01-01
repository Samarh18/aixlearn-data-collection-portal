// Email and file checks.

function isTechnion(e){return /^[^\s@]+@([a-z0-9-]+\.)*technion\.ac\.il$/i.test(e.trim())}
// Conversation file rules live in transcript.js (shared with the server).
let checkLimits={...Transcript.DEFAULT_LIMITS};
// Built-in speaker labels plus the ones the researchers added (the server sends those).
let checkLabels=Transcript.LABELS;
const setCheckLabels=extra=>{checkLabels={student:[...Transcript.LABELS.student,...(extra?.student||[])],model:[...Transcript.LABELS.model,...(extra?.model||[])]}};
const REASON_KEY={empty:"vEmpty",encoding:"vEnc",markers:"vMarkers",markersInline:"vMarkersInline",noText:"vNoText",turns:"vTurns"};
const turnLimits=()=>({s:checkLimits.minStudent,m:checkLimits.minModel});
// problem comes from Transcript.decodeText() when the file is read.
function validate(name,text,problem=null){
 if(!/\.txt$/i.test(name))return{ok:false,key:"vNotTxt"};
 const r=Transcript.checkText(text,problem,checkLimits,checkLabels);
 if(r.ok)return{ok:true,turns:r.turns.length};
 return{ok:false,key:REASON_KEY[r.reason],params:{...turnLimits(),fs:r.studentTurns,fm:r.modelTurns}};
}
// Assignment PDF: .pdf name and a real PDF header. head = first bytes as text.
function validatePdf(name,head){
 if(!/\.pdf$/i.test(name)||!/^%PDF-/.test(head))return{ok:false,key:"vNotPdf"};
 return{ok:true};
}
// A conversation counts as a duplicate across all students. Spacing and line breaks are ignored.
const normText=s=>s.replace(/\s+/g," ").trim();
const isDuplicate=text=>{const n=normText(text);return submissions.some(s=>s.ok&&normText(s.text)===n)};
// Identity of a PDF's content, so the same file earns its ticket only once.
function fileId(s){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return s.length+":"+(h>>>0)}
