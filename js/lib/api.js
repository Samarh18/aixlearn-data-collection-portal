// Calls to the server. Never throws: check .ok, and .error is a text key.

// The button that was just pressed shows a spinner while its request is slow, so a press is never silent.
let lastBtn=null,lastAt=0;
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("button");if(b){lastBtn=b;lastAt=Date.now()}},true);
async function api(method,path,body){
 const btn=Date.now()-lastAt<500?lastBtn:null;
 const timer=btn&&setTimeout(()=>{btn.classList.add("working");btn.setAttribute("aria-busy","true")},200);
 try{return await call(method,path,body)}
 finally{if(btn){clearTimeout(timer);btn.classList.remove("working");btn.removeAttribute("aria-busy")}}
}
async function call(method,path,body){
 try{
  // Files go as a form; the extra header shows the request came from this site.
  const form=body instanceof FormData;
  const res=await fetch("/api"+path,{method,headers:form?{"x-aixlearn":"1"}:body?{"content-type":"application/json"}:{},body:form?body:body&&JSON.stringify(body)});
  const data=await res.json().catch(()=>({}));
  return{ok:res.ok,status:res.status,data,error:res.ok?null:data.error||"errServer"};
 }catch{return{ok:false,status:0,data:{},error:"errServer"}}
}
// Keeps a button from being pressed twice while a request is running.
async function busy(btn,work){if(btn.disabled)return;btn.disabled=true;try{await work()}finally{btn.disabled=false}}
