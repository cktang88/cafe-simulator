import {useState,useEffect,type ReactNode} from 'react'
import {Footprints,AlarmClock,ArrowLeft,ArrowRight,BellRing,BookOpen,Boxes,Check,ChevronRight,CircleHelp,Cloud,CloudRain,Coffee,Croissant,DoorOpen,HandCoins,Leaf,NotebookTabs, Pause,Play,ReceiptText, ShoppingBag,Snowflake, Sparkles, Star,Store,Sun,SunMedium,Users,Utensils, X, type LucideIcon} from 'lucide-react'
import {Logo,ProductArt} from './Art'
import {formatTime,money,weekday,onDuty,occupied,seats,dismissOrder,orderBlocker,MINUTES_PER_SECOND, type Game,type Order} from './sim'
import {tabs} from './menus'
import type {PanelProps} from './management/common'
import {World,WalkPad} from './World'
import type {View} from './world/room'
import './floor.css'

type Props=PanelProps&{
 room:string,visit:(s:string)=>void,quality:boolean,edit:()=>void,select:(s:string)=>void,ticket?:Order,quick:()=>void,manual:()=>void,
 pause:()=>void,paused:boolean,speed:number,setSpeed:(s:number)=>void,open:()=>void,show:(s:string)=>void,controls:ReactNode
}
const rooms=[
 ['floor','Counter',Store],['bar','Espresso bar',Coffee],['tea','Tea station',Leaf],['kitchen','Kitchen',Croissant],['stock','Stockroom',Boxes]
] as const
const stations:Record<string,[number,number,string,string,LucideIcon][]>={
 floor:[[16,51,'bar','Espresso bar',Coffee],[31,37,'kitchen','Kitchen',Croissant],[14,24,'stock','Stockroom',Boxes],[73,53,'decor','Seating',Users],[85,29,'tea','Tea station',Leaf]],
 bar:[[13,38,'stock','Coffee beans',Boxes],[55,33,'menu','Drink recipes',BookOpen],[85,61,'tea','Tea station',Leaf]],
 tea:[[18,50,'menu','Matcha & tea',Leaf],[56,30,'stock','Ingredients',Boxes],[78,53,'bar','Espresso bar',Coffee]],
 kitchen:[[23,49,'stock','Ingredients',Boxes],[60,35,'bakery','Bake a batch',Croissant],[77,58,'menu','Menu board',BookOpen]],
 stock:[[18,43,'stock','Dry goods',Boxes],[48,46,'finance','Accounts',ReceiptText],[83,42,'stock','Cold storage',Snowflake]]
}
export function Face({id}:{id:number}){
 return <span className="portrait" style={{backgroundImage:'url('+import.meta.env.BASE_URL+'people/portrait'+id+'.webp'+')',backgroundSize:'cover'}}/>
}
function Ticket({game:g,ticket:o,quick,manual,change,go,speed,paused,pause}:Props & {ticket:Order}){
 const [decline,set]=useState(false)
 const remain=Math.max(0,1-(g.time-o.arrivedAt)/o.patience)
 const seconds=Math.ceil(remain*o.patience/MINUTES_PER_SECOND/speed)
 const blocker=orderBlocker(g,o)
 const worker=g.staff.find(s=>s.id===o.assigned)
 const progress=Math.min(100,(g.time-o.startedAt)/o.duration*100)
 const first=g.day===1&&!g.today.served&&!g.today.lost
 return <section className="paper ticket" aria-label="Selected ticket">
 <div className="ticket-heading"><div><span className="eyebrow">{o.regular?'Regular · ':''}{o.persona}</span><h2>{o.customer}</h2></div>
 <div className="method">{o.takeaway?<ShoppingBag size={16}/>:<Utensils size={16}/>}{o.takeaway?'To go':'For here'} {o.party>1?'× '+o.party:''}</div></div>
 <p className="quote">“{o.quote}”</p>
 <div className="patience"><span style={{width:remain*100+'%',background:remain<.25?'#b5452a':remain<.5?'#d2993e':'#528055'}}/></div>
 <div className="remaining"><span>{remain<.25?'About to leave':remain<.5?'Getting impatient':'Happy to wait'}</span> <b>{seconds}s</b></div>
 <div className="items">{o.items.map(item=>{
 const p=g.products.find(p=>p.id===item.productId)!
 return <div key={p.id} className="ordered"><ProductArt product={p} brand={g.brand} size={48}/><div><strong>{item.qty>1?item.qty+' × ':''}{item.name}</strong>
 <small>{[p.temp&&p.temp==='iced'?'Iced':p.temp?'Hot':p.category==='bakery'?'Bakery':'Retail',p.milk==='oat'&&'Oat milk',p.decaf&&'Decaf',p.flavor,p.topping].filter(Boolean).join(' · ')}</small></div>
 <span>{money(item.price*item.qty)}</span></div>})}</div>
 {o.modifier&&<div className="modifier">{o.modifier} {o.total-o.items.reduce((v,p)=>v+p.price*p.qty,0)>.001&&' · +'+money(o.total-o.items.reduce((v,p)=>v+p.price*p.qty,0))}</div>}
 <div className="total"><span>Total</span><b>{money(o.total)}</b></div>
 {decline?<><p>Turn away {o.customer}?</p><div className="row"><button onClick={()=>set(false)}>Keep order</button><button className="mini danger" onClick={()=>change(()=>dismissOrder(g,o.id))}>Decline</button></div></>:<>
 {o.status==='waiting'?blocker?<><p className="problem">{blocker}</p>{!blocker.includes('current order')&&<button className="solid wide" onClick={()=>go('stock')}>Check stock</button>}</>:<>
 <button className="solid wide" onClick={quick}><Coffee size={18}/>Quick prep</button>
 <button className="outline wide" onClick={manual}><Sparkles size={17}/>Make by hand</button></>:
 o.status==='making'?<div className="making">{worker?worker.name+' is preparing':'Preparing'}…<div><span style={{width:progress+'%'}}/></div></div>:
 <button className="solid wide serve" onClick={quick}><HandCoins size={20}/> Serve {o.customer}</button>}
 {paused&&o.status!=='ready'&&<button className="resume-link" onClick={pause}><Play size={14}/>Resume time</button>}
 {o.status==='waiting'&&<button className="decline" onClick={()=>set(true)}>Decline order</button>}
 {first&&o.status==='waiting'&&!blocker&&<p className="first-tip">Quick prep follows the recipe for you. Try making it by hand for extra tips.</p>}
 </>}
 </section>
}

