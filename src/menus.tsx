import { ArrowRight, Music, SkipForward, Lightbulb, Check, Volume2, VolumeX } from 'lucide-react'
import {sound,playlist} from './audio'
import {SaveFiles,type SaveProps} from './SaveFiles'

import {lazy,Suspense} from 'react'
import type {DeskProps} from './management/Ledger'
export {tabs} from './management/tabs'

// Keep the owner handbook, editor and full stock forms off the path to
// the first keypress. Start its download as soon as the shop is idle.
const book=()=>import('./management/Ledger')
const Ledger=lazy(()=>book().then(({Desk})=>({default:Desk})))
export function warmBook(){
  const warm=()=>void book().catch(()=>{})
  if(typeof requestIdleCallback==='function'){
    const next=requestIdleCallback(warm,{timeout:3500})
    return ()=>cancelIdleCallback(next)
  }
  const next=setTimeout(warm,1200)
  return ()=>clearTimeout(next)
}
export function Desk(props:DeskProps){
  const loading=<div className="overlay desk-overlay" role="status">
    <button className="glass cancel-book" onClick={()=>props.setup?props.back():props.go('')}>
      <ArrowRight size={18} style={{transform:'rotate(180deg)'}}/>Back
    </button>
    <span>Opening the book…</span>
  </div>
  return <Suspense fallback={loading}><Ledger {...props}/></Suspense>
}

export {Report} from './Closing'

export {Situation} from './Situation'

export {Journal} from './Journal'

export function Settings({close,render,quality,setQuality,inside,speakers,quickLulls,setQuickLulls,...files}:SaveProps&{
 close:()=>void,render:()=>void,quality:boolean,setQuality:(b:boolean)=>void,inside:boolean,speakers?:()=>void,
 quickLulls:boolean,setQuickLulls:(enabled:boolean)=>void,
}){
 const update=()=>{sound.save();render()}
 const room=inside?files.save.game.house?.music??'soft':null
 const skipReason=room==='off'?'The café speakers are off':!sound.enabled?'Turn on your sound first':!sound.volume?'Raise music volume first':''
 const Volume=sound.enabled?Volume2:VolumeX
 return <><span className="eyebrow">Café Days</span><h2 id="settings-title">Settings</h2>
 {files.recovery!==null&&<SaveFiles {...files}/>}
 <section className="personal-mix" aria-label="Listening settings">
   <div className="row"><b>Your sound</b><button className="mini" aria-label="Your sound" aria-pressed={sound.enabled}
     onClick={()=>{sound.enabled=!sound.enabled;update()}}><Volume size={17}/>{sound.enabled?'On':'Muted'}</button></div>
   <div className="row"><Music size={18}/><span className="song">{playlist[sound.current()]}</span>
     <button className="round" disabled={!!skipReason} title={skipReason||'Next track'} aria-label="Next track" onClick={sound.next}><SkipForward size={17}/></button>
   </div>
   {(['volume','ambience'] as const).map(k=>{
     const level=Math.round(sound[k]*100)+'%'
     return <label className="row" key={k}>{k==='volume'?'Music':'Café sounds'}
       <input type="range" min="0" max="1" step=".01" aria-valuetext={level} value={sound[k]}
         onChange={e=>{sound[k]=+e.target.value;update()}}/>
       <span aria-hidden="true">{level}</span>
     </label>
   })}
   <div className="row">Call pickup names
     <button className="mini" aria-label="Call pickup names" aria-pressed={sound.callNames}
       onClick={()=>{sound.callNames=!sound.callNames;update()}}>{sound.callNames?'On':'Off'}</button>
   </div>
   {room&&<div className="row speaker-policy">
     Café speakers
     {speakers?<button aria-label="Café speakers" onClick={speakers}>
       <b>{room}</b> · House rules <ArrowRight size={16}/>
     </button>:<b>{room}</b>}
   </div>}
 </section>
 <div className="row"><Lightbulb size={17}/> Animated lighting & guests<button className="mini" aria-label="Animated lighting and guests"
    aria-pressed={quality} onClick={()=>setQuality(!quality)}>{quality?'On':'Off'}</button></div>
 <div className="row"><SkipForward size={17}/> Speed up quiet time
   <button className="mini" aria-label="Speed up quiet time" aria-pressed={quickLulls}
     onClick={()=>setQuickLulls(!quickLulls)}>{quickLulls?'4×':'Off'}</button></div>
 {files.recovery===null&&<SaveFiles {...files}/>}
 <button className="solid wide" onClick={close}><Check size={18}/> Done</button></>
}
