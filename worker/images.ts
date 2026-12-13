import { maxFileBytes,maxImageEdge,maxImagePixels } from '../src/model.ts'
export type ImageInfo={type:string;width:number;height:number}
export function imageInfo(bytes:ArrayBuffer):ImageInfo|null{
  const d=new DataView(bytes)
  if(d.byteLength<24)return null
  const ascii=(i:number,n:number)=>Array.from({length:n},(_,j)=>String.fromCharCode(d.getUint8(i+j))).join('')
  if(d.getBigUint64(0)===0x89504e470d0a1a0an&&d.getUint32(8)===13&&ascii(12,4)==='IHDR'&&d.byteLength>=45&&
    ascii(d.byteLength-8,4)==='IEND'){
    return {type:'image/png',width:d.getUint32(16),height:d.getUint32(20)}
  }
  if(ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP'&&d.getUint32(4,true)+8===d.byteLength){
    const tag=ascii(12,4)
    const u24=(i:number)=>d.getUint8(i)+(d.getUint8(i+1)<<8)+(d.getUint8(i+2)<<16)
    if(tag==='VP8X'&&d.byteLength>=30&&!(d.getUint8(20)&2))
      return {type:'image/webp',width:u24(24)+1,height:u24(27)+1}
    if(tag==='VP8L'&&d.byteLength>=25&&d.getUint8(20)===47){
      const bits=d.getUint32(21,true)
      return {type:'image/webp',width:(bits&0x3fff)+1,height:((bits>>>14)&0x3fff)+1}
    }
    if(tag==='VP8 '&&d.byteLength>=30&&d.getUint8(23)===157&&d.getUint16(24)===0x012a)
      return {type:'image/webp',width:d.getUint16(26,true)&0x3fff,height:d.getUint16(28,true)&0x3fff}
  }
  if(d.getUint16(0)===0xffd8&&d.getUint16(d.byteLength-2)===0xffd9){
    for(let i=2;i+8<d.byteLength;){
      if(d.getUint8(i++)!==255)return null
      while(i+8<d.byteLength&&d.getUint8(i)===255)i++
      const marker=d.getUint8(i++), length=d.getUint16(i)
      if(length<2||i+length>d.byteLength)return null
      if([0xc0,0xc1,0xc2,0xc3].includes(marker)&&length>=8)
        return {type:'image/jpeg',width:d.getUint16(i+5),height:d.getUint16(i+3)}
      if(marker===0xda)return null
      i+=length
    }
  }
  return null
}
export async function validateImage(file:File,kind:string){
  if(file.size>maxFileBytes) return null
  const bytes=await file.arrayBuffer(),info=imageInfo(bytes)
  if(!info||file.type!==info.type||info.width<1||info.height<1)return null
  if(kind==='thumbnail'){
    if(info.type!=='image/png'||info.width>420||info.height>420)return null
  }else if(info.width<16||info.height<16||info.width>maxImageEdge||info.height>maxImageEdge||
    info.width*info.height>maxImagePixels||(kind==='mask'&&info.type==='image/jpeg'))return null
  return {...info,bytes}
}
