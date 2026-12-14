import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties} from 'react'
import {api} from './api'
import {gridMargins,suggestArrangements} from './arrangements'
import {NumberField} from './controls'
import {defaults,limits,measure,originalWallet,type Measure,type Project,type Settings,type WalletType} from './model'
import {canvas,drawArtwork,png,type Assets} from './render'
import {errorText,WalletDetails,WalletDialog,walletImages} from './wallets'
import {Button,Icon} from './ui'
import {useSceneMotion} from './motion'
import {useWalletAssets} from './walletAssets'

const titles=['What is your canvas size?','Which wallet will you use?','How many wallets?','How much space between wallets?','Name your artwork.']
const steps=['Canvas','Wallet','Arrangement','Spacing','Review']
const format=new Intl.NumberFormat('en',{maximumFractionDigits:6})
function Preview({settings,assets,label='Artwork preview'}:{settings:Settings;assets?:Assets;label?:string}){
  const ref=useRef<HTMLCanvasElement>(null)
  const last=useRef<{canvas:HTMLCanvasElement;key:string;assets:Assets}|null>(null)
  const {width,height}=settings
  useLayoutEffect(()=>{
    const el=ref.current
    if(!el||!assets||el.closest('[hidden], [data-scene="outgoing"]'))return
    const key=JSON.stringify(settings)
    if(last.current?.canvas===el&&last.current.key===key&&last.current.assets===assets)return
    drawArtwork(el,settings,assets,480)
    last.current={canvas:el,key,assets}
  })
  return <div className="wizard-preview">
    <div className="preview-paper" style={{'--paper-ratio':width/height} as CSSProperties}>
      {assets&&<canvas ref={ref} aria-label={label}/>}
    </div>
  </div>
}
function Margins({settings,fix='Reduce spacing or go back to change the arrangement.'}:{settings:Settings;fix?:string}){
  const {x,y,fits}=gridMargins(settings)
  if(!fits)return <p role="status" className="warning">This arrangement exceeds the canvas{ x<0&&y<0?' width and height':x<0?' width':' height'}. {fix}</p>
  return <p className="muted wizard-margins">{format.format(x)} cm left and right · {format.format(y)} cm top and bottom</p>
}

