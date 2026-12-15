export async function api(path,{token,method='GET',body,signal}={}){
 const form=body instanceof FormData;
 const res=await fetch(path.startsWith('/api/')?path:'/api'+path,{method,signal,headers:{...(token?{'Authorization':'Bearer '+token}:{}),...(body&&!form?{'Content-Type':'application/json'}:{})},body:body?(form?body:JSON.stringify(body)):undefined});
 const data=await res.json().catch(()=>null);
 if(!res.ok){const error=new Error(typeof data?.message==='string'?data.message:typeof data?.error==='string'?data.error:'HTTP '+res.status);error.status=res.status;throw error}
 return data;
}
