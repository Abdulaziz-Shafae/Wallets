export async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
  const form=body instanceof FormData
  const res=await fetch('/api'+path,{method,body:body==null?undefined:form?body:JSON.stringify(body),
    headers:body!=null&&!form?{'Content-Type':'application/json'}:undefined})
  if(!res.ok){
    if(res.status===401&&path!=='/login'&&path!=='/session') window.dispatchEvent(new Event('wallet-session-expired'))
    const result=await res.json().catch(()=>null) as {error?:string}|null
    throw Error(result?.error??'The server is unavailable. Try again.')
  }
  return res.json()
}
