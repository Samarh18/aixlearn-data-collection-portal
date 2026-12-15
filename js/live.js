// Used only when LIVE is true: loads shared lists and the signed-in student from the server.

const LOCAL_SITE=["localhost","127.0.0.1"].includes(location.hostname);

// The server's record in the shape the pages use.
const toMe=d=>({...d.profile,email:d.email,pid:d.pid,tickets:d.tickets,survey:d.survey||{answers:{},done:true},consentGrades:true,withdrawn:false});
// The pages expect each submission to have a text; it is only fetched for a researcher's preview.
const toSubmissions=list=>list.map(s=>({...s,text:""}));
function showMe(data){
 if(data.profile){S.me=toMe(data);S.step=surveyDoneFor(S.me.survey.answers)?"home":"survey"}else{S.me=null;S.email=data.email;S.step="register"}
}
// One cookie holds one role, so signing in as one ends the other on this page.
async function enterStudent(){
 const r=await api("GET","/me");
 if(!r.ok||r.data.role!=="student")return false;
 const mine=r.data.profile?await api("GET","/submissions"):null;
 if(mine&&!mine.ok)return false;
 R={email:"",codeSent:false,in:false};participants.length=0;submissions=mine?toSubmissions(mine.data.submissions):[];
 showMe(r.data);render();window.scrollTo({top:0});return true;
}
// The session ran out while the page was open.
function signedOut(){const email=S.email||S.me?.email||"";S=fresh();S.step="signin";S.email=email;submissions=[];render();toast(t("errSession"))}

// Everything the dashboard lists, without identities.
async function loadResearch(){
 const[d,c,qs]=await Promise.all([api("GET","/research/data"),api("GET","/research/checks"),api("GET","/research/questions")]);
 if(d.status===401||d.status===403){R={email:"",codeSent:false,in:false};render();return toast("You were signed out. Sign in again.")}
 if(!d.ok||!c.ok||!qs.ok)return toast("We couldn't reach the server.");
 questions.splice(0,questions.length,...qs.data.questions.map(x=>({...x,saved:true})));
 participants.splice(0,participants.length,...d.data.participants);
 rounds.splice(0,rounds.length,...d.data.rounds);
 submissions=toSubmissions(d.data.submissions);
 checkLimits=c.data.limits;revealed={};winners=[];
 render();
}

async function startLive(){
 document.querySelector(".protobar span").innerHTML=LOCAL_SITE?"<b>Local test</b>Saved on this computer only. Sign-in codes appear in the terminal.":"<b>Test version</b>Use made-up details and files only.";
 // No made-up people or conversations: the pages stay and fill up with real records.
 participants.length=0;submissions=[];
 render();
 const c=await api("GET","/catalog");
 if(!c.ok)return toast(t(c.error));
 // The server lists only the courses offered to students; the dashboard keeps the others too.
 courses.forEach(x=>x.target=false);
 c.data.courses.forEach(x=>{const old=courses.find(y=>y.num===x.num);if(old)Object.assign(old,x,{target:true});else courses.push({...x,target:true})});
 questions.splice(0,questions.length,...c.data.questions.map(x=>({...x,retired:false,saved:true})));
 checkLimits=c.data.limits;
 const me=await api("GET","/me");
 if(me.ok&&me.data.role==="researcher"){R={email:me.data.email,codeSent:false,in:true};view="research";await loadResearch();return}
 if(RESEARCH_PATH){view="research";render();return}
 if(!await enterStudent())render();
}
