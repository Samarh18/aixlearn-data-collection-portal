// Calls to the server. Never throws: check .ok, and .error is a text key.

async function api(method,path,body){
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
