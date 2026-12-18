import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {defaults,hexPattern,layout,limits,measure,originalWallet,reverse,rgb,sample,sorted,type Measure,type Project,type Settings,type Stop,type WalletType} from './model'
import {canvas,colorChart,download,drawArtwork,png} from './render'
import {api} from './api'
import {NumberField} from './controls'
import {baseDefault,checkUpload,errorText,imageUrl,maskDefault,WalletDialog} from './wallets'
import {ProjectWizard} from './wizard'
import type {LayeredExportOption} from './layeredExport'
import {afterDialogClose,Button,Icon,Menu} from './ui'
import {useSceneMotion} from './motion'
import {clearWalletAssets,prepareWalletAssets,useWalletAssets} from './walletAssets'
import {readRoute,routeHref,type Page} from './routes'
import './style.css'

const titleCase=(text:string)=>text.charAt(0).toUpperCase()+text.slice(1)
const brandMark=<img className="brand-icon" src="/favicon.svg?v=2" width={27} height={27} alt=""/>
type Theme='light'|'dark'|'system'
type DialogRequest={title:string;action:string;name?:string;resolve:(value:string|null)=>void}

function ThemeSwitcher({theme,onChange}:{theme:Theme;onChange:(theme:Theme)=>void}){
  return <label className="theme-switcher" title={titleCase(theme)+' theme'}>
    <Icon name={theme==='light'?'sun':theme==='dark'?'moon':'system'}/>
    <span>{titleCase(theme)}</span><Icon name="chevron"/>
    <select aria-label="Theme" value={theme} onChange={e=>onChange(e.target.value as Theme)}>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
      <option value="system">System</option>
    </select>
  </label>
}

