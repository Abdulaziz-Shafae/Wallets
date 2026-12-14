import { limits,maxFileBytes,validSettings,type Project,type WalletType } from '../src/model'
import { validateImage } from './images'

interface Env {
  DB:D1Database; ASSETS:R2Bucket; OWNER_PASSWORD:string; SESSION_SECRET:string; LOCAL_HTTP?:string
}
type Row=Omit<Project,'settings'>&{settings:string}
type Reference={id:string;width:number;height:number}
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
const json=(body:unknown,status=200,extra:Record<string,string>={})=>Response.json(body,{status,headers:{...headers,...extra}})
const fail=(error:string,status=400)=>json({error},status)
const asProject=(row:Row):Project=>({...row,settings:JSON.parse(row.settings)})
const identifier=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const enc=new TextEncoder()
const lifetime=30*86400
const bufferLimit=2*maxFileBytes+2*1024*1024
const validName=(name:unknown):name is string=>typeof name==='string'&&name.trim().length>0&&name.trim().length<=100
const now=()=>Math.floor(Date.now()/1000)
const cookieName=(env:Env)=>env.LOCAL_HTTP==='1'?'wallet_session':'__Host-wallet_session'
function cookie(env:Env,value:string,age:number){
  return cookieName(env)+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(env.LOCAL_HTTP==='1'?'':'; Secure')
}
async function hmac(secret:string,value:string){
  const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(value)))
}
function equal(a:Uint8Array,b:Uint8Array){
  let difference=a.length^b.length
  for(let i=0;i<a.length;i++)difference|=a[i]^(b[i]??0)
  return difference===0
}
const hex=(data:Uint8Array)=>Array.from(data,n=>n.toString(16).padStart(2,'0')).join('')
async function session(request:Request,env:Env){
  const value=request.headers.get('Cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName(env)+'='))?.split('=')[1]
  if(!value)return null
  const [id,signature]=value.split('.')
  if(!identifier.test(id)||!signature||!equal(enc.encode(hex(await hmac(env.SESSION_SECRET,id))),enc.encode(signature)))return null
  return env.DB.prepare('SELECT id FROM sessions WHERE id=? AND expires>?').bind(id,now()).first<{id:string}>()
}
async function body(request:Request,limit:number){
  if(!request.body||Number(request.headers.get('Content-Length'))>limit)throw new InputError('Request is too large or empty.',413)
  const reader=request.body.getReader()
  const chunks:Uint8Array[]=[]
  let size=0
  while(true){
    const part=await reader.read()
    if(part.done)break
    size+=part.value.byteLength
    if(size>limit){await reader.cancel();throw new InputError('Request is too large.',413)}
    chunks.push(part.value)
  }
  const bytes=new Uint8Array(size)
  let offset=0
  for(const part of chunks){bytes.set(part,offset);offset+=part.byteLength}
  return new Response(bytes,{headers:{'Content-Type':request.headers.get('Content-Type')??''}})
}
class InputError extends Error{
  constructor(message:string,readonly status=400){super(message)}
}
async function parseJSON(request:Request){
  const content=await body(request,4096)
  try{return await content.json() as Record<string,unknown>|null}catch{throw new InputError('Invalid JSON.')}
}
async function parseForm(request:Request){
  const response=await body(request,bufferLimit)
  try{return await response.formData()}catch{throw new InputError('Invalid upload form.')}
}
async function library(request:Request,env:Env,id?:string){
  const db=env.DB
  if(!id&&request.method==='GET'){
    const {results}=await db.prepare(`SELECT w.*, EXISTS
      (SELECT 1 FROM projects p WHERE p.wallet_id=w.id) AS used
      FROM wallet_types w ORDER BY w.name COLLATE NOCASE, w.id`).all<WalletType>()
    return json(results.map(wallet=>({...wallet,used:!!wallet.used})))
  }
  if(!id&&request.method==='POST'){
    const form=await parseForm(request)
    const name=form.get('name'), rawWidth=form.get('width'), rawHeight=form.get('height')
    const width=Number(rawWidth),height=Number(rawHeight)
    if(!validName(name)||typeof rawWidth!=='string'||typeof rawHeight!=='string'||
      !Number.isFinite(width)||!Number.isFinite(height)||
      width<limits.walletWidth[0]||width>limits.walletWidth[1]||height<limits.walletHeight[0]||height>limits.walletHeight[1])
      return fail('Enter a wallet name and valid physical dimensions.')
    const baseFile=form.get('base'),maskFile=form.get('mask')
    if(!(baseFile instanceof File)||!(maskFile instanceof File))return fail('Choose a Base image and Top mask.')
    const [base,mask]=await Promise.all([validateImage(baseFile,'base'),validateImage(maskFile,'mask')])
    if(!base||!mask)return fail('Invalid Base image or Top mask.')
    if(base.width!==mask.width||base.height!==mask.height)return fail('The Base and Top mask need identical pixel dimensions.')
    const images=await Promise.all([base,mask].map(async image=>{
      const digest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',image.bytes)))
      const key=[digest.slice(0,8),digest.slice(8,12),digest.slice(12,16),digest.slice(16,20),digest.slice(20,32)].join('-')
      if(!(await env.ASSETS.head(key)))await env.ASSETS.put(key,image.bytes,{httpMetadata:{contentType:image.type}})
      return {key,...image}
    }))
    const date=new Date().toISOString()
    const wallet={id:crypto.randomUUID(),name:name.trim(),base:images[0].key,mask:images[1].key,width,height,created:date,updated:date,used:false}
    await db.batch([
      ...images.map(image=>db.prepare('INSERT OR IGNORE INTO assets (id,width,height) VALUES (?,?,?)').bind(image.key,image.width,image.height)),
      db.prepare('INSERT INTO wallet_types (id,name,base,mask,width,height,created,updated) VALUES (?,?,?,?,?,?,?,?)')
        .bind(wallet.id,wallet.name,wallet.base,wallet.mask,width,height,date,date),
    ])
    return json(wallet,201)
  }
  if(id&&request.method==='PATCH'){
    const name=(await parseJSON(request))?.name
    if(!validName(name))return fail('Enter a wallet name of up to 100 characters.')
    const row=await db.prepare('UPDATE wallet_types SET name=?,updated=? WHERE id=? RETURNING *')
      .bind(name.trim(),new Date().toISOString(),id).first<WalletType>()
    return row?json(row):fail('Wallet not found.',404)
  }
  if(id&&request.method==='DELETE'){
    const deleted=await db.prepare(`DELETE FROM wallet_types WHERE id=? AND NOT EXISTS
      (SELECT 1 FROM projects WHERE wallet_id=wallet_types.id) RETURNING id`).bind(id).first()
    if(deleted)return json({ok:true})
    return await db.prepare('SELECT 1 FROM wallet_types WHERE id=?').bind(id).first()
      ?fail('This wallet is used by a saved project.',409):fail('Wallet not found.',404)
  }
  return fail('Not found.',404)
}
async function login(request:Request,env:Env){
  const input=await parseJSON(request)
  const password=input?.password
  if(typeof password!=='string'||password.length>1024)return fail('Enter the owner password.')
  const addr=request.headers.get('CF-Connecting-IP')??'local'
  const window=Math.floor(now()/900)
  // The upsert increments atomically across all Worker instances.
  const attempts=await env.DB.batch<{count:number}>([
    env.DB.prepare('DELETE FROM login_attempts WHERE window < ?').bind(window),
    env.DB.prepare(`INSERT INTO login_attempts(address,window,count) VALUES(?,?,1) ON CONFLICT(address)
      DO UPDATE SET count=count+1 RETURNING count`).bind(addr,window),
  ])
  if(Number(attempts[1].results[0]?.count)>10)return fail('Too many attempts. Try again in 15 minutes.',429)
  const [submitted,expected]=await Promise.all([hmac(env.SESSION_SECRET,password),hmac(env.SESSION_SECRET,env.OWNER_PASSWORD)])
  if(!equal(submitted,expected))return fail('Incorrect password.',401)
  const id=crypto.randomUUID()
  await env.DB.batch([
    env.DB.prepare('DELETE FROM login_attempts WHERE address=?').bind(addr),
    env.DB.prepare('DELETE FROM sessions WHERE expires<=?').bind(now()),
    env.DB.prepare('INSERT INTO sessions(id,expires) VALUES(?,?)').bind(id,now()+lifetime),
  ])
  return json({ok:true},200,{'Set-Cookie':cookie(env,id+'.'+hex(await hmac(env.SESSION_SECRET,id)),lifetime)})
}
async function save(request:Request,env:Env,id:string|null){
  const form=await parseForm(request)
  const name=form.get('name'), config=form.get('settings')
  let settings:unknown
  try{settings=typeof config==='string'?JSON.parse(config):null}catch{throw new InputError('Invalid settings.')}
  if(!validName(name)||!validSettings(settings))throw new InputError('Invalid project name or settings.')
  const walletId=form.get('walletId')
  let preset:WalletType|null=null
  if(walletId!==null){
    if(typeof walletId!=='string'||!identifier.test(walletId)||form.has('base')||form.has('mask'))
      throw new InputError('Invalid wallet selection.')
    preset=await env.DB.prepare('SELECT * FROM wallet_types WHERE id=?').bind(walletId).first<WalletType>()
    if(!preset)throw new InputError('This wallet is no longer in the library.',409)
  }
  const pending:{ref:Reference;type:string;bytes:ArrayBuffer}[]=[]
  async function image(field:string):Promise<Reference|null>{
    const value=field==='base'&&preset?preset.base:field==='mask'&&preset?preset.mask:form.get(field)
    if(value===null&&field!=='thumbnail')return null
    if(typeof value==='string'&&field!=='thumbnail'&&identifier.test(value)){
      const found=await env.DB.prepare('SELECT id,width,height FROM assets WHERE id=?').bind(value).first<Reference>()
      if(found)return found
    }
    if(value instanceof File){
      const info=await validateImage(value,field)
      if(info){
        const ref={id:crypto.randomUUID(),width:info.width,height:info.height}
        pending.push({ref,type:info.type,bytes:info.bytes})
        return ref
      }
    }
    throw new InputError('Invalid '+field+' image.')
  }
  const [base,mask,thumb]=await Promise.all([image('base'),image('mask'),image('thumbnail')])
  if((base?.width??800)!==(mask?.width??800)||(base?.height??800)!==(mask?.height??800))
    throw new InputError('The Base and Top mask need identical pixel dimensions.')
  const projectId=id??crypto.randomUUID(),updated=new Date().toISOString()
  const uploaded:string[]=[]
  try{
    for(const item of pending){
      await env.ASSETS.put(item.ref.id,item.bytes,{httpMetadata:{contentType:item.type}})
      uploaded.push(item.ref.id)
    }
    const writes=pending.map(({ref})=>env.DB.prepare('INSERT INTO assets VALUES(?,?,?)').bind(ref.id,ref.width,ref.height))
    const values=[name.trim(),JSON.stringify(settings),base?.id??null,mask?.id??null,thumb!.id,preset?.id??null]
    writes.push(id?env.DB.prepare('UPDATE projects SET name=?,settings=?,base=?,mask=?,thumbnail=?,wallet_id=?,updated=? WHERE id=? RETURNING *').bind(...values,updated,id):
      env.DB.prepare('INSERT INTO projects (name,settings,base,mask,thumbnail,wallet_id,id,created,updated) VALUES (?,?,?,?,?,?,?,?,?) RETURNING *').bind(...values,projectId,updated,updated))
    const result=await env.DB.batch<Row>(writes)
    const row=result.at(-1)?.results[0]
    return row?json(asProject(row),id?200:201):fail('Project not found.',404)
  }catch(error){
    await Promise.allSettled(uploaded.map(key=>env.ASSETS.delete(key)))
    throw error
  }
}
async function handle(request:Request,env:Env){
  const url=new URL(request.url),method=request.method
  if(!env.OWNER_PASSWORD||!env.SESSION_SECRET||env.SESSION_SECRET.length<32)
    return fail('Set the owner password and session secret on the API Worker.',503)
  if(method!=='GET'&&method!=='HEAD'){
    const origin=request.headers.get('Origin')
    if((origin&&origin!==url.origin)||(!origin&&request.headers.get('Sec-Fetch-Site')==='cross-site'))return fail('Request origin is not allowed.',403)
  }
  if(url.pathname==='/api/login'&&method==='POST')return login(request,env)
  const owner=await session(request,env)
  if(!owner)return fail('Sign in required.',401)
  if(url.pathname==='/api/session'&&method==='GET')return json({ok:true})
  if(url.pathname==='/api/logout'&&method==='POST'){
    await env.DB.prepare('DELETE FROM sessions WHERE id=?').bind(owner.id).run()
    return json({ok:true},200,{'Set-Cookie':cookie(env,'',0)})
  }
  if(url.pathname==='/api/projects'){
    if(method==='GET'){
      const result=await env.DB.prepare('SELECT * FROM projects ORDER BY updated DESC, id DESC').all<Row>()
      return json(result.results.map(asProject))
    }
    if(method==='POST')return save(request,env,null)
  }
  if(url.pathname==='/api/wallets')return library(request,env)
  const [,api,collection,id,action,extra]=url.pathname.split('/')
  if(api!=='api'||!id||!identifier.test(id)||extra)return fail('Not found.',404)
  if(collection==='wallets'&&!action)return library(request,env,id)
  if(collection==='images'&&method==='GET'&&!action){
    const live=await env.DB.prepare(`SELECT 1 FROM projects WHERE base=? OR mask=? OR thumbnail=?
      UNION ALL SELECT 1 FROM wallet_types WHERE base=? OR mask=? LIMIT 1`).bind(id,id,id,id,id).first()
    if(!live)return fail('Image not found.',404)
    const obj=await env.ASSETS.get(id)
    if(!obj)return fail('Image not found.',404)
    return new Response(obj.body,{headers:{...headers,'Content-Type':obj.httpMetadata?.contentType??'application/octet-stream'}})
  }
  if(collection!=='projects')return fail('Not found.',404)
  const row=await env.DB.prepare('SELECT * FROM projects WHERE id=?').bind(id).first<Row>()
  if(!row)return fail('Project not found.',404)
  if(action==='duplicate'&&method==='POST'){
    const date=new Date().toISOString()
    const copy=await env.DB.prepare(`INSERT INTO projects (id,name,created,updated,settings,base,mask,thumbnail,wallet_id)
      SELECT ?,substr(name,1,93)||' (copy)',?,?,settings,base,mask,thumbnail,wallet_id FROM projects WHERE id=? RETURNING *`)
      .bind(crypto.randomUUID(),date,date,id).first<Row>()
    return copy?json(asProject(copy),201):fail('Project not found.',404)
  }
  if(action)return fail('Not found.',404)
  if(method==='GET')return json(asProject(row))
  if(method==='PUT')return save(request,env,id)
  if(method==='PATCH'){
    const input=await parseJSON(request)
    if(!validName(input?.name))return fail('Enter a project name of up to 100 characters.')
    const next=await env.DB.prepare('UPDATE projects SET name=?,updated=? WHERE id=? RETURNING *').bind(input.name.trim(),new Date().toISOString(),id).first<Row>()
    return next?json(asProject(next)):fail('Project not found.',404)
  }
  if(method==='DELETE'){
    await env.DB.prepare('DELETE FROM projects WHERE id=?').bind(id).run()
    return json({ok:true})
  }
  return fail('Not found.',404)
}
export default {
  async fetch(request:Request,env:Env){
    try{return await handle(request,env)}catch(error){
      if(error instanceof InputError)return fail(error.message,error.status)
      console.error(JSON.stringify({event:'wallet_api_error',name:error instanceof Error?error.name:'Unknown'}))
      return fail('The API could not complete the request.',500)
    }
  },
} satisfies ExportedHandler<Env>
