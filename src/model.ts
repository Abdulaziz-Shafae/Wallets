export type Stop = { position: number; color: string }
export type Direction = 'horizontal' | 'vertical' | 'diagonal'
export const limits = {
  width: [0.1,300], height: [0.1,300], walletWidth: [0.1,50], walletHeight: [0.1,50],
  columns: [1,20], rows: [1,20], gapX: [0,50], gapY: [0,50],
} as const
export type Measure = keyof typeof limits
export type Settings = Record<Measure,number> & {
  locked: boolean; direction: Direction; stops: Stop[]; numbers: boolean
}
export const defaults: Settings = {
  width:60,height:60,walletWidth:10,walletHeight:7.5,columns:4,rows:4,gapX:5,gapY:5,
  locked:true,direction:'diagonal',numbers:false,
  stops:[{position:0,color:'#F5CF86'},{position:50,color:'#C97528'},{position:100,color:'#49271E'}],
}
export const hexPattern = /^#[0-9a-f]{6}$/i
export const sorted = (stops:Stop[]) => [...stops].sort((a,b)=>a.position-b.position)
export const rgb = (hex:string) => [1,3,5].map(i=> parseInt(hex.slice(i,i+2),16))
export function sample(stops: Stop[], percent:number) {
  const right=stops.findIndex(stop=>stop.position>percent)
  if(right===0) return stops[0].color
  if(right===-1) return stops.at(-1)!.color
  const a=stops[right-1], b=stops[right]
  const t=(percent-a.position)/(b.position-a.position)
  const next=rgb(b.color)
  return '#'+rgb(a.color).map((v,i)=>Math.round(v+(next[i]-v)*t).toString(16).padStart(2,'0')).join('').toUpperCase()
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
    return {number:index+1,row:row+1,column:column+1,x:x+offsetX,y:y+offsetY,color:sample(stops,t*100)}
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
    ['horizontal','vertical','diagonal'].some(d=>d===s.direction)&&Array.isArray(s.stops)&&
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