function ProjectDialog({request,onClose}:{request:DialogRequest;onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const name=useRef<HTMLInputElement>(null)
  useEffect(()=>{dialog.current?.showModal()},[])
  return <dialog ref={dialog} aria-labelledby="project-dialog-title" onClose={e=>{
    const result=e.currentTarget.returnValue==='confirm'?(name.current?.value.trim()??'confirmed'):null
    afterDialogClose(e.currentTarget,()=>{request.resolve(result);onClose()})
  }}>
    <form method="dialog">
      <h2 id="project-dialog-title">{request.title}</h2>
      {request.name!==undefined&&<label className="field">Project name<input ref={name} defaultValue={request.name} maxLength={100} required autoFocus/></label>}
      <div className="actions">
        <button type="button" onClick={()=>dialog.current?.close()} autoFocus={request.name===undefined}>Cancel</button>
        <button className={['Delete','Discard'].includes(request.action)?'destructive':'primary'} value="confirm">{request.action}</button>
      </div>
    </form>
  </dialog>
}
function HexField({color,onChange}:{color:string;onChange:(color:string)=>void}){
  const [draft,setDraft]=useState(color)
  useEffect(()=>setDraft(color),[color])
  return <input className="hex" aria-label="HEX color" value={draft} maxLength={7} onBlur={()=>setDraft(color)}
    onChange={e=>{setDraft(e.target.value);if(hexPattern.test(e.target.value))onChange(e.target.value.toUpperCase())}}/>
}
function GradientEditor({settings,onChange}:{settings:Settings;onChange:(patch:Partial<Settings>)=>void}){
  const bar=useRef<HTMLDivElement>(null)
  const stops=settings.stops
  const set=(i:number,patch:Partial<Stop>)=>onChange({stops:stops.map((s,j)=>i===j?{...s,...patch}:s)})
  const ordered=sorted(stops)
  const space=settings.colorSpace??'rgb',path=settings.huePath??'shorter'
  const positions=new Set(ordered.map(stop=>stop.position))
  const samples=[...ordered]
  for(let position=0;position<=100;position++){
    if(!positions.has(position))samples.push({position,color:sample(ordered,position,space,path)})
  }
  return <section><h2>Gradient</h2><div className="gradient-method">
    <div className="field"><span id="color-mixing-label">Color mixing</span>
      <div className="direction" role="group" aria-labelledby="color-mixing-label">
        {(['rgb','hsl','oklch'] as const).map(mode=><button type="button" key={mode} aria-pressed={space===mode}
          title={{rgb:'RGB — Direct',hsl:'HSL — Hue wheel',oklch:'OKLCH — Perceptual'}[mode]}
          onClick={()=>onChange({colorSpace:mode})}>{mode.toUpperCase()}</button>)}
      </div>
    </div>
    {space!=='rgb'&&<div className="field"><span id="hue-path-label">Hue path</span>
      <div className="direction direction--two" role="group" aria-labelledby="hue-path-label">
        {(['shorter','longer'] as const).map(option=><button type="button" key={option} aria-pressed={path===option}
          onClick={()=>onChange({huePath:option})}>{titleCase(option)} path</button>)}
      </div>
    </div>}
  </div><div className="direction" aria-label="Gradient direction">
    {(['horizontal','vertical','diagonal'] as const).map(d=><button type="button" key={d} aria-pressed={settings.direction===d} onClick={()=>onChange({direction:d})}>{titleCase(d)}</button>)}
  </div><div className="gradient" ref={bar} style={{background:'linear-gradient(90deg, '+sorted(samples).map(stop=>stop.color+' '+stop.position+'%').join(',')+')'}}>
    {stops.map((stop,i)=><button type="button" role="slider" aria-valuemin={0} aria-valuemax={100} aria-valuenow={stop.position} className="stop-marker" key={i} aria-label={'Color stop '+(i+1)+' position'} style={{left:stop.position+'%',background:stop.color}}
      onKeyDown={e=>{
        const positions:Record<string,number>={ArrowLeft:stop.position-1,ArrowDown:stop.position-1,ArrowRight:stop.position+1,ArrowUp:stop.position+1,Home:0,End:100}
        if(Object.hasOwn(positions,e.key)){
          e.preventDefault()
          set(i,{position:Math.max(0,Math.min(100,positions[e.key]))})
        }
      }}
      onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId)||!bar.current)return
        const r=bar.current.getBoundingClientRect()
        set(i,{position:Math.round(Math.min(100,Math.max(0,(e.clientX-r.left)/r.width*100)))})
      }}/>)}
  </div>
  <div className="stop-list">{stops.map((stop,i)=><div className="stop" key={i}>
    <input type="color" aria-label={'Color stop '+(i+1)} value={stop.color} onChange={e=>set(i,{color:e.target.value.toUpperCase()})}/>
    <HexField color={stop.color} onChange={color=>set(i,{color})}/>
    <NumberField label="Position (%)" min={0} max={100} value={stop.position} onChange={position=>set(i,{position})}/>
    <Button className="ghost icon-button" icon="close" title="Remove stop" aria-label={'Remove stop '+(i+1)} disabled={stops.length<=2} onClick={()=>onChange({stops:stops.filter((_,j)=>i!==j)})}/>
  </div>)}</div><div className="actions">
    <Button icon="plus" disabled={stops.length>=10} onClick={()=>{
      const points=[0,...ordered.map(s=>s.position),100]
      let index=1
      for(let j=2;j<points.length;j++) if(points[j]-points[j-1]>points[index]-points[index-1])index=j
      const position=(points[index]+points[index-1])/2
      onChange({stops:[...stops,{position,color:sample(ordered,position,space,path)}]})
    }}>Add stop</Button><button onClick={()=>onChange({stops:reverse(stops)})}>Reverse</button>
  </div></section>
}

