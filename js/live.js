// Used only when LIVE is true: loads shared lists and the signed-in student from the server.

// The server's record in the shape the pages use.
const toMe=d=>({...d.profile,email:d.email,pid:d.pid,tickets:d.tickets,consentGrades:true,withdrawn:false});
function showMe(data){
 if(data.profile){S.me=toMe(data);S.step="home"}else{S.me=null;S.email=data.email;S.step="register"}
}
async function enterStudent(){
 const r=await api("GET","/me");
 if(!r.ok||r.data.role!=="student")return false;
 showMe(r.data);render();window.scrollTo({top:0});return true;
}
// The session ran out while the page was open.
function signedOut(){const email=S.email||S.me?.email||"";S=fresh();S.step="signin";S.email=email;render();toast(t("errSession"))}

async function startLive(){
 document.querySelector(".protobar span").innerHTML="<b>Local test</b>Saved on this computer only. Sign-in codes appear in the terminal.";
 // No made-up people or conversations: the pages stay and fill up with real records.
 participants.length=0;submissions=[];
 render();
 const c=await api("GET","/catalog");
 if(!c.ok)return toast(t(c.error));
 // The server lists only the courses offered to students; the dashboard keeps the others too.
 courses.forEach(x=>x.target=false);
 c.data.courses.forEach(x=>{const old=courses.find(y=>y.num===x.num);if(old)Object.assign(old,x,{target:true});else courses.push({...x,target:true})});
 questions.splice(0,questions.length,...c.data.questions.map(x=>({...x,retired:false})));
 checkLimits=c.data.limits;
 if(!await enterStudent())render();
}
