import { ArrowRight, Music, SkipForward, Lightbulb, Check, Volume2, VolumeX } from 'lucide-react'
import {type Game, formatTime, money, chooseEvent} from './sim'
import {sound,playlist} from './audio'
import type {PanelProps} from './management/common'
import {SaveFiles,type SaveProps} from './SaveFiles'

export {Desk,tabs} from './management/Ledger'

export {Report} from './Closing'

export function Situation({game:g,change}:Pick<PanelProps,'game'|'change'>){
 const e=g.event!
 return <section className="paper sheet situation" role="dialog" aria-modal="true" aria-label={e.title}><span className="eyebrow">Day {g.day} · {formatTime(g.time)} · Paused</span>
 <h2>{e.title}</h2><p>{e.description}</p>{e.options.map((o,i)=><button className="choice" key={i} disabled={o.cost>0&&o.cost>g.money} onClick={()=>change(()=>chooseEvent(g,i))}>
 <strong>{o.label} {o.cost>0&&' · '+money(o.cost)}</strong><small>{o.detail}</small></button>)}</section>
}

export {Journal} from './Journal'

export function Settings({close,render,quality,setQuality,inside,speakers,...files}:SaveProps&{
 close:()=>void,render:()=>void,quality:boolean,setQuality:(b:boolean)=>void,inside:boolean,speakers?:()=>void,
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
   {room&&<div className="row speaker-policy">
     Café speakers
     {speakers?<button aria-label="Café speakers" onClick={speakers}>
       <b>{room}</b> · House rules <ArrowRight size={16}/>
     </button>:<b>{room}</b>}
   </div>}
 </section>
 <div className="row"><Lightbulb size={17}/> Animated lighting & guests<button className="mini" aria-label="Animated lighting and guests"
    aria-pressed={quality} onClick={()=>setQuality(!quality)}>{quality?'On':'Off'}</button></div>
 {files.recovery===null&&<SaveFiles {...files}/>}
 <button className="solid wide" onClick={close}><Check size={18}/> Done</button></>
}