export function Floor(props:Props){
 const {game:g,ticket:o,select,controls,go,quality,edit,room,visit,show,paused,pause,speed,setSpeed,open}=props
 const planning=g.phase==='planning'
 const floor=room==='floor'
 const Weather={Sunny:Sun,Overcast:Cloud,Rain:CloudRain,Heat:SunMedium,Cold:Snowflake}[g.weather]
 
 const hired=g.staff.filter(s=>s.hired&&(planning||onDuty(g,s)))
 const station=(s:string)=>s===room?go(s):rooms.some(([id])=>id===s)?visit(s):go(s)
 const work=room==='kitchen'?'bakery':room==='stock'?'stock':'menu'
 const sceneName=rooms.find(([key])=>key===room)![1]
 const [explore,walk]=useState(false)
 useEffect(()=>{
   const exit=(e:KeyboardEvent)=>{if(e.key==='Escape'&&explore){walk(false);e.stopImmediatePropagation()}}
   window.addEventListener('keydown',exit,true)
   return ()=>window.removeEventListener('keydown',exit,true)
 },[explore])
 return <div className={'floor '+(planning?'planning':'service')+(!floor?' away':'')}>
 <World g={g} view={room as View} ticket={o} explore={explore} paused={paused&&!planning||!!props.tab} quality={quality}/>
 <div className="vignette"/>
 {explore?<WalkPad close={()=>walk(false)}/>:<>
  <header className="hud">
 <button className="brand-tag glass" title="Edit café identity" onClick={edit}><span><Logo brand={g.brand} size={40}/></span><b>{g.brand.name}</b></button>
 <div className="clock glass"><Weather size={21}/><div><span>Day {g.day} · {weekday(g.day).slice(0,3)}</span><strong>{formatTime(g.time)}</strong></div>
 {!planning&&<><button aria-label={paused?'Resume':'Pause'} title="Pause or resume (Space)" onClick={pause}>{paused?<Play size={19} fill="currentColor"/>:<Pause size={18} fill="currentColor"/>}</button>
 <button title="Change game speed" aria-label="Change speed" onClick={()=>setSpeed(speed===1?2:speed===2?4:speed===4?.5:1)}>{speed}×</button></>}</div>
 <div className="stats glass"><button title="Finances" onClick={()=>go('finance')}>{money(g.money)}</button><button title="Rating and reviews" onClick={()=>show('journal')}><Star size={16} fill="#ffd493"/>{g.reputation.toFixed(2)}</button></div>
 {controls}
 </header>
 <div className="side-tools">
 {planning&&<button className="circle glass" aria-label="Walk around" title="Walk around" onClick={()=>walk(true)}><Footprints size={20}/></button>}
 <button className="circle glass" title="How to play" aria-label="How to play" onClick={()=>show('guide')}><CircleHelp size={20}/></button>
 <button className="circle glass" title="Shift journal" aria-label="Shift journal" onClick={()=>show('journal')}><NotebookTabs size={19}/></button>
 {!planning&&g.phase==='open'&&<button className="circle glass" title="Close early" aria-label="Close early" onClick={()=>show('closing')}><DoorOpen size={19}/></button>}
 </div>
 {(planning||!floor)?<>
 <div className="pins">{stations[room].map(([x,y,id,label,Icon])=><button key={label} style={{left:x+'%',top:y+'%'}} onClick={()=>station(id)} className="pin glass"><span><Icon size={17}/></span>{label}</button>)}</div>
 <div className="prepare glass">
 {floor?<><div><span className="eyebrow">{g.weather} · Day {g.day}</span><h2>Before opening</h2><button onClick={()=>go('hours')}><AlarmClock size={15}/>{formatTime(g.openHour*60)} – {formatTime(g.closeHour*60)}<ChevronRight size={14}/></button></div>
 <button className="hero-button" onClick={open}><DoorOpen size={19}/> Open café</button></>:<>
 <div><span className="eyebrow">Behind the counter</span><h2>{sceneName}</h2><button onClick={()=>visit('floor')}><ArrowLeft size={15}/>Back to counter</button></div>
 <button className="hero-button" onClick={()=>go(work)}>{work==='menu'?'Edit menu':work==='stock'?'Manage stock':'Open bakery'}<ArrowRight size={17}/></button></>}
 </div>
 </>:<>
 <div className="shift-status glass"><span><i/>{g.phase==='closing'?'Closing':paused?'Paused':'Open'}</span> <button title="Team on duty" onClick={()=>go('staff')}><Users size={15}/>{hired.length}</button><button title="Occupied seats" onClick={()=>go('decor')}><Utensils size={15}/>{occupied(g)}/{seats(g)}</button><span>{g.today.served} served</span></div>
 {o?<><div className="queue">
 {g.orders.map(q=><button key={q.id} className="glass" aria-pressed={q.id===o.id} onClick={()=>select(q.id)}>
 <Face id={q.portrait}/><span><b>{q.customer}</b><small>{q.status==='ready'?'Ready':q.status==='waiting'?'Waiting':q.assigned==='player'?'In prep':g.staff.find(s=>s.id===q.assigned)?.name}</small></span>
 {q.status==='ready'&&<Check size={16}/>}</button>)}</div>
 <Ticket key={o.id} {...props} ticket={o}/>
 </>:<div className="next glass"><BellRing size={18}/>{g.phase==='closing'?'Closing up':paused?'Service paused':'Next guest in '+Math.max(1,Math.ceil((g.nextArrival-g.time)/MINUTES_PER_SECOND/speed))+'s'}</div>}
 {paused&&<button className="unpause glass" onClick={pause}><Play size={18}/>Resume</button>}
 </>}
 <nav className="dock glass" aria-label="Manage café">
 {tabs.map(([id,label,Icon])=><button key={id} onClick={()=>go(id)}><Icon size={23} strokeWidth={1.7}/><span>{label}</span>{id==='bakery'&&g.batches.length>0&&<i/>}</button>)}
 </nav>
 </>}
 </div>
}
