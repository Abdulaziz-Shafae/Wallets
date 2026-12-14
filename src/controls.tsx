import {useEffect,useState} from 'react'

export function NumberField({label,value,min,max,step=.1,onChange}:{label:string;value:number;min:number;max:number;step?:number;onChange:(value:number)=>void}){
  const [draft,setDraft]=useState(String(value))
  useEffect(()=>setDraft(String(value)),[value])
  return <label className="field"><span>{label}</span><input type="number" min={min} max={max} step={step} value={draft}
    onChange={e=>{const text=e.target.value;setDraft(text);const n=Number(text);if(text&&n>=min&&n<=max)onChange(n)}}
    onBlur={()=>{if(draft.trim()&&Number.isFinite(Number(draft)))onChange(Number(draft));setDraft(String(Math.max(min,Math.min(max,draft.trim()?Number(draft)||0:value))))}}/></label>
}
