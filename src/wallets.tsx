import {useEffect,useRef,useState} from 'react'
import {api} from './api'
import {NumberField} from './controls'
import {limits,maxFileBytes,maxImageEdge,maxImagePixels,originalWallet,type WalletType} from './model'
import {loadAssets} from './render'
import {afterDialogClose,Button} from './ui'

export const baseDefault='/wallet-base.png',maskDefault='/wallet-mask.png'
export const imageUrl=(key:string|null,fallback:string)=>key?'/api/images/'+key:fallback
export const walletImages=(wallet:WalletType)=>[imageUrl(wallet.base,baseDefault),imageUrl(wallet.mask,maskDefault)] as const
export const errorText=(error:unknown)=>error instanceof Error?error.message:'Something went wrong.'

export async function checkUpload(file:File,kind:'base'|'mask'){
  if(!['image/png','image/webp','image/jpeg'].includes(file.type)||file.size>maxFileBytes)
    throw Error('Choose a PNG, WebP, or JPEG up to 10 MB.')
  if(kind==='mask'&&file.type==='image/jpeg')throw Error('Use a transparent PNG or WebP for the Top mask.')
  const image=await createImageBitmap(file)
  const {width,height}=image
  image.close()
  if(width<16||height<16||width>maxImageEdge||height>maxImageEdge||width*height>maxImagePixels)
    throw Error('Images must be 16–6000 pixels per side and at most 16 megapixels.')
}

export function WalletDetails({wallet}:{wallet:WalletType}){
  return <div className="wallet-details">
    <img src={walletImages(wallet)[0]} alt={wallet.name}/>
    <div><strong>{wallet.name}</strong><p>{wallet.width} × {wallet.height} cm</p></div>
  </div>
}

function WalletForm({onSaved,onCancel}:{onSaved:(wallet:WalletType)=>void;onCancel:()=>void}){
  const [name,setName]=useState(''),[width,setWidth]=useState(originalWallet.width),[height,setHeight]=useState(originalWallet.height)
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  return <form className="wallet-form" onSubmit={async e=>{
    e.preventDefault()
    const form=new FormData(e.currentTarget)
    const base=form.get('base') as File, mask=form.get('mask') as File
    form.set('width',String(width));form.set('height',String(height))
    setBusy(true);setError('')
    try{
      await Promise.all([checkUpload(base,'base'),checkUpload(mask,'mask')])
      const urls=[URL.createObjectURL(base),URL.createObjectURL(mask)] as const
      try{await loadAssets(...urls,true)}finally{urls.forEach(url=>URL.revokeObjectURL(url))}
      onSaved(await api<WalletType>('/wallets','POST',form))
    }catch(error){setError(errorText(error))}finally{setBusy(false)}
  }}>
    <label className="field">Wallet name<input name="name" value={name} onChange={e=>setName(e.target.value)} required maxLength={100}/></label>
    <div className="two">
      <NumberField label="Wallet width (cm)" min={limits.walletWidth[0]} max={limits.walletWidth[1]} value={width} onChange={setWidth}/>
      <NumberField label="Wallet height (cm)" min={limits.walletHeight[0]} max={limits.walletHeight[1]} value={height} onChange={setHeight}/>
      <label className="field">Base image<input name="base" type="file" accept="image/png,image/jpeg,image/webp" required/></label>
      <label className="field">Top mask<input name="mask" type="file" accept="image/png,image/webp" required/></label>
    </div>
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="actions"><button className="ghost" type="button" disabled={busy} onClick={onCancel}>Cancel</button><Button className="primary" pending={busy} disabled={!name.trim()}>{busy?'Saving…':'Save wallet'}</Button></div>
  </form>
}

export function WalletDialog({add, onClose, onSelect, onChanged}:{
  add:boolean;onClose:()=>void;onSelect:(wallet:WalletType)=>void;onChanged?:()=>void
}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [showAdd,setShowAdd]=useState(add),[wallets,setWallets]=useState<WalletType[]>([originalWallet])
  const [editing,setEditing]=useState<{wallet:WalletType;action:'rename'|'delete'}|null>(null)
  const [name,setName]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const [loading,setLoading]=useState(!add)
  async function refresh(){
    try{setWallets([originalWallet,...await api<WalletType[]>('/wallets')])}
    catch(error){setError(errorText(error))}
    finally{setLoading(false)}
  }
  useEffect(()=>{dialog.current?.showModal();if(!add)void refresh()},[add])
  const close=()=>dialog.current?.close()
  return <dialog className="wallet-dialog" ref={dialog} onClose={e=>afterDialogClose(e.currentTarget,onClose)} aria-labelledby="wallet-dialog-title">
    <h2 id="wallet-dialog-title">{showAdd?'Add new wallet':'Wallet library'}</h2>
    {error&&<p className="error" role="alert">{error}</p>}
    {showAdd?<WalletForm onCancel={()=>add?close():setShowAdd(false)} onSaved={wallet=>{onChanged?.();onSelect(wallet);close()}}/>:<>
      {editing?<form onSubmit={async e=>{
        e.preventDefault();setBusy(true);setError('')
        try{
          const {wallet,action}=editing
          await api('/wallets/'+wallet.id,action==='rename'?'PATCH':'DELETE',action==='rename'?{name}:undefined)
          setEditing(null);await refresh();onChanged?.()
        }catch(error){setError(errorText(error))}finally{setBusy(false)}
      }}>
        {editing.action==='rename'?<label className="field">Wallet name<input value={name} onChange={e=>setName(e.target.value)} maxLength={100} required autoFocus/></label>:<p>Delete “{editing.wallet.name}” from the library?</p>}
        <div className="actions"><button type="button" disabled={busy} onClick={()=>setEditing(null)}>Cancel</button><Button className={editing.action==='delete'?'destructive':'primary'} pending={busy}>{editing.action==='rename'?'Rename':'Delete'}</Button></div>
      </form>:<>
        {loading&&<p className="stage-status muted" role="status"><span className="spinner"/>Loading wallets…</p>}
        <div className="wallet-list">{wallets.map(wallet=><div key={wallet.id} className="wallet-list-row">
          <WalletDetails wallet={wallet}/>
          <div className="actions">
            <button onClick={()=>{onSelect(wallet);close()}}>Use wallet</button>
            {wallet.id!==originalWallet.id&&<>
              <button onClick={()=>{setName(wallet.name);setEditing({wallet,action:'rename'})}}>Rename</button>
              <button className="ghost danger-text" disabled={wallet.used} title={wallet.used?'Used by a saved project':undefined} onClick={()=>setEditing({wallet,action:'delete'})}>Delete</button>
            </>}
          </div>
        </div>)}</div>
        <div className="actions"><button className="ghost" onClick={close}>Close</button><Button className="primary" icon="plus" onClick={()=>setShowAdd(true)}>Add new wallet</Button></div>
      </>}
    </>}
  </dialog>
}
