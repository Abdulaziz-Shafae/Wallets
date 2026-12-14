import {useId,useState,type ButtonHTMLAttributes,type ReactNode} from 'react'

const paths={
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  studio:'M4 19V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z M14 4v16',
  plus:'M12 5v14 M5 12h14',
  back:'m12 5-7 7 7 7 M5 12h14',
  forward:'m12 5 7 7-7 7 M19 12H5',
  download:'M12 3v12 m-5-5 5 5 5-5 M4 16v4h16v-4',
  check:'m5 12 4 4L19 6',
  close:'m6 6 12 12 M18 6 6 18',
  more:'M5 12h.01 M12 12h.01 M19 12h.01',
  sun:'M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5 19 19 M5 19l1.5-1.5 M17.5 6.5 19 5 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  moon:'M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z',
  system:'M3 4h18v13H3z M8 21h8 M12 17v4',
  logout:'M10 4H4v16h6 M9 12h12 m-4-4 4 4-4 4',
  link:'m9 15 6-6 M7 17l-1 1a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0 M17 7l1-1a3 3 0 0 1 4 4l-4 4a3 3 0 0 1-4 0',
  unlink:'m7 17-1 1a3 3 0 0 1-4-4l3-3 M17 7l1-1a3 3 0 0 1 4 4l-3 3 M9 4v4 M4 9h4 M15 20v-4 M20 15h-4',
  chevron:'m6 9 6 6 6-6',
} as const

export function Icon({name}:{name:keyof typeof paths}){
  return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name==='more'?3:1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}

export function Button({icon,pending,children,disabled,...props}:ButtonHTMLAttributes<HTMLButtonElement>&{icon?:keyof typeof paths;pending?:boolean}){
  return <button disabled={disabled||pending} aria-busy={pending||undefined} {...props}>
    {pending?<span className="spinner" aria-hidden="true"/>:icon&&<Icon name={icon}/>}
    {children}
  </button>
}

export function afterDialogClose(dialog:HTMLDialogElement,callback:()=>void){
  requestAnimationFrame(()=>{
    const transitions=dialog.getAnimations()
    void Promise.allSettled(transitions.map(transition=>transition.finished)).then(callback)
  })
}

export function Menu({label,icon,children,pending=false,className=''}:{
  label:string;icon:keyof typeof paths;children:ReactNode;pending?:boolean;className?:string
}){
  const id=useId()
  const [open,setOpen]=useState(false)
  return <div className={'menu '+className}>
    <Button className={className==='project-menu'?'icon-button ghost':undefined} icon={icon} pending={pending}
      aria-label={label} aria-expanded={open} aria-controls={id} popoverTarget={id}>
      {className==='project-menu'?null:<>{label}<Icon name="chevron"/></>}
    </Button>
    <div className="menu-panel" id={id} popover="auto" onToggle={e=>setOpen(e.currentTarget.matches(':popover-open'))}
      onClick={e=>{if((e.target as HTMLElement).closest('button:not(:disabled)')&&e.currentTarget.matches(':popover-open'))e.currentTarget.hidePopover()}}>
      {children}
    </div>
  </div>
}
