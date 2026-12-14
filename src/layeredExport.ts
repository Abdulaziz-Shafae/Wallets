import {rgb,type Settings} from './model'
import {artworkFrame,canvas,png,type Assets} from './render'

export type LayeredFormat='psd'|'zip'
export type LayeredSize=1600|4000
export type LayeredExportOption={format:LayeredFormat;size:LayeredSize}
const stripRows=128

export function artworkLayers(settings:Settings,assets:Assets,longest:LayeredSize){
  const frame=artworkFrame(settings,assets,longest)
  const {width,height,tileW,tileH,scale,w,h,dx,dy,visible}=frame
  const base=canvas(width,height),paint=canvas(width,height),top=canvas(width,height)
  const baseCtx=base.getContext('2d')!,topCtx=top.getContext('2d')!
  const paintCtx=paint.getContext('2d',{willReadFrequently:true})!
  baseCtx.fillStyle='#fff'
  baseCtx.fillRect(0,0,width,height)
  if(!visible.length)return {base,paint,top}

  const raw=canvas(tileW,tileH),mask=canvas(tileW,tileH),cutout=canvas(tileW,tileH)
  raw.getContext('2d')!.drawImage(assets.baseImage,...assets.rect,0,0,tileW,tileH)
  const maskCtx=mask.getContext('2d')!
  maskCtx.drawImage(assets.maskImage,...assets.rect,0,0,tileW,tileH)

  // The visible leather minus the protected mask defines the holes in the white Base.
  const cutoutCtx=cutout.getContext('2d')!
  cutoutCtx.drawImage(raw,0,0)
  cutoutCtx.globalCompositeOperation='destination-out'
  cutoutCtx.drawImage(mask,0,0)

  // Some masks have a white backdrop. Only retain pixels within the wallet silhouette.
  maskCtx.globalCompositeOperation='destination-in'
  maskCtx.drawImage(raw,0,0)

  const placements=visible.map(wallet=>({
    left:wallet.x*scale+dx*scale,top:wallet.y*scale+dy*scale,color:wallet.color,
  }))
  for(const {left,top:y} of placements){
    const rect=[left,y,w*scale,h*scale] as const
    baseCtx.drawImage(raw,...rect)
    paintCtx.drawImage(cutout,...rect)
    topCtx.drawImage(mask,...rect)
  }
  baseCtx.globalCompositeOperation='destination-out'
  baseCtx.drawImage(paint,0,0)

  // Give every cutout pixel solid paint underneath, including feathered edges.
  // Applying the same feather to both layers would leave translucent seams.
  const bounds=placements.map(({left,top:y,color})=>({
    x0:Math.max(0,Math.floor(left)),x1:Math.min(width,Math.ceil(left+w*scale)),
    y0:Math.max(0,Math.floor(y)),y1:Math.min(height,Math.ceil(y+h*scale)),
    rgba:[...rgb(color),255],
  }))
  // Reuse the knockout canvas as the paint layer. Read pixels in strips to limit
  // temporary allocations when exporting a 4000 px square.
  for(let offset=0;offset<height;offset+=stripRows){
    const end=Math.min(height,offset+stripRows)
    const pigment=paintCtx.getImageData(0,offset,width,end-offset)
    for(const {x0,x1,y0,y1,rgba} of bounds){
      for(let row=Math.max(y0,offset);row<Math.min(y1,end);row++){
        for(let column=x0;column<x1;column++){
          const i=((row-offset)*width+column)*4
          if(pigment.data[i+3])pigment.data.set(rgba,i)
        }
      }
    }
    paintCtx.putImageData(pigment,0,offset)
  }
  return {base,paint,top}
}

export async function layeredArtwork(settings:Settings,assets:Assets,{format,size}:LayeredExportOption):Promise<Blob>{
  const {base,paint,top}=artworkLayers(settings,assets,size)
  const layers=[
    {name:'Paint Colors',filename:'paint-colors.png',canvas:paint},
    {name:'Wallet Base',filename:'wallet-base.png',canvas:base},
    {name:'Top Mask',filename:'top-mask.png',canvas:top},
  ]
  try{
    if(format==='psd'){
      const {writePsd}=await import('ag-psd')
      const {width,height}=base
      const imageData=new ImageData(width,height)
      const composite=canvas(width,Math.min(stripRows,height))
      const ctx=composite.getContext('2d',{willReadFrequently:true})!
      for(let offset=0;offset<height;offset+=stripRows){
        const rows=Math.min(stripRows,height-offset)
        ctx.clearRect(0,0,width,rows)
        for(const layer of layers)ctx.drawImage(layer.canvas,0,offset,width,rows,0,0,width,rows)
        imageData.data.set(ctx.getImageData(0,0,width,rows).data,offset*width*4)
      }
      composite.width=0
      const data=writePsd({width,height,imageData,children:layers},{noBackground:true,trimImageData:false})
      return new Blob([data],{type:'image/vnd.adobe.photoshop'})
    }
    const {zipSync}=await import('fflate')
    const files:Record<string,Uint8Array>={}
    for(const layer of layers){
      const image=await png(layer.canvas)
      layer.canvas.width=0
      files[layer.filename]=new Uint8Array(await image.arrayBuffer())
    }
    return new Blob([zipSync(files,{level:0})],{type:'application/zip'})
  }finally{
    for(const layer of layers)layer.canvas.width=0
  }
}