function App(){
  const [theme,setTheme]=useState<Theme>(()=>document.documentElement.dataset.theme as Theme)
  const [dialog,setDialog]=useState<DialogRequest|null>(null)
  const switcher=<ThemeSwitcher theme={theme} onChange={value=>{
    document.documentElement.dataset.theme=value
    setTheme(value)
    try{localStorage.setItem('wallet-grid-theme',value)}catch{}
  }}/>
  const {frame,scene,move}=useSceneMotion(()=>readRoute(location,true).page,{duration:190,distance:8})
  const page=scene.active
  const [auth,setAuth]=useState<boolean|null>(null)
  const [restoring,setRestoring]=useState(true)
  const routeRequest=useRef(0)
  const [password,setPassword]=useState('')
  const [settings,setSettings]=useState<Settings>(defaults)
  const [name,setName]=useState('Untitled artwork')
  const [current,setCurrent]=useState<Project|null>(null)
  const [projects,setProjects]=useState<Project[]>([])
  const [galleryState,setGalleryState]=useState<'loading'|'ready'|'error'>('loading')
  const [galleryRetry,setGalleryRetry]=useState(0)
  const [saved,setSaved]=useState('')
  const [base,setBase]=useState<File|null>(null),[mask,setMask]=useState<File|null>(null)
  const [walletOverride,setWalletOverride]=useState<WalletType|null>(null)
  const [manageWallets,setManageWallets]=useState(false)
  const [message,setMessage]=useState(''),[error,setError]=useState('')
  const [busy,setBusy]=useState(false),[selected,setSelected]=useState(0)
  const [exporting,setExporting]=useState(false)
  const preview=useRef<HTMLCanvasElement>(null), stage=useRef<HTMLDivElement>(null)
  const [baseObject,setBaseObject]=useState(''),[maskObject,setMaskObject]=useState('')
  useEffect(()=>{if(!base){setBaseObject('');return}const url=URL.createObjectURL(base);setBaseObject(url);return ()=>URL.revokeObjectURL(url)},[base])
  useEffect(()=>{if(!mask){setMaskObject('');return}const url=URL.createObjectURL(mask);setMaskObject(url);return ()=>URL.revokeObjectURL(url)},[mask])
  const baseKey=walletOverride?walletOverride.base:current?.base??null
  const maskKey=walletOverride?walletOverride.mask:current?.mask??null
  const walletId=walletOverride?walletOverride.id:current?.wallet_id
  const baseSrc=baseObject||imageUrl(baseKey,baseDefault), maskSrc=maskObject||imageUrl(maskKey,maskDefault)
  const {assets,error:assetError}=useWalletAssets(baseSrc,maskSrc,!!auth&&!restoring)
  const imageError=assetError?errorText(assetError):''
  const signature=JSON.stringify([settings,name])
  const dirty=signature!==(saved||JSON.stringify([defaults,'Untitled artwork']))||!!base||!!mask||!!walletOverride
  const grid=layout(settings)
  const wallet=grid.wallets[selected-1]
  const tooWide=grid.width>settings.width,tooTall=grid.height>settings.height
  const set=(patch:Partial<Settings>)=>setSettings(s=>({...s,...patch}))
  const update=(key:Measure,value:number)=>setSettings(s=>measure(s,key,value))

  useEffect(()=>{
    api('/session').then(()=>setAuth(true)).catch(e=>{setAuth(false);if(e.message!=='Sign in required.')setError(errorText(e))})
    const expired=()=>{routeRequest.current++;clearWalletAssets();setAuth(false);setError('Your session expired. Sign in again to continue editing.')}
    addEventListener('wallet-session-expired',expired)
    return ()=>removeEventListener('wallet-session-expired',expired)
  },[])
  useLayoutEffect(()=>{
    const el=stage.current, artwork=preview.current
    if(restoring||page!=='studio'||!el||!artwork||!assets)return
    let drawnSize=0
    const paint=()=>{
      const style=getComputedStyle(el)
      const w=Math.min(el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight),900)
      const h=Math.max(235,Math.min(innerHeight-220,740))
      const scale=Math.min(w/settings.width,h/settings.height)
      if(scale<=0)return
      const longest=Math.max(1,Math.round(scale*Math.max(settings.width,settings.height)))
      const pixels=Math.round(longest*Math.min(devicePixelRatio,2))
      if(drawnSize===pixels)return
      drawnSize=pixels
      artwork.style.width=scale*settings.width+'px'
      artwork.style.height=scale*settings.height+'px'
      drawArtwork(artwork,settings,assets,pixels,selected,true)
    }
    paint()
    const observer=new ResizeObserver(paint)
    observer.observe(el)
    window.addEventListener('resize',paint)
    return ()=>{
      observer.disconnect()
      window.removeEventListener('resize',paint)
    }
  },[assets,settings,page,selected,restoring])
  useEffect(()=>{
    if(!dirty)return
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''}
    addEventListener('beforeunload',warn)
    return ()=>removeEventListener('beforeunload',warn)
  },[dirty])
  useEffect(()=>{
    if(auth){
      let live=true
      api<Project[]>('/projects').then(items=>{if(live){setProjects(items);setGalleryState('ready')}})
        .catch(e=>{if(live){if(page==='gallery')setError(errorText(e));setGalleryState('error')}})
      return ()=>{live=false}
    }
  },[auth,page,galleryRetry])
  useLayoutEffect(()=>{
    window.scrollTo(0,0)
    frame.current?.querySelector<HTMLElement>('[data-scene="active"] h1')?.focus({preventScroll:true})
  },[page,auth,restoring])
  useEffect(()=>{
    if(!message)return
    const timer=window.setTimeout(()=>setMessage(''),3500)
    return ()=>window.clearTimeout(timer)
  },[message])
  useEffect(()=>{
    if(auth)void restoreRoute(true)
    return ()=>{routeRequest.current++}
  },[auth])
  useEffect(()=>{
    if(!auth)return
    const route=()=>{void restoreRoute()}
    addEventListener('popstate',route)
    return ()=>removeEventListener('popstate',route)
  })

  function navigate(view:Page,replace=false,projectId=current?.id){
    const href=routeHref(view,projectId)
    if(href==='/gallery')view='gallery'
    routeRequest.current++
    if(location.pathname+location.search!==href)history[replace?'replaceState':'pushState']({},'',href)
    move(view,view==='gallery'?-1:1,true)
    setRestoring(false);setError('');setMessage('')
  }
  async function restoreRoute(fresh=false){
    const route=readRoute(location,fresh)
    if(route.page!=='studio'){navigate(route.page,true);return}
    if(current?.id===route.projectId){navigate('studio',true,route.projectId);return}
    // Back/Forward can select a different project. Protect any active edits.
    if(!fresh&&dirty&&!window.confirm('Discard unsaved changes to this artwork?')){
      navigate(page,true);return
    }
    const request=++routeRequest.current
    setRestoring(true)
    try{
      const project=await api<Project>('/projects/'+encodeURIComponent(route.projectId))
      if(request===routeRequest.current)loadProject(project,true)
    }catch(e){
      if(request!==routeRequest.current)return
      navigate('gallery',true)
      setError('Could not reopen the project. '+errorText(e))
    }
  }
  function ask(title:string,action:string,name?:string){
    return new Promise<string|null>(resolve=>setDialog({title,action,name,resolve}))
  }
  const mayReplace=async()=>!dirty||!!(await ask('Discard unsaved changes to this artwork?','Discard'))
  async function open(project:Project){
    if(!(await mayReplace()))return
    await run(async()=>{
      // An unavailable asset should still allow its project to open for repair.
      await prepareWalletAssets(imageUrl(project.base,baseDefault),imageUrl(project.mask,maskDefault)).catch(()=>{})
      loadProject(project)
    })
  }
  function loadProject(project:Project,replace=false){
    const {settings:s,name:title}=project
    setSettings(s);setName(title);setCurrent(project);setSaved(JSON.stringify([s,title]))
    setBase(null);setMask(null);setWalletOverride(null);setSelected(0);navigate('studio',replace,project.id)
  }
  async function newProject(){
    if(await mayReplace())navigate('new')
  }
  function selectWallet(wallet:WalletType){
    setBase(null);setMask(null);setWalletOverride(wallet)
    set({walletWidth:wallet.width,walletHeight:wallet.height})
  }
  async function run(fn:()=>Promise<void>){
    setBusy(true);setError('');setMessage('')
    try{await fn()}catch(e){setError(errorText(e))}finally{setBusy(false)}
  }
  async function storeProject(asNew=false){
    if(!assets)return
    if(!name.trim()){setError('Enter a project name.');return}
    await run(async()=>{
      const image=canvas(1,1);drawArtwork(image,settings,assets,420)
      const form=new FormData()
      form.set('name',name.trim());form.set('settings',JSON.stringify(settings))
      form.set('thumbnail',await png(image),'thumbnail.png')
      if(!base&&!mask&&walletId&&walletId!==originalWallet.id)form.set('walletId',walletId)
      else{
        for(const [key,file,existing] of [['base',base,baseKey],['mask',mask,maskKey]] as const){
          if(file)form.set(key,file)
          else if(existing)form.set(key,existing)
        }
      }
      const existing=!asNew&&current
      const p=await api<Project>(existing?'/projects/'+existing.id:'/projects',existing?'PUT':'POST',form)
      setCurrent(p);setName(p.name);setSaved(JSON.stringify([p.settings,p.name]))
      setBase(null);setMask(null);setWalletOverride(null);navigate('studio',true,p.id);setMessage('Project saved.')
    })
  }
  async function projectAction(project:Project,action:'rename'|'duplicate'|'delete'){
    if(action==='delete'&&!(await ask('Delete “'+project.name+'”?','Delete')))return
    const newName=action==='rename'?await ask('Rename project','Rename',project.name):undefined
    if(action==='rename'&&!newName)return
    await run(async()=>{
      const path='/projects/'+project.id
      if(action==='delete')await api(path,'DELETE')
      if(action==='duplicate')await api(path+'/duplicate','POST')
      if(action==='rename'){
        const updated=await api<Project>(path,'PATCH',{name:newName})
        if(current?.id===project.id){
          setCurrent(updated)
          if(name===project.name)setName(updated.name)
          const [savedSettings]=JSON.parse(saved)
          setSaved(JSON.stringify([savedSettings,updated.name]))
        }
      }
      if(action==='delete'&&current?.id===project.id)setCurrent(null)
      setProjects(await api<Project[]>('/projects'))
    })
  }
  function pick(file:File|undefined,type:'base'|'mask'){
    if(!file)return
    setError('')
    void (async()=>{
      await checkUpload(file,type)
      if(type==='base')setBase(file)
      else setMask(file)
    })().catch(e=>setError(errorText(e)))
  }
  async function exportImage(option:number|LayeredExportOption){
    if(!assets&&option)return
    setExporting(true);setError('')
    try{
      const filename=name.trim()||'wallet-grid'
      if(typeof option==='object'&&assets){
        const {layeredArtwork}=await import('./layeredExport')
        download(await layeredArtwork(settings,assets,option),filename+' - layers '+option.size+'px.'+option.format)
      }else if(typeof option==='number'){
        const image=option?canvas(1,1):colorChart(settings)
        if(option&&assets)drawArtwork(image,settings,assets,option)
        download(await png(image),filename+(option?'':' - color reference')+'.png')
      }
    }catch(e){setError(errorText(e))}finally{setExporting(false)}
  }
  const field=(key:Measure,label:string)=><NumberField label={label} min={limits[key][0]} max={limits[key][1]} step={key==='columns'||key==='rows'?1:.1} value={settings[key]} onChange={n=>update(key,n)}/>

  if(auth===null)return <div className="session-state" role="status"><span className="spinner"/>Checking session…</div>
  if(!auth)return <div className="login-shell"><header className="login-header"><span className="brand">{brandMark}Wallet Grid</span>{switcher}</header><main className="login">
    <div className="login-art" aria-hidden="true"><div><img alt="" src={baseDefault}/></div></div>
    <div className="login-body"><h1>Sign in to your studio</h1>
    <form onSubmit={e=>{e.preventDefault();void run(async()=>{await api('/login','POST',{password});setAuth(true);setPassword('');navigate('gallery',true)})}}>
      <label className="field">Owner password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <Button className="primary" pending={busy} icon="forward">{busy?'Signing in…':'Sign in'}</Button>
    </form>{error&&<p role="alert" className="error">{error}</p>}</div></main></div>

  if(restoring)return <div className="session-state" role="status"><span className="spinner"/>Opening project…</div>
  return <>
    <header className="header"><div className="header-inner">
      <a className="brand" href="/gallery" onClick={e=>{e.preventDefault();navigate('gallery')}}>{brandMark}Wallet Grid</a>
      <nav aria-label="Main">
        <a href="/gallery" aria-current={page==='gallery'?'page':undefined} onClick={e=>{e.preventDefault();navigate('gallery')}}><Icon name="grid"/>Gallery</a>
        <a href={routeHref('studio',current?.id)} aria-current={page==='studio'?'page':undefined} onClick={e=>{e.preventDefault();navigate('studio')}}><Icon name="studio"/>Studio</a>
        {page==='new'&&<a href="/new" aria-current="page" onClick={e=>e.preventDefault()}><Icon name="plus"/>New project</a>}
      </nav>
      <div className="header-actions">
        {switcher}
        <Button className="ghost icon-button signout" icon="logout" title="Sign out" aria-label="Sign out" disabled={busy} onClick={async()=>{if(await mayReplace())void run(async()=>{await api('/logout','POST');clearWalletAssets();setAuth(false);setCurrent(null);setSettings(defaults);setName('Untitled artwork');setSaved('');setBase(null);setMask(null);setWalletOverride(null);setSelected(0);setProjects([]);setGalleryState('loading');setManageWallets(false);navigate('gallery',true)})}}/>
        {page==='studio'&&<>
          <Menu label={exporting?'Exporting…':'Export'} icon="download" pending={exporting} className="export-menu">
            <div className="export-group" role="group" aria-label="Artwork PNG">
              <span aria-hidden="true">Artwork PNG</span>
              <button disabled={!assets} onClick={()=>void exportImage(1600)}>Standard · 1600 px</button>
              <button disabled={!assets} onClick={()=>void exportImage(4000)}>High resolution · 4000 px</button>
              <button onClick={()=>void exportImage(0)}>Color reference</button>
            </div>
            {([['psd','Layered PSD'],['zip','Layered PNG ZIP']] as const).map(([format,label])=><div key={format} className="export-group" role="group" aria-label={label}>
              <span aria-hidden="true">{label}</span>
              <button disabled={!assets} onClick={()=>void exportImage({format,size:1600})}>Standard · 1600 px</button>
              <button disabled={!assets} onClick={()=>void exportImage({format,size:4000})}>High resolution · 4000 px</button>
            </div>)}
          </Menu>
          <Button className="primary" pending={busy} icon="check" disabled={!assets} onClick={()=>void storeProject()}>{busy?'Saving…':'Save project'}</Button>
        </>}
      </div>
    </div></header>
    {dialog&&<ProjectDialog request={dialog} onClose={()=>setDialog(null)}/>}
    {manageWallets&&<WalletDialog add={false} onClose={()=>setManageWallets(false)} onSelect={selectWallet}/>}
    <main inert={busy||undefined}>
      <div className="feedback" role="status">{message&&<div className="toast"><Icon name="check"/>{message}</div>}</div>
      <div ref={frame} className="route-frame scene-frame">
      {([page,...(scene.outgoing?[scene.outgoing]:[])]).map(view=><div key={view} className={'workspace workspace-'+view}
        data-scene={view===page?'active':'outgoing'} inert={view!==page||undefined}>
      {view===page&&error&&<div role="alert" className="notice error">{error}</div>}
      {view==='gallery'?<>
        <div className="title-row"><div><h1 tabIndex={-1}>Gallery</h1><p className="subtitle">Your artwork collection</p></div><Button className="primary" icon="plus" onClick={()=>void newProject()}>New project</Button></div>
        {galleryState==='loading'&&!projects.length&&<div className="gallery" role="status"><span className="sr-only">Loading projects</span>{[0,1,2].map(i=><div className="skeleton-card" key={i}/>)}</div>}
        {galleryState==='error'&&<button onClick={()=>{setError('');setGalleryRetry(n=>n+1)}}>Retry loading projects</button>}
        {galleryState==='ready'&&projects.length===0&&<div className="empty-state"><div className="empty-icon"><Icon name="grid"/></div><h2>No projects yet</h2><p>Start a project to plan your first wallet arrangement.</p><Button icon="plus" onClick={()=>void newProject()}>Create a project</Button></div>}
        <div className="gallery">{projects.map(p=><article key={p.id}>
          <button className="thumbnail" aria-label={'Open '+p.name} onClick={()=>open(p)}>{p.thumbnail?<img alt="" src={imageUrl(p.thumbnail,'')} loading="lazy"/>:<Icon name="grid"/>}</button>
          <div className="project-info"><div><button className="project-name ghost" onClick={()=>open(p)}>{p.name}</button>
            <p>{new Date(p.updated).toLocaleDateString()} · {p.settings.rows*p.settings.columns} wallets</p></div>
            <Menu label={'Actions for '+p.name} icon="more" className="project-menu">
              {(['rename','duplicate','delete'] as const).map(action=><button key={action} className={action==='delete'?'danger-text':undefined} onClick={()=>void projectAction(p,action)}>{titleCase(action)}</button>)}
            </Menu>
          </div></article>)}</div>
      </>:view==='new'?<ProjectWizard onCancel={()=>navigate('gallery')} onCreated={loadProject}/>:<>
        <div className="title-row"><h1 tabIndex={-1}>Studio</h1>
          <Button icon="plus" onClick={()=>void newProject()}>New project</Button></div>
        <div className="studio">
          <div className="artwork">
            <div className="artwork-head"><label className="project-title"><span className="sr-only">Project name</span><input maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
              <span className={'save-state'+(dirty?' is-dirty':'')}>{current&&!dirty&&<Icon name="check"/>}{dirty?'Unsaved changes':current?'Saved project':'New artwork'}</span></div>
            <div className="stage" ref={stage}>
              {assets?<canvas aria-label="Artwork preview. Select wallets using the color reference." ref={preview}
                onClick={e=>{
                  const r=e.currentTarget.getBoundingClientRect()
                  const x=(e.clientX-r.left)/r.width*settings.width,y=(e.clientY-r.top)/r.height*settings.height
                  const found=grid.wallets.find(p=>x>=p.x&&x<=p.x+settings.walletWidth&&y>=p.y&&y<=p.y+settings.walletHeight)
                  setSelected(found?.number??0)
                }}/>:<p className="stage-status muted" role="status">{!imageError&&<span className="spinner"/>}{imageError||'Preparing wallet images…'}</p>}
            </div>
            <div className="artwork-foot"><span>{settings.width} × {settings.height} cm</span><span>{settings.columns} × {settings.rows} grid · {grid.wallets.length} wallets</span></div>
            {wallet&&<div className="selected" aria-live="polite"><i style={{background:wallet.color}}/><div><strong>Wallet {wallet.number}</strong><br/><span>Row {wallet.row}, column {wallet.column} · {wallet.color} · RGB {rgb(wallet.color).join(', ')}</span></div>
              <button onClick={()=>void navigator.clipboard.writeText(wallet.color).then(()=>setMessage('Copied '+wallet.color+'.')).catch(()=>setError('Select the HEX value to copy it.'))}>Copy HEX</button>
              <Button className="icon-button ghost" icon="close" aria-label="Clear selection" onClick={()=>setSelected(0)}/>
            </div>}
            <details className="reference"><summary>Color reference</summary>
              <div className="reference-scroll"><div className="reference-grid" style={{gridTemplateColumns:'repeat('+settings.columns+',minmax(76px,1fr))'}}>
                {grid.wallets.map(w=><button key={w.number} aria-pressed={selected===w.number} onClick={()=>setSelected(w.number)}><i style={{background:w.color}}/><span>{w.number} · {w.color}</span></button>)}
              </div></div>
              <button onClick={()=>void exportImage(0)}>Export color reference</button>
            </details>
          </div>
          <aside aria-label="Artwork settings" className="settings">
            <div className="settings-header"><Icon name="studio"/><h2>Artwork settings</h2></div>
            <section><h2>Canvas <small>cm</small></h2><div className="two">{field('width','Width')}{field('height','Height')}</div></section>
            <section><h2>Wallet grid <small>{grid.wallets.length} wallets</small></h2>
              <div className="two">{field('columns','Columns')}{field('rows','Rows')}{field('walletWidth','Wallet width (cm)')}{field('walletHeight','Wallet height (cm)')}</div>
            </section>
            <section><h2>Spacing <small>cm</small></h2>
              <div className="spacing">{field('gapX','Horizontal')}<Button className="lock icon-button" icon={settings.locked?'link':'unlink'} aria-pressed={settings.locked} aria-label="Lock spacing" title={settings.locked?'Linked spacing':'Independent spacing'} onClick={()=>set({locked:!settings.locked,...(settings.locked?{}:{gapY:settings.gapX})})}/>{field('gapY','Vertical')}</div>
              {(tooWide||tooTall)&&<div className="warning" role="status"><strong>{tooWide&&tooTall?'Width and height exceed':tooWide?'Width exceeds':'Height exceeds'} the canvas.</strong>
                <p>Canvas {settings.width} × {settings.height} cm. Grid requires {grid.width} × {grid.height} cm.</p>
                <button disabled={grid.width>300||grid.height>300} onClick={()=>set({width:grid.width,height:grid.height})}>Fit canvas to grid</button>
              </div>}
            </section>
            <GradientEditor settings={settings} onChange={set}/>
            <section><details><summary>Wallet images</summary><div className="asset-grid">
              {([['Base image',baseSrc,'base'],['Top mask',maskSrc,'mask']] as const).map(([label,src,type])=><label className="field" key={type}>{label}<img src={src} alt={label}/>
                <input aria-label={'Upload '+label} type="file" accept={type==='base'?'image/png,image/webp,image/jpeg':'image/png,image/webp'} onChange={e=>{pick(e.currentTarget.files?.[0],type);e.currentTarget.value=''}}/>
              </label>)}
            </div>{imageError&&<p className="error" role="alert">{imageError}</p>}<div className="actions">
              <button onClick={()=>{setBase(null);setMask(null);setWalletOverride(current?.base||current?.mask?originalWallet:null)}}>Restore defaults</button>
              <Button icon="grid" onClick={()=>setManageWallets(true)}>Wallet library</Button>
            </div></details></section>
            <section className="settings-bottom"><label className="check"><input type="checkbox" checked={settings.numbers} onChange={e=>set({numbers:e.target.checked})}/>Show wallet numbers</label>
              {current&&<button disabled={!assets||busy} onClick={()=>void storeProject(true)}>Save as new</button>}
            </section>
          </aside>
        </div>
      </>}
      </div>)}
      </div>
    </main>
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
