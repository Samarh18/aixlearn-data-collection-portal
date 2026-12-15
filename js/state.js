// Mutable app state.

const RESEARCH_PATH=/^\/researcher\/?$/i.test(location.pathname); // the researcher sign-in lives at /researcher
let view=RESEARCH_PATH?"research":"student";
const fresh=()=>({consent:{grades:false,signature:"",len:0,agreed:false},step:"landing",email:"",codeSent:false,me:null,lastResult:null,lastDetails:null,reused:false,uploadDraft:{}});
let S=fresh();
let tab="overview";let preview=null;let revealed={};let winners=[];let pendingFile=null;let pendingPdf=null;let sampleSeq=0;
let R={email:"",codeSent:false,in:false};
