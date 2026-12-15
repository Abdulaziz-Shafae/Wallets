export type Stop = { position: number; color: string }
export type Direction = 'horizontal' | 'vertical' | 'diagonal'
export type ColorSpace = 'rgb' | 'hsl' | 'oklch'
export type HuePath = 'shorter' | 'longer'
export const limits = {
  width: [0.1,300], height: [0.1,300], walletWidth: [0.1,50], walletHeight: [0.1,50],
  columns: [1,20], rows: [1,20], gapX: [0,50], gapY: [0,50],
} as const
export type Measure = keyof typeof limits
export type Settings = Record<Measure,number> & {
  locked: boolean; direction: Direction; stops: Stop[]; numbers: boolean; colorSpace?: ColorSpace; huePath?: HuePath
}
export const defaults: Settings = {
  width:60,height:60,walletWidth:10,walletHeight:7.5,columns:4,rows:4,gapX:5,gapY:5,
  locked:true,direction:'diagonal',numbers:false,colorSpace:'rgb',huePath:'shorter',
  stops:[{position:0,color:'#F5CF86'},{position:50,color:'#C97528'},{position:100,color:'#49271E'}],
}
export const hexPattern = /^#[0-9a-f]{6}$/i
export const sorted = (stops:Stop[]) => [...stops].sort((a,b)=>a.position-b.position)
export const rgb = (hex:string) => [1,3,5].map(i=> parseInt(hex.slice(i,i+2),16))
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const wrap=(h:number)=>((h%360)+360)%360
const hex=(channels:number[])=>'#'+channels.map(v=>Math.round(clamp(v)*255).toString(16).padStart(2,'0')).join('').toUpperCase()
type Triple=[number,number,number]
function hueMix(a:number,b:number,t:number,path:HuePath){
  let d=b-a
  if(d>180)d-=360
  else if(d< -180)d+=360
  // Identical hues remain identical, even in longer mode.
  if(path==='longer'&&Math.abs(d)>1e-9)d+=d>0?-360:360
  return wrap(a+d*t)
}
function toHsl([r,g,b]:number[]):Triple{
  const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2
  if(!d)return [0,0,l]
  const h=max===r?(g-b)/d:max===g?(b-r)/d+2:(r-g)/d+4
  return [wrap(h*60),d/(1-Math.abs(2*l-1)),l]
}
function fromHsl(h:number,s:number,l:number):number[]{
  const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2
  const v=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x]
  return v.map(n=>n+m)
}
const linear=(v:number)=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4
const gamma=(v:number)=>v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055
function toLch(channels:number[]):Triple{
  const [r,g,b]=channels.map(linear)
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b)
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b)
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b)
  const L=.2104542553*l+.793617785*m-.0040720468*s
  const a=1.9779984951*l-2.428592205*m+.4505937099*s
  const bb=.0259040371*l+.7827717662*m-.808675766*s
  return [L,Math.hypot(a,bb),wrap(Math.atan2(bb,a)*180/Math.PI)]
}
function fromLch(L:number,C:number,h:number):number[]{
  const a=C*Math.cos(h*Math.PI/180),b=C*Math.sin(h*Math.PI/180)
  const l=(L+.3963377774*a+.2158037573*b)**3
  const m=(L-.1055613458*a-.0638541728*b)**3
  const s=(L-.0894841775*a-1.291485548*b)**3
  return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s]
}
function gamutMapped(L:number,C:number,h:number):number[]{
  const inside=(v:number[])=>v.every(n=>n>=-1e-7&&n<=1+1e-7)
  let v=fromLch(L,C,h)
  if(!inside(v)){
    let low=0,high=C
    for(let i=0;i<20;i++){
      const mid=(low+high)/2
      if(inside(fromLch(L,mid,h)))low=mid
      else high=mid
    }
    v=fromLch(L,low,h)
  }
  return v.map(gamma)
}
function interpolate(a:string,b:string,t:number,space:ColorSpace,path:HuePath){
  if(t<=0)return a
  if(t>=1)return b
  const x=rgb(a).map(v=>v/255),y=rgb(b).map(v=>v/255)
  if(space==='hsl'){
    let [h1,s1,l1]=toHsl(x),[h2,s2,l2]=toHsl(y)
    if(!s1)h1=h2
    if(!s2)h2=h1
    return hex(fromHsl(hueMix(h1,h2,t,path),mix(s1,s2,t),mix(l1,l2,t)))
  }
  if(space==='oklch'){
    let [l1,c1,h1]=toLch(x),[l2,c2,h2]=toLch(y)
    if(c1<1e-6){c1=0;h1=h2}
    if(c2<1e-6){c2=0;h2=h1}
    return hex(gamutMapped(mix(l1,l2,t),mix(c1,c2,t),hueMix(h1,h2,t,path)))
  }
  // Preserve the original sRGB rounding behavior.
  const next=rgb(b)
  return '#'+rgb(a).map((v,i)=>Math.round(v+(next[i]-v)*t).toString(16).padStart(2,'0')).join('').toUpperCase()
}
export function sample(stops: Stop[], percent:number,space:ColorSpace='rgb',path:HuePath='shorter') {
  const right=stops.findIndex(stop=>stop.position>percent)
  if(right===0) return stops[0].color
  if(right===-1) return stops.at(-1)!.color
  const a=stops[right-1], b=stops[right]
  const t=(percent-a.position)/(b.position-a.position)
  return interpolate(a.color,b.color,t,space,path)
}
export function layout(s:Settings) {
  const stepX=s.walletWidth+s.gapX, stepY=s.walletHeight+s.gapY
  const spanX=(s.columns-1)*stepX, spanY=(s.rows-1)*stepY
  const width=+(spanX+s.walletWidth).toFixed(8), height=+(spanY+s.walletHeight).toFixed(8)
  const x=(s.width-width)/2, y=(s.height-height)/2
  const dx=s.direction==='vertical'?0:spanX, dy=s.direction==='horizontal'?0:spanY
  const distance=dx*dx+dy*dy
  const stops=sorted(s.stops)
  const wallets=Array.from({length:s.rows*s.columns},(_,index)=>{
    const row=Math.floor(index/s.columns), column=index%s.columns
    const offsetX=column*stepX, offsetY=row*stepY
    const t=distance?(offsetX*dx+offsetY*dy)/distance:0
    return {number:index+1,row:row+1,column:column+1,x:x+offsetX,y:y+offsetY,color:sample(stops,t*100,s.colorSpace,s.huePath)}
  })
  return {width,height,x,y,wallets}
}
export function measure(s:Settings,key:Measure,value:number):Settings {
  const [min,max]=limits[key]
  const n=Math.max(min,Math.min(max,key==='rows'||key==='columns'?Math.round(value):value))
  return {...s,[key]:n,...(s.locked && (key==='gapX'||key==='gapY')?{gapX:n,gapY:n}:{})}
}
export function reverse(stops:Stop[]) {return sorted(stops).reverse().map(s=>({...s,position:100-s.position}))}
function record(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'}
export function validSettings(s:unknown):s is Settings {
  if(!record(s)) return false
  return (Object.keys(limits) as Measure[]).every(key=>{
    const n=s[key], [min,max]=limits[key]
    return typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max&&
      ((key!=='rows'&&key!=='columns')||Number.isInteger(n))
  })&&typeof s.locked==='boolean'&&(!s.locked||s.gapX===s.gapY)&&typeof s.numbers==='boolean'&&
    ['horizontal','vertical','diagonal'].some(d=>d===s.direction)&&
    (s.colorSpace===undefined||['rgb','hsl','oklch'].some(v=>v===s.colorSpace))&&
    (s.huePath===undefined||['shorter','longer'].some(v=>v===s.huePath))&&Array.isArray(s.stops)&&
    s.stops.length>=2&&s.stops.length<=10&&s.stops.every(p=>record(p)&&typeof p.position==='number'&&
      Number.isFinite(p.position)&&p.position>=0&&p.position<=100&&typeof p.color==='string'&&hexPattern.test(p.color))
}
export type Project = {
  id:string; name:string; created:string; updated:string; settings:Settings;
  base:string|null; mask:string|null; thumbnail:string; wallet_id?:string|null
}
export type WalletType = {
  id:string; name:string; base:string|null; mask:string|null; width:number; height:number;
  created:string|null; updated:string|null; used:boolean
}
export const originalWallet:WalletType={
  id:'original',name:'Original wallet',base:null,mask:null,width:defaults.walletWidth,height:defaults.walletHeight,
  created:null,updated:null,used:false,
}
export const maxFileBytes=10*1024*1024
export const maxImageEdge=6000
export const maxImagePixels=16_000_000