export function ProjectWizard({onCancel,onCreated}:{onCancel:()=>void;onCreated:(p:Project)=>void}){
  const {frame,scene,move}=useSceneMotion<number>(0,{duration:270,distance:18,resize:true})
  const step=scene.active
  const [settings,setSettings]=useState(defaults),[name,setName]=useState('')
  const [wallet,setWallet]=useState(originalWallet),[wallets,setWallets]=useState<WalletType[]>([originalWallet])
  const [newWallet,setNewWallet]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const [chosenArrangement,setChosenArrangement]=useState(false)
  const suggestions=suggestArrangements(settings)
  const {assets,error:assetError}=useWalletAssets(...walletImages(wallet))
  const fits=gridMargins(settings).fits
  const possible=gridMargins({...settings,columns:1,rows:1}).fits
  const manualPossible=gridMargins({...settings,gapX:0,gapY:0}).fits
  const canContinue=step===1?!!assets:step===2?possible&&manualPossible:step===3?fits&&!!assets:true
  async function refresh(){
    try{setWallets([originalWallet,...await api<WalletType[]>('/wallets')])}
    catch(error){setError(errorText(error))}
  }
  useEffect(()=>{void refresh()},[])
  useLayoutEffect(()=>{
    const panel=frame.current?.querySelector<HTMLElement>('[data-scene="active"]')
    if(panel)panel.scrollTop=0
    panel?.querySelector('h1')?.focus({preventScroll:true})
  },[step])
  function selectWallet(next:WalletType){
    setWallet(next)
    setSettings(s=>({...s,walletWidth:next.width,walletHeight:next.height}))
    setWallets(items=>items.some(item=>item.id===next.id)?items:[...items,next])
    setChosenArrangement(false)
  }
  function update(key:Measure,value:number){
    setSettings(s=>measure(s,key,value))
    if(key==='width'||key==='height')setChosenArrangement(false)
    if(key==='columns'||key==='rows')setChosenArrangement(true)
  }
  const field=(key:Measure,label:string)=><NumberField label={label} min={limits[key][0]} max={limits[key][1]} step={key==='rows'||key==='columns'?1:.1} value={settings[key]} onChange={n=>update(key,n)}/>
  function advance(){
    if(!canContinue||!move(step+1))return
    if(step===1&&!chosenArrangement){
      const suggested=suggestions.find(item=>item.label==='Balanced arrangement')??suggestions.at(-1)
      if(suggested)setSettings(s=>({...s,columns:suggested.columns,rows:suggested.rows}))
    }
  }
  async function create(){
    if(!assets||!fits||!name.trim()||busy||scene.outgoing!==null)return
    setBusy(true);setError('')
    try{
      const picture=canvas(1,1)
      drawArtwork(picture,settings,assets,420)
      const form=new FormData()
      form.set('name',name.trim());form.set('settings',JSON.stringify(settings))
      form.set('thumbnail',await png(picture),'thumbnail.png')
      if(wallet.id!==originalWallet.id)form.set('walletId',wallet.id)
      onCreated(await api<Project>('/projects','POST',form))
    }catch(error){setError(errorText(error))}finally{setBusy(false)}
  }
  return <section className="wizard" aria-label="New project">
    <div className="wizard-progress">
      <ol aria-label="Project setup progress">{steps.map((label,i)=><li key={label} aria-current={i===step?'step':undefined} className={i<step?'complete':undefined}>
        <span className="step-number">{i<step?<Icon name="check"/>:i+1}</span><span>{label}</span>
      </li>)}</ol>
      <div className="progress-track" aria-hidden="true"><span style={{width:(step+1)*20+'%'}}/></div>
    </div>
    <div className="wizard-frame scene-frame" ref={frame}>
    {titles.map((title,i)=>{
      const status=i===step?'active':i===scene.outgoing?'outgoing':'hidden'
      return <div className="wizard-body" key={title} data-scene={status} hidden={status==='hidden'} inert={status!=='active'||undefined}>
    <h1 tabIndex={-1}>{title}</h1>
    {error&&<p className="notice error" role="alert">{error}</p>}
    {assetError&&i>0?<p className="notice error" role="alert">{errorText(assetError)}</p>:null}
    {i===0&&<div className="wizard-split"><div className="two">{field('width','Canvas width (cm)')}{field('height','Canvas height (cm)')}</div><Preview settings={settings}/></div>}
    {i===1&&<div className="wizard-split">
      <label className="field">Wallet type<select value={wallet.id} onChange={e=>{
        const id=e.target.value
        if(id==='add')setNewWallet(true)
        else selectWallet(wallets.find(item=>item.id===id)??originalWallet)
      }}>{wallets.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}<option value="add">+ Add new wallet</option></select></label>
      <WalletDetails wallet={wallet}/>
    </div>}
    {i===2&&<>
      {!possible&&<p className="warning" role="alert">This wallet is larger than the canvas. Go back to choose a smaller wallet or increase the canvas size.</p>}
      <div className="wizard-split current-arrangement">
        <div className="arrangement-controls">
          <h2>Current arrangement</h2>
          <div className="two">{field('columns','Columns')}{field('rows','Rows')}</div>
          <p className="arrangement-count" aria-live="polite">{settings.columns*settings.rows} wallets</p>
          {possible&&(manualPossible
            ?<Margins settings={settings} fix="Adjust the spacing in the next step."/>
            :<p className="warning" role="alert">This many wallets cannot fit even with zero spacing. Reduce the rows or columns.</p>)}
        </div>
        {possible&&<Preview settings={settings} assets={assets} label="Current arrangement preview"/>}
      </div>
      {suggestions.length>0&&<section className="suggested"><h2>Suggested arrangements</h2><div className="arrangements">{suggestions.map(({label,columns,rows})=>{
        const preview={...settings,columns,rows}
        const selected=settings.columns===columns&&settings.rows===rows
        return <button key={label} aria-pressed={selected} onClick={()=>{
          setSettings(s=>({...s,columns,rows}))
          setChosenArrangement(true)
        }}>
          <span className="suggestion-heading"><strong>{label}</strong><Icon name="check"/></span>
          <Preview settings={preview} assets={assets}/>
          <span>{columns} × {rows} · {columns*rows} wallets</span><Margins settings={preview}/>
        </button>
      })}</div></section>}
    </>}
    {i===3&&<div className="wizard-split"><div>
      <div className="spacing">{field('gapX','Horizontal spacing (cm)')}<Button className="lock icon-button" icon={settings.locked?'link':'unlink'} aria-label="Lock spacing" title={settings.locked?'Linked spacing':'Independent spacing'} aria-pressed={settings.locked} onClick={()=>setSettings(s=>({...s,locked:!s.locked,...(s.locked?{}:{gapY:s.gapX})}))}/>{field('gapY','Vertical spacing (cm)')}</div>
      <Margins settings={settings}/>
    </div><Preview settings={settings} assets={assets}/></div>}
    {i===4&&<div className="wizard-split"><div>
      <label className="field">Project name<input value={name} maxLength={100} onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')void create()}}/></label>
      <dl className="project-summary">
        <dt>Canvas</dt><dd>{settings.width} × {settings.height} cm</dd>
        <dt>Wallet</dt><dd>{wallet.name} · {wallet.width} × {wallet.height} cm</dd>
        <dt>Arrangement</dt><dd>{settings.columns} columns × {settings.rows} rows · {settings.columns*settings.rows} wallets</dd>
        <dt>Spacing</dt><dd>{settings.gapX} cm horizontal · {settings.gapY} cm vertical</dd>
      </dl></div><Preview settings={settings} assets={assets}/></div>}
      </div>
    })}
    </div>
    <div className="wizard-actions">
      <button className="ghost" disabled={busy} onClick={onCancel}>Cancel</button>
      <div className="actions">
        <Button icon="back" disabled={!step||busy} aria-disabled={scene.outgoing!==null||undefined} onClick={()=>move(step-1,-1)}>Back</Button>
        <Button className={'primary '+(step<4?'forward':'')} icon={step<4?'forward':'check'} pending={busy}
          disabled={step<4?!canContinue:!fits||!name.trim()||!assets}
          aria-disabled={scene.outgoing!==null||undefined} onClick={step<4?advance:()=>void create()}>
          {step<4?'Continue':busy?'Creating…':'Create project'}
        </Button>
      </div>
    </div>
    {newWallet&&<WalletDialog add onClose={()=>setNewWallet(false)} onSelect={selectWallet} onChanged={()=>void refresh()}/>}
  </section>
}
