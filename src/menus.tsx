import { useState } from 'react'
import { SwatchBook,Wrench,BookOpen,Boxes,Users,Shirt,Clock3,Armchair,Croissant,Megaphone,ChartNoAxesCombined,Star,ArrowRight, X, Sun, Music,SkipForward,Lightbulb, Check,Download, ChevronLeft, Store, BookHeart } from 'lucide-react'
import {type Game, formatTime, money, weekday, profit, spending, restockQuote, chooseEvent, available} from './sim'
import {sound,playlist} from './audio'
import {Logo,art} from './Art'
import type {PanelProps} from './management/common'
import Management from './management'
import type {Save} from './state'

export const tabs=[
 ['menu','Menu',BookOpen],['bakery','Bakery',Croissant],['merch','Merch',Shirt],['stock','Stock',Boxes],['staff','Team',Users],['decor','Décor',Armchair],['marketing','Ads',Megaphone],['hours','Hours',Clock3],['finance','Finance',ChartNoAxesCombined],['equipment','Gear',Wrench]
] as const
export function Desk(props:PanelProps & {finish:()=>void,back:()=>void,editing:boolean}){
 const {tab,game:g,setup,go,back,finish,editing}=props
 const enabled=g.products.filter(p=>p.enabled)
 const ready=enabled.filter(p=>available(g,p)>0)
 return <div className={'overlay desk-overlay'+(setup?' setup':'')}>
 <section className="desk paper" role="dialog" aria-label={setup?'Set up your menu':'Management'}>
 <header>
 {setup?<><button className="round" onClick={back} aria-label="Back to identity"><ChevronLeft/></button><div><span className="eyebrow">02 / 02 · {g.brand.name}</span><h2>Set up your menu</h2></div></>:<>
 <Logo brand={g.brand} size={43}/><div><span className="eyebrow">{g.brand.name}</span><h2>{({menu:'Menu board',bakery:'Bakery',stock:'Stockroom',merch:'Merchandise',staff:'Your team',decor:'Floor & décor',hours:'Opening hours',equipment:'Equipment',finance:'Finances',marketing:'Advertising'} as Record<string,string>)[tab]}</h2></div></>}
 <span className="cash">{money(g.money)}</span>
 {!setup&&<button onClick={()=>go('')} className="round" aria-label="Close panel"><X size={20}/></button>}
 </header>
 <nav className="tabs">{tabs.slice(0,setup?3:undefined).map(([id,label,Icon])=><button key={id} aria-pressed={id===tab} onClick={()=>go(id)}><Icon size={17}/>{label}</button>)}</nav>
 <Management {...props}/>
 {setup&&<footer><span>{ready.length} ready to sell · {enabled.filter(p=>p.special).length} special{enabled.filter(p=>p.special).length===1?'':'s'}</span>
 <button className="setup-design" disabled={editing} onClick={()=>go('studio')}><SwatchBook size={18}/>Design studio</button>
 <button className="solid" onClick={finish} disabled={editing||!ready.length}>{editing?'Finish editing':!ready.length?'Add an item':'Enter café'}<ArrowRight size={17}/></button></footer>}
 </section></div>
}

export function Report({game:g,advance}:{game:Game,advance:()=>void}){
 const l=g.today
 const best=Object.entries(l.byProduct).sort((a,b)=>b[1]-a[1])[0]
 const reviews=g.log.filter(x=>x.day===g.day&&x.kind==='review')
 return <section className="paper sheet report">
 <span className="eyebrow">{weekday(g.day)} · Day {g.day}</span><h2>Closing time</h2>
 <div className="recap"><div><b>{l.served}</b>Served</div><div><b>{l.lost}</b>Lost</div><div><b><Star size={17}/>{g.reputation.toFixed(2)}</b>Rating</div></div>
 {([['Sales',l.sales],['Tips',l.tips],['Rent & payroll',-l.rent-l.wages],['Stock & other spend',-(spending(l)-l.rent-l.wages)],['Cash flow',profit(l)],['Cash balance',g.money]] as const).map(([label,val])=><div className="row" key={label}>{label}<b>{money(val)}</b></div>)}
 {Object.entries(l.lostByReason).length>0&&<p>Lost orders · {Object.entries(l.lostByReason).map(([reason,n])=>reason+' '+n).join(' · ')}</p>}
 {best&&<p>Best seller · {l.productNames[best[0]]??g.products.find(p=>p.id===best[0])?.name} × {best[1]}</p>}
 {!!l.waste&&<p>Waste cost {money(l.waste)}. Try baking smaller batches.</p>}
 {reviews.length>0&&<blockquote>{reviews[0].text}</blockquote>}
 {g.autoRestock&&<p>Next morning’s supply order · {money(restockQuote(g))}</p>}
 <button className="solid wide" onClick={advance}>Start day {g.day+1} <ArrowRight size={18}/></button>
 </section>
}

