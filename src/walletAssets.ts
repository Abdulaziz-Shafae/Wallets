import {useEffect,useState} from 'react'
import {loadAssets,type Assets} from './render'

type Entry={promise:Promise<Assets>;assets?:Assets}
const cache=new Map<string,Entry>()
const keyFor=(base:string,mask:string)=>JSON.stringify([base,mask])

export function prepareWalletAssets(base:string,mask:string){
  if(base.startsWith('blob:')||mask.startsWith('blob:'))return loadAssets(base,mask)
  const key=keyFor(base,mask)
  const existing=cache.get(key)
  if(existing){
    cache.delete(key)
    cache.set(key,existing)
    return existing.promise
  }
  const entry:Entry={promise:loadAssets(base,mask).then(assets=>{
    entry.assets=assets
    return assets
  }).catch(error=>{
    if(cache.get(key)===entry)cache.delete(key)
    throw error
  })}
  cache.set(key,entry)
  if(cache.size>3)cache.delete(cache.keys().next().value!)
  return entry.promise
}

export const clearWalletAssets=()=>cache.clear()

export function useWalletAssets(base:string,mask:string,enabled=true){
  const key=keyFor(base,mask)
  const [loaded,setLoaded]=useState<{key:string;assets?:Assets;error?:unknown}>()
  useEffect(()=>{
    if(!enabled)return
    let live=true
    prepareWalletAssets(base,mask).then(assets=>{if(live)setLoaded({key,assets})})
      .catch(error=>{if(live)setLoaded({key,error})})
    return ()=>{live=false}
  },[base,mask,enabled,key])
  const matching=enabled&&loaded?.key===key?loaded:undefined
  return {assets:enabled?(cache.get(key)?.assets??matching?.assets):undefined,error:matching?.error}
}
