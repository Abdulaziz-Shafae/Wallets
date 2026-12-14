import {useLayoutEffect,useRef,useState,type RefObject} from 'react'

const reducedMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches

export function useSceneMotion<T extends string|number>(
  initial:T|(()=>T), {duration,distance,title}:{duration:number;distance:number;title?:RefObject<HTMLHeadingElement|null>},
){
  type Scene={active:T;outgoing:T|null;direction:number;scroll:number}
  const [scene,setScene]=useState<Scene>(()=>({
    active:typeof initial==='function'?initial():initial,outgoing:null,direction:1,scroll:0,
  }))
  const current=useRef(scene)
  const frame=useRef<HTMLDivElement>(null)

  function move(next:T,direction=1,interrupt=false){
    const previous=current.current
    if(next===previous.active||(!interrupt&&previous.outgoing!==null))return false
    const animate=!reducedMotion()&&previous.outgoing===null&&!!frame.current?.animate
    const update={
      active:next,outgoing:animate?previous.active:null,direction,
      scroll:title?0:window.scrollY,
    }
    current.current=update
    setScene(update)
    return true
  }

  useLayoutEffect(()=>{
    const host=frame.current
    if(!host||scene.outgoing===null)return
    const incoming=host.querySelector<HTMLElement>(':scope > [data-scene="active"]')
    const outgoing=host.querySelector<HTMLElement>(':scope > [data-scene="outgoing"]')
    let disposed=false
    const finish=()=>{
      if(disposed||current.current!==scene)return
      const update={...scene,outgoing:null}
      current.current=update
      setScene(update)
    }
    if(!incoming||!outgoing||reducedMotion()){finish();return}

    const offset=distance*scene.direction
    const translate=(x:number,y=0)=>`translate3d(${x}px,${y}px,0)`
    const options:KeyframeAnimationOptions={duration,fill:'both'}
    const drift={...options,easing:'cubic-bezier(.22,.65,.30,1)'}
    const animations=title?[incoming,title.current].flatMap(element=>element?[
      element.animate([
        {transform:translate(offset),opacity:.86},
        {transform:translate(0),opacity:1},
      ],drift),
    ]:[]):[
      outgoing.animate([
        {transform:translate(0,-scene.scroll)},
        {transform:translate(-offset,-scene.scroll)},
      ],drift),
      incoming.animate([
        {transform:translate(offset)},
        {transform:translate(0)},
      ],drift),
      // Transfer the fade at the same instant so two questions never stack visually.
      outgoing.animate([
        {opacity:1},{opacity:.86,offset:.16},{opacity:.24,offset:.47,easing:'steps(1,end)'},{opacity:0,offset:.48},{opacity:0},
      ],options),
      incoming.animate([
        {opacity:0,easing:'steps(1,end)'},{opacity:.24,offset:.48},{opacity:.9,offset:.82},{opacity:1},
      ],options),
    ]
    if(title){
      const from=outgoing.offsetHeight,to=incoming.offsetHeight
      if(from!==to)animations.push(host.animate([{height:from+'px'},{height:to+'px'}],{
        ...options,easing:'cubic-bezier(.35,0,.25,1)',
      }))
    }
    const media=matchMedia('(prefers-reduced-motion: reduce)')
    const onMotionPreference=()=>{if(media.matches)finish()}
    media.addEventListener('change',onMotionPreference)
    void Promise.allSettled(animations.map(animation=>animation.finished)).then(finish)
    return ()=>{
      disposed=true
      media.removeEventListener('change',onMotionPreference)
      animations.forEach(animation=>animation.cancel())
    }
  },[scene,distance,duration,title])

  return {frame,scene,move}
}