export function Situation({game:g,change}:Pick<PanelProps,'game'|'change'>){
 const e=g.event!
 return <section className="paper sheet situation"><span className="eyebrow">Day {g.day} · {formatTime(g.time)} · Paused</span>
 <h2>{e.title}</h2><p>{e.description}</p>{e.options.map((o,i)=><button className="choice" key={i} disabled={o.cost>0&&o.cost>g.money} onClick={()=>change(()=>chooseEvent(g,i))}>
 <strong>{o.label} {o.cost>0&&' · '+money(o.cost)}</strong><small>{o.detail}</small></button>)}</section>
}
export function Journal({g}:{g:Game}){
 const [page,set]=useState('all')
 const entries=g.log.filter(e=>page==='all'||e.kind===page)
 return <><h2>Shift journal</h2><div className="filters">{['all','review','loss','sale','regulars'].map(x=><button key={x} aria-pressed={x===page} onClick={()=>set(x)}>{x}</button>)}</div>
 {page==='regulars'?Object.keys(g.regulars).length?Object.entries(g.regulars).sort((a,b)=>b[1]-a[1]).map(([name,n])=><div className="entry" key={name}><b>{name} · {n} visits</b><span>Last visit on day {g.visits[name]?.day} · {g.visits[name]?.rating}★<br/>{g.products.find(p=>p.id===g.visits[name]?.favorite)?.name}</span></div>):<p>Serve your first customer to start a guest book.</p>:entries.length?entries.map((l,i)=><div key={i} className={'entry '+l.kind}><b>Day {l.day} · {formatTime(l.time)}</b>{l.text}</div>):<p>No entries yet. Open the café to welcome your first guests.</p>}</>
}
export function Settings({save,reset,close,notify,render,quality,setQuality}:{save:Save,reset:()=>void,close:()=>void,notify:(s:string)=>void,render:()=>void,quality:boolean,setQuality:(b:boolean)=>void}){
 const [confirm,set]=useState(false)
 const update=()=>{sound.save();render()}
 return <><span className="eyebrow">Café Days</span><h2>Settings</h2>
 <div className="row"><b>Sound</b><button className="mini" onClick={()=>{sound.enabled=!sound.enabled;update()}}>{sound.enabled?'On':'Off'}</button></div>
 <div className="row"><Music size={18}/> {playlist[sound.current()]}<button className="round" title="Next track" onClick={sound.next}><SkipForward size={17}/></button></div>
 {(['volume','ambience'] as const).map(k=><label className="row" key={k}>{k==='volume'?'Music':'Café sounds'}<input type="range" min="0" max="1" step=".01" value={sound[k]} onChange={e=>{sound[k]=+e.target.value;update()}}/></label>)}
 <div className="row"><Lightbulb size={17}/> Animated lighting & guests<button className="mini" onClick={()=>setQuality(!quality)}>{quality?'On':'Off'}</button></div>
 <p>Progress saves automatically on this device. The clock pauses in panels and when you switch tabs.</p>
 {save.stage!=='identity'&&<><button className="choice" onClick={()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(save)],{type:'application/json'}))
 a.download='cafe-days-'+save.game.day+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);notify('Save exported')
 }}><strong><Download size={16}/> Export save</strong></button>
 {!confirm?<button className="choice" onClick={()=>set(true)}><strong><Store size={16}/> Start a new café</strong></button>:<><p>Replace this café and all its saved progress?</p><div className="row"><button onClick={()=>set(false)}>Keep café</button><button className="mini danger" onClick={reset}>Replace saved game</button></div></>}</>}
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
