import { layout, rgb, type Settings } from './model'
export function canvas(width:number,height:number) {
  const el=document.createElement('canvas')
  el.width=width
  el.height=height
  return el
}
const context=(el:HTMLCanvasElement)=>el.getContext('2d')!
function pixels(image:HTMLImageElement) {
  const ctx=canvas(image.naturalWidth,image.naturalHeight).getContext('2d',{willReadFrequently:true})!
  ctx.drawImage(image,0,0)
  return ctx.getImageData(0,0,image.naturalWidth,image.naturalHeight)
}
const decode=async (url:string)=>{
  const img=new Image()
  img.src=url
  await img.decode()
  return img
}
export type Assets=Awaited<ReturnType<typeof loadAssets>>
export async function loadAssets(base:string,mask:string,requirePaintableLeather=false) {
  const [baseImage,maskImage]=await Promise.all([decode(base),decode(mask)])
  const original=pixels(baseImage), protectedPixels=pixels(maskImage)
  let x0=original.width,y0=original.height,x1=-1,y1=-1,open=false
  if(original.width!==protectedPixels.width||original.height!==protectedPixels.height)
    throw Error('Base and Top mask need identical pixel dimensions to align.')
  for(let y=0;y<original.height;y++) for(let x=0;x<original.width;x++) {
    const p=(y*original.width+x)*4
    if(original.data[p+3]<8) continue
    x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)
    if(protectedPixels.data[p+3]<240&&(!requirePaintableLeather||original.data[p+3]>=240)) open=true
  }
  if(x1<0) throw Error('The Base image is fully transparent.')
  if(!open) throw Error('The Top mask needs transparency over the paintable leather.')
  return {baseImage,maskImage,rect:[x0,y0,x1-x0+1,y1-y0+1] as const,cache:new Map<string,TileData>()}
}
type TileData={tiles:Map<string,HTMLCanvasElement>;raw:HTMLCanvasElement;top:HTMLCanvasElement;original:ImageData;luminance:Float32Array;mean:number}
function walletTiles(assets:Assets,width:number,height:number) {
  const key=width+'×'+height
  const cached=assets.cache.get(key)
  if(cached)return cached
  if(assets.cache.size>=3) assets.cache.delete(assets.cache.keys().next().value!)
  const {baseImage,maskImage,rect}=assets
  const raw=canvas(width,height), base=context(raw)
  base.drawImage(baseImage,...rect,0,0,width,height)
  const original=base.getImageData(0,0,width,height)
  const top=canvas(width,height), mask=context(top)
  mask.drawImage(maskImage,...rect,0,0,width,height)
  const maskPixels=mask.getImageData(0,0,width,height)
  let mean=0,count=0
  const luminance=new Float32Array(width*height)
  for(let i=0;i<luminance.length;i++) {
    const p=i*4
    const light=.2126*original.data[p]+.7152*original.data[p+1]+.0722*original.data[p+2]
    luminance[i]=light
    if(original.data[p+3]>240&&maskPixels.data[p+3]<32){mean+=light;count++}
  }
  mean=count?mean/count:45
  const tiles=new Map<string,HTMLCanvasElement>()
  const data={tiles,raw,top,original,luminance,mean}
  assets.cache.set(key,data)
  return data
}
export function artworkFrame(s:Settings,assets:Assets,longest:number){
  const scale=longest/Math.max(s.width,s.height)
  const ratio=assets.rect[2]/assets.rect[3]
  const w=Math.min(s.walletWidth,s.walletHeight*ratio), h=w/ratio
  const dx=(s.walletWidth-w)/2,dy=(s.walletHeight-h)/2
  const tileW=Math.max(1,Math.min(assets.rect[2],Math.ceil(w*scale)))
  const tileH=Math.max(1,Math.min(assets.rect[3],Math.ceil(h*scale)))
  const grid=layout(s).wallets
  const visible=grid.filter(p=>p.x+s.walletWidth>0&&p.y+s.walletHeight>0&&p.x<s.width&&p.y<s.height)
  return {scale,w,h,dx,dy,tileW,tileH,visible,
    width:Math.max(1,Math.round(s.width*scale)),height:Math.max(1,Math.round(s.height*scale))}
}
export function drawArtwork(el:HTMLCanvasElement,s:Settings,assets:Assets,longest:number,selected=0,decorations=false) {
  const {scale,w,h,dx,dy,tileW,tileH,visible,width,height}=artworkFrame(s,assets,longest)
  el.width=width
  el.height=height
  const ctx=context(el)
  ctx.fillStyle='#fff';ctx.fillRect(0,0,el.width,el.height)
  const data=walletTiles(assets,tileW,tileH)
  const {tiles}=data
  const memoryLimit=Math.max(1,Math.floor(36_000_000/(tileW*tileH)))
  for(const p of visible) {
    let tile=tiles.get(p.color)
    if(!tile) {
      tile=makeTile(tileW,tileH,data,p.color)
      if(tiles.size>=memoryLimit) tiles.delete(tiles.keys().next().value!)
      tiles.set(p.color,tile)
    }
    const x=p.x*scale,y=p.y*scale
    ctx.drawImage(tile,x+dx*scale,y+dy*scale,w*scale,h*scale)
    if(decorations&&selected===p.number){
      ctx.strokeStyle='#ad5729';ctx.lineWidth=Math.max(2,longest/480)
      ctx.strokeRect(x+dx*scale-2,y+dy*scale-2,w*scale+4,h*scale+4)
    }
    if(decorations&&s.numbers){
      const font=Math.max(9,Math.min(20,h*scale*.25))
      ctx.font='600 '+font+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle'
      ctx.fillStyle='#171715';ctx.fillRect(x+s.walletWidth*scale/2-font*.85,y+s.walletHeight*scale/2-font*.65,font*1.7,font*1.3)
      ctx.fillStyle='#fff';ctx.fillText(String(p.number),x+s.walletWidth*scale/2,y+s.walletHeight*scale/2)
    }
  }
}
function makeTile(width:number,height:number,data:TileData,color:string) {
  const paint=canvas(width,height), ctx=context(paint)
  ctx.drawImage(data.raw,0,0)
  const colored=ctx.createImageData(width,height)
  const target=rgb(color)
  const strength=.45+.5*Math.max(...target)/255
  for(let i=0;i<data.luminance.length;i++){
    const p=i*4, light=(data.luminance[i]-data.mean)*strength
    for(let channel=0;channel<3;channel++) colored.data[p+channel]=target[channel]+light
    colored.data[p+3]=data.original.data[p+3]===0?0:255
  }
  const pigment=canvas(width,height)
  context(pigment).putImageData(colored,0,0)
  ctx.globalCompositeOperation='source-atop'
  ctx.drawImage(pigment,0,0)
  // Source-atop also clips the mask's opaque backdrop to the Base silhouette.
  ctx.drawImage(data.top,0,0)
  return paint
}
export function colorChart(s:Settings) {
  const el=canvas(128*s.columns,96*s.rows),ctx=context(el)
  ctx.fillStyle='white';ctx.fillRect(0,0,el.width,el.height)
  ctx.font='14px system-ui';ctx.textBaseline='middle'
  for(const w of layout(s).wallets){
    const x=(w.column-1)*128+12,y=(w.row-1)*96+10
    ctx.fillStyle=w.color;ctx.fillRect(x,y,104,53)
    ctx.fillStyle='#191917';ctx.fillText(w.number+'  '+w.color,x,y+70)
  }
  return el
}
export function png(el:HTMLCanvasElement):Promise<Blob> {
  return new Promise((resolve,reject)=>el.toBlob(blob=>blob?resolve(blob):reject(Error('PNG export failed.')),'image/png'))
}
export function download(blob:Blob,name:string) {
  const url=URL.createObjectURL(blob), a=document.createElement('a')
  a.href=url;a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
