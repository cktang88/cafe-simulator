import {useRef,useState} from 'react'
import {Download,FileWarning,Store,Upload} from 'lucide-react'
import {decodeSave,fresh,type Save,type WriteState} from './state'
import {formatTime,money} from './sim'
import {Logo} from './Art'

function download(text:string,name:string){
 const a=document.createElement('a')
 const url=URL.createObjectURL(new Blob([text],{type:'application/json'}))
 a.href=url;a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(url),2000)
}

export type SaveProps={
 save:Save
 recovery:string|null
 state:WriteState
 replace:(data:Save)=>void
 notify:(s:string)=>void
}

export function SaveFiles({save,recovery,state,replace,notify}:SaveProps){
 const [pending,set]=useState<Save|'reset'|null>(null)
 const [error,report]=useState('')
 const input=useRef<HTMLInputElement>(null)
 const canExport=save.stage!=='identity'
 const restore=async(file:File|undefined)=>{
  if(!file)return
  report('');set(null)
  if(file.size>24*1024*1024){report('Choose a Café Days save smaller than 24 MB.');return}
  try{
    const decoded=decodeSave(await file.text())
    if(decoded){set(decoded);return}
  }catch{/* The original is still protected. */}
  report('This file could not be read as a Café Days save. Your current café is unchanged.')
 }
 return <div className="save-files">
  {recovery!==null?<div className="file-warning" role="alert">
    <h3><FileWarning size={19}/>Recover your café</h3>
    <p>This save couldn’t be opened. We’ve kept the original data. Download a copy, import a working save or confirm a fresh start.</p>
    <button className="choice" onClick={()=>download(recovery,'cafe-days-recovery.json')}><strong><Download size={16}/>Download original data</strong></button>
    <p>You can keep playing without autosave until you replace the original.</p>
  </div>:state==='conflict'?<p role="alert">This café was updated in another tab. Export your progress here before reloading to see the other save.</p>:
    state==='unavailable'?<p role="alert">Local storage is unavailable. Export a copy of your café before leaving.</p>:
    <p>The café saves automatically on this device. Opening the book or switching tabs pauses service.</p>}
  {canExport&&<button className="choice" onClick={()=>{
    download(JSON.stringify(save),'cafe-days-'+save.game.day+'.json')
    notify('Save exported')
  }}><strong><Download size={16}/>Export save</strong></button>}
  <input type="file" hidden ref={input} accept=".json,application/json" aria-label="Café Days save file"
    onChange={e=>{const file=e.target.files?.[0];e.target.value='';void restore(file)}}/>
  {pending===null?<>
    <button className="choice" onClick={()=>input.current?.click()}><strong><Upload size={16}/>Import save</strong></button>
    {error&&<p role="alert">{error}</p>}
    {(canExport||recovery!==null)&&<button className="choice" onClick={()=>{set('reset');report('')}}><strong><Store size={16}/>Start a new café</strong></button>}
  </>:<>
    {pending==='reset'?<p>Replace this café and all its saved progress?</p>:<>
      <div className="file-preview"><Logo brand={pending.game.brand} size={54} paper="#faf7ef"/><div>
        <h3>{pending.game.brand.name}</h3>
        <span>Day {pending.game.day} · {formatTime(pending.game.time)} · {money(pending.game.money)}</span>
      </div></div>
      <p>{recovery!==null||canExport?'Replace the current café with this save?':'Open this saved café?'}</p>
    </>}
    <div className="row"><button onClick={()=>set(null)}>Keep café</button>
      <button className="mini danger" onClick={()=>replace(pending==='reset'?fresh():pending)}>
        {pending==='reset'?'Replace saved game':'Load this café'}
      </button></div>
  </>}
 </div>
}
