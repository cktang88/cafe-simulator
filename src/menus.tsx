import { useState } from 'react'
import { Music, SkipForward, Lightbulb, Check, BookHeart } from 'lucide-react'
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
export function Journal({g}:{g:Game}){
 const [page,set]=useState('all')
 const entries=g.log.filter(e=>page==='all'||e.kind===page)
 return <><h2>Shift journal</h2><div className="filters">{['all','review','loss','sale','regulars'].map(x=><button key={x} aria-pressed={x===page} onClick={()=>set(x)}>{x}</button>)}</div>
 {page==='regulars'?Object.keys(g.regulars).length?Object.entries(g.regulars).sort((a,b)=>b[1]-a[1]).map(([name,n])=><div className="entry" key={name}><b>{name} · {n} visits</b><span>Last visit on day {g.visits[name]?.day} · {g.visits[name]?.rating}★<br/>{g.products.find(p=>p.id===g.visits[name]?.favorite)?.name}</span></div>):<p>Serve your first customer to start a guest book.</p>:entries.length?entries.map((l,i)=><div key={i} className={'entry '+l.kind}><b>Day {l.day} · {formatTime(l.time)}</b>{l.text}</div>):<p>No entries yet. Open the café to welcome your first guests.</p>}</>
}
export function Settings({close,render,quality,setQuality,...files}:SaveProps&{close:()=>void,render:()=>void,quality:boolean,setQuality:(b:boolean)=>void}){
 const update=()=>{sound.save();render()}
 return <><span className="eyebrow">Café Days</span><h2>Settings</h2>
 {files.recovery!==null&&<SaveFiles {...files}/>}
 <div className="row"><b>Sound</b><button className="mini" onClick={()=>{sound.enabled=!sound.enabled;update()}}>{sound.enabled?'On':'Off'}</button></div>
 <div className="row"><Music size={18}/> {playlist[sound.current()]}<button className="round" title="Next track" onClick={sound.next}><SkipForward size={17}/></button></div>
 {(['volume','ambience'] as const).map(k=><label className="row" key={k}>{k==='volume'?'Music':'Café sounds'}<input type="range" min="0" max="1" step=".01" value={sound[k]} onChange={e=>{sound[k]=+e.target.value;update()}}/></label>)}
 <div className="row"><Lightbulb size={17}/> Animated lighting & guests<button className="mini" onClick={()=>setQuality(!quality)}>{quality?'On':'Off'}</button></div>
 {files.recovery===null&&<SaveFiles {...files}/>}
 <button className="solid wide" onClick={close}><Check size={18}/> Done</button></>
}

export function Guide(){
 return <><BookHeart size={26}/><h2>Behind the bar</h2>
 <h3>Before opening</h3><p>Set your prices, pick up to three specials and check your hours. Ready-made recipes and supplies are included. Bake before opening for instant batches, or let them cook during service.</p>
 <h3>At the counter</h3><p>Select a ticket and choose Quick prep to follow the recipe automatically. Make by hand lets you time each step for better tips. Serve before the patience bar empties. Orders spend ingredients as soon as preparation begins.</p>
 <h3>Managing the rush</h3><p>Hire a team member to prepare and serve tickets automatically during their shift. The journal records sales, lost orders and customer reviews. Opening a panel pauses time.</p>
 <h3>Staying profitable</h3><p>Wholesale deliveries cost cash up front. Check the stockroom for expiration dates and adjust refill targets. Wages, rent and interest are collected at closing. Return guests remember their favorite orders.</p>
 <p>Space pauses service. Enter starts quick prep or serves the selected order. Escape closes a panel. Use the clock to change speed.</p></>
}
