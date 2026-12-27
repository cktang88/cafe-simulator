import {HourProgress,PlayLength} from './FocusHour'
import {lull,minutesPerSecond,skipLull} from './sim/featured'
import {phoneStatus} from './sim/phone'
import {atRegister,collectAt,awaitingPickup,missed,queueLabel,registerLine} from './sim/checkout'
import {onRota} from './sim/week'
import type {Receipt} from './farewell'
import {StationPractice} from './StationPractice'
import {lineRequest,upcharge} from './sim/round'
import {barBatch,barBlocker,barStage,takeLine} from './sim/barFlow'
import {ownerMinutes} from './sim/tasting'
import {guestPhoto} from './guestPhoto'
import {useState,useEffect,useLayoutEffect,useRef,type ReactNode} from 'react'
import {ScanEye,FastForward,Layers,BookMarked,MessageCircleWarning,SwatchBook,Footprints,Armchair,ArrowLeft,ArrowRight,BellRing,BookOpen,Boxes,Check,ChevronRight,CircleHelp,Cloud,CloudRain,Coffee,Croissant,DoorOpen,HandPlatter,Leaf,NotebookTabs, Pause,Play,ReceiptText, ShoppingBag,Snowflake, Sparkles, Star,Store,Sun,SunMedium,Users,Utensils,Wrench,X} from 'lucide-react'
import {Logo,ProductArt} from './Art'
import {formatTime,money,weekday,onDuty,occupied,seats,dismissOrder,orderBlocker,ownerUntil,type Game,type Order} from './sim'
import {tabs} from './menus'
import type {PanelProps} from './management/common'
import {Backroom} from './Backroom'
import {openingAction} from './backroomAdvice'
import type {BackFocus} from './world/backView'
import {World} from './World'
import {WalkPad} from './WalkPad'
import type {Spot} from './world/places'
import type {View} from './world/room'
import './floor.css'
import './handoff.css'
import './focusHour.css'
import {CounterCaption,Speaker} from './Conversation'
import {amountDue,discount} from './sim/cupCheck'
import {remedies} from './sim/remake'
import {nextSeconds} from './quietPace'

type Props=PanelProps&{
 playback:number,stopFast:()=>void,exploring:(walking:boolean)=>void,
 setup?:boolean
 lastPickup?:{id:string;receipt:Receipt;presented:boolean;shown:(id:string)=>void;finish:()=>void}
 opening?:string,entered:()=>void,
 speaker?:string,notice?:{text:string;receipt?:Receipt},
 handoff:(order:Order,asIs?:boolean)=>void,pass:(order:Order)=>void,
 call:(order:Order)=>void,batch:()=>void,take:()=>void,
 room:string,back:BackFocus|null,setBack:(focus:BackFocus|null)=>void,visit:(s:string)=>void,quality:boolean,edit:()=>void,select:(s:string)=>void,ticket?:Order,quick:()=>void,manual:()=>void,
 pause:()=>void,paused:boolean,speed:number,setSpeed:(s:number)=>void,open:()=>void,show:(s:string)=>void,controls:ReactNode
}
const rooms=[
 ['floor','Counter',Store],['bar','Espresso bar',Coffee],['tea','Tea station',Leaf],['kitchen','Kitchen',Croissant],['stock','Stockroom',Boxes]
] as const
function DrinkBar({game,room,visit,go}:Pick<Props,'game'|'room'|'visit'|'go'>){
 const tea=room==='tea'
 const label=tea?'Espresso bar':'Tea station'
 const Next=tea?Coffee:Leaf
 const condition=Math.floor(game.equipment[tea?'prep':'espresso'].condition)
 const ingredient=tea?'matcha':'beans'
 return <nav aria-label="At the bar" className="behind drink-tools">
   <button title={label} aria-label={label} onClick={()=>visit(tea?'bar':'tea')}>
     <Next size={17}/><span>{label}</span><span className="compact">{tea?'Espresso':'Tea'}</span>
   </button>
   <button onClick={()=>go('menu')} aria-label="Drink recipes">
     <BookOpen size={17}/><span>Drink recipes</span><span className="compact">Recipes</span>
   </button>
   <button onClick={()=>go('visit:stock/'+ingredient)} aria-label={tea?'Matcha stock':'Coffee beans'}>
     <Boxes size={17}/><span>{tea?'Matcha stock':'Coffee beans'}</span><span className="compact">{tea?'Matcha':'Beans'}</span>
   </button>
   <button className="seat-plan" title={'Equipment · '+condition+'% condition'} aria-label="Equipment"
     aria-description={condition+'% condition'} onClick={()=>go('equipment')}>
     <Wrench size={17}/><span>Gear · {condition}%</span><span className="compact">{condition}%</span>
   </button>
 </nav>
}
function Destinations({game,visit,go}:Pick<Props,'game'|'visit'|'go'>){
 const count=seats(game)
 const label=count?count+(count===1?' seat':' seats'):'Add seats'
 const detail=label+' · Edit floor plan'+(game.house?.service==='takeaway'?' · Takeaway only':'')
 return <nav aria-label="Workrooms and seating" className="behind">
   {rooms.slice(1).map(([id,name,Icon])=><button key={id} onClick={()=>visit(id)} aria-label={name} title={name}>
      <Icon size={17}/><span>{name}</span>
      <span className="compact">{id==='tea'?'Tea':id==='bar'?'Espresso':name}</span>
   </button>)}
   <button className="seat-plan" onClick={()=>go('decor')} aria-label="Seating" aria-description={detail} title={detail}>
     <Armchair size={18}/>{label}
   </button>
 </nav>
}
function Hour({value}:{value:number}){
 const [hour,period]=formatTime(value*60).split(' ')
 return <><strong>{parseInt(hour,10)}</strong><small> {period}</small></>
}

export function Face({id,name}:{id:number;name:string}){
 return <span className="portrait" aria-hidden="true" data-initial={name[0]}>
   <img src={guestPhoto(id,name)} alt=""/>
 </span>
}
// Time spent in the line is different from time spent on the bar. A
// guest who has paid can collect at their own pace, even on a busy day.
function waitingLong(g:Game,o:Order){
 return atRegister(o)&&g.time-o.arrivedAt>.72*o.patience
}
function freshness(g:Game,o:Order){
 if(missed(g,o))return 'Missed the call'
 if(o.calledBackAt!==undefined)return 'On the way'
 if(o.missedCall)return 'No answer yet'
 const minutes=Math.max(0,Math.floor(g.time-o.readyAt))
 if(!minutes)return o.assigned==='player'&&o.paid!==undefined?'Name called':'Just ready'
 const p=g.products.find(p=>p.id===o.items[0].productId)
 if(!p?.temp)return 'At pickup'
 if(minutes>=4)return p.temp==='hot'?'Cooling':'Ice melting'
 return minutes+' min on the bar'
}

function secondsToFinish(g:Game,o:Order,speed:number){
 return Math.max(1,Math.ceil((o.readyAt-g.time)/minutesPerSecond(g)/speed))
}

// A small label can drop a surname only if no names on the rail collide.
function labelFor(g:Game,o:Order){
 const name=o.customer.split(' ')[0]
 const repeated=g.orders.some(q=>q!==o&&q.customer.split(' ')[0]===name)
 return repeated&&o.customer!==name?name[0]+'. '+o.customer.split(' ')[1]:name
}

function groupNumbers(g:Game,o:Order){
 return o.status==='making'&&o.bar?o.bar
   .filter(j=>j.tool==='group'&&j.from<=g.time&&j.to>g.time)
   .map(j=>j.lane+1).sort():[]
}
function stageLabel(g:Game,o:Order){
 const groups=groupNumbers(g,o)
 if(groups.length>1)return 'Groups '+groups.join(' + ')
 return groups.length?'Pulling · Group '+groups[0]:barStage(g,o)
}

function Feedback({notice,walking=false}:{notice:NonNullable<Props['notice']>;walking?:boolean}){
 const {text,receipt:r}=notice
 return <div className={'toast service-toast'+(walking?' walking':'')+(r?' sale':'')} role="status">
   {r?<><b>{text}</b>
     <small>
       <span aria-label={r.rating+' stars'}>{r.rating}<Star size={11} fill="currentColor" aria-hidden/></span>
       <span>{money(r.price)}</span>
       {r.tip>0&&<span>+{money(r.tip)} tip</span>}
     </small>
   </>:text}
 </div>
}

function pinnedPickup(g:Game,ticket:Order|undefined){
 // A complaint gets the first spot, then the next scheduled collection.
 let next:Order|undefined
 for(const o of g.orders){
   if(o===ticket||o.status!=='ready'||o.assigned!=='player')continue
   if(awaitingPickup(g,o)&&o.calledBackAt!==undefined)continue
   const at=remedies(g,o)||missed(g,o)?o.readyAt:collectAt(o)
   if(!next||at<(remedies(g,next)||missed(g,next)?next.readyAt:collectAt(next)))next=o
 }
 return next
}

function Handoff({game:g,ticket,handoff}:Props){
 const order=pinnedPickup(g,ticket)
 if(!order)return null
 const method=order.takeaway?'To go':'For here'
 const recall=awaitingPickup(g,order)
 const issue=!recall&&remedies(g,order)
 const label=recall?'Call '+order.customer+' again':issue?'Check '+order.customer+'’s drink':'Serve '+order.customer
 const other=ticket?.status==='ready'
 return <button key={order.id} className="handoff"
   data-issue={issue?true:undefined} aria-keyshortcuts="Shift+Enter"
   title={label+' (Shift + Enter)'}
   aria-label={label} aria-description={[method,order.paid!==undefined&&'Paid',freshness(g,order)].filter(Boolean).join(' · ')}
   onClick={()=>handoff(order)}>
   <span>{recall?'Call again':issue?'Check cup':other?'Also ready':'Serve'} <small aria-hidden="true">⇧↵</small></span>
   <b data-long={order.customer.length>=9||undefined}>{order.customer}</b>
 </button>
}
function Ticket({game:g,ticket:o,tray,line,quick,batch,take,call,manual,change,go,speed,show,paused,pass,handoff,select,pause}:Props & {ticket:Order;tray:Order[];line:Order[]}){
 const [decline,set]=useState(false)
 const declineAction=useRef<HTMLButtonElement>(null)
 const returning=useRef(false)
 const paid=o.paid!==undefined
 const phone=o.pickupAt!==undefined
 const scheduled=phoneStatus(g,o)
 const checking=o.checkoutAt!==undefined
 const choosing=atRegister(o)
 const waiting=registerLine(g)
 const place=waiting.indexOf(o)
 const behind=choosing&&place>0
 const confirm=decline&&choosing
 useLayoutEffect(()=>{
   if(!confirm){
     if(returning.current)declineAction.current?.focus({preventScroll:true})
     returning.current=false
     return
   }
   returning.current=true
   const key=(e:KeyboardEvent)=>{
     if(e.defaultPrevented||e.isComposing||document.querySelector('.overlay,.hands,.walk-controls'))return
     // A click on blank space leaves the page itself focused. Never let
     // Enter start preparation behind the confirmation in that state.
     if(e.key==='Escape'||e.key==='Enter'&&e.target===document.body){
       e.preventDefault()
       set(false)
     }
   }
   window.addEventListener('keydown',key,true)
   return ()=>window.removeEventListener('keydown',key,true)
 },[confirm])
 const lines=useRef<HTMLDivElement>(null)
 const [overflow,showOverflow]=useState(false)
 useEffect(()=>{
   const el=lines.current!
   const update=()=>showOverflow(el.scrollHeight-el.scrollTop>el.clientHeight+1)
   const size=new ResizeObserver(update)
   size.observe(el)
   size.observe(el.firstElementChild!)
   el.addEventListener('scroll',update)
   return ()=>{size.disconnect();el.removeEventListener('scroll',update)}
 },[])
 const mixed=o.items[0].qty<o.party
 const extra=upcharge(o.modifier)*o.items[0].qty
 const elapsed=Math.max(0,Math.floor(g.time-o.arrivedAt))
 const late=waitingLong(g,o)
 const blocker=orderBlocker(g,o)
 const multiple=tray.length>1&&!behind
 const names=multiple?tray.map(q=>q.customer).join(', '):''
 const full=choosing&&barBlocker(g,o)
 const all=choosing&&!behind&&line.length>tray.length
 const takeTitle='Charge '+line.map(q=>q.customer).join(', ')+'. Start each order as space opens. (A)'
 const making=g.orders.filter(q=>q.assigned==='player'&&q.status==='making')
 const next=making.reduce<Order|undefined>((a,b)=>!a||b.readyAt<a.readyAt?b:a,undefined)
 const recall=awaitingPickup(g,o)
 const returningToBar=recall&&o.calledBackAt!==undefined
 const issue=!recall&&remedies(g,o)
 // A live till action on a paid slip belongs to someone else. Put its
 // charge inside the button and keep the current total with its status.
 const incoming=!choosing&&!issue&&!o.remedy&&line.length>0
 const lineAmount=incoming?money(line.reduce((sum,q)=>sum+amountDue(q),0)):''
 const until=ownerUntil(g,o)
 const queued=o.passed&&g.staff.some(person=>onDuty(g,person))
 const handover=until?Math.ceil((until-g.time)/minutesPerSecond(g)/speed):0
 const worker=g.staff.find(s=>s.id===o.assigned)
 // At a shared bench the ticket owner can be different from the person
 // operating the tap or boxing the pastry in the live view.
 const team=worker&&g.staff.some(s=>s!==worker&&onDuty(g,s))
 const cashier=o.till&&g.staff.find(s=>s.id===o.till?.id)?.name.split(' ')[0]
 const progress=Math.min(100,(g.time-o.startedAt)/o.duration*100)
 const preparationTime=secondsToFinish(g,o,speed)
 const tuned=choosing&&ownerMinutes(g,o)<o.duration
 const firstPrep=g.day===1&&!g.today.served&&!g.today.lost&&choosing&&!behind&&!blocker&&!until
 const number=o.id.slice(o.id.lastIndexOf('-')+1).padStart(3,'0')
 return <div className="order-slip">
 <div className="check-clip" aria-hidden="true"/>
 <section className="ticket" data-owner={until?true:undefined} data-issue={issue?true:undefined} data-length={Math.min(3,o.items.length)} aria-label="Selected ticket">
 <div className="order-id"><span>ORDER Nº {number}</span><span>{formatTime(o.arrivedAt)}</span></div>
 <div className="ticket-heading"><div><span className="eyebrow">{o.regular?'Visit '+((g.regulars[o.customer]??0)+1)+' · ':''}{o.persona}</span><h2><Speaker game={g} order={o} open={()=>show('talk')}/></h2></div>
 <div className="method">{o.takeaway?<ShoppingBag size={16}/>:<Utensils size={16}/>}{o.preorder||phone?'Pickup':o.takeaway?'To go':'For here'} {o.party>1?'× '+o.party:''}</div></div>

 <div className="remaining" data-paid={paid||undefined} data-late={late||undefined}>
   <span>{phone?'Due '+formatTime(o.pickupAt!):checking?'Checking out':paid?<><Check size={13} strokeWidth={3}/>Paid</>:
     until?<><Star size={12} fill="currentColor"/> Yours{paused?'':' for '+handover+'s'}</>:
     queued?'Passed to team':firstPrep&&!confirm&&!multiple&&!late?
       <span className="first-payment"><span>{queueLabel(place)}</span><span>Prep takes payment</span></span>:
     choosing?queueLabel(place):'Pay at pickup'}{incoming&&' '+money(amountDue(o))}</span>
   <b>{scheduled??(o.status==='making'?'Ready ~'+formatTime(Math.ceil(o.readyAt)):
     o.status==='ready'?issue?'Check the cup':freshness(g,o):
     checking?'In line · '+Math.max(1,Math.ceil((o.checkoutAt!-g.time)/minutesPerSecond(g)/speed))+'s':
     paid?o.batchAt?'Starting together':'In the prep line':elapsed?'Waiting '+elapsed+' min':'Just arrived')}</b>
 </div>
 <div className="ticket-lines" ref={lines} aria-label="Order items" role="list">
 <div className="items">{o.items.map((item,index)=>{
 const p=g.products.find(p=>p.id===item.productId)!
 const request=mixed?lineRequest(o,index):''
 const shared=p.category==='bakery'&&o.party>1&&item.qty===1&&!o.takeaway
 const kind=p.temp==='iced'?'Iced':p.temp?'Hot':shared?'To share':p.category==='bakery'?'Bakery':'Retail'
 const details=[request!=='Extra hot'&&kind,p.milk==='oat'&&request!=='Oat milk'&&'Oat milk',
   p.decaf&&request!=='Decaf'&&'Decaf',p.flavor,p.topping].filter(Boolean).join(' · ')
 return <div key={p.id+'/'+request} className="ordered" role="listitem"><ProductArt product={p} brand={g.brand} size={48}/><div><strong>{item.qty>1?item.qty+' × ':''}{item.name}</strong>
 <small>{request&&<b>{request}</b>}{request&&details&&' · '}{details}</small></div>
 <span className="price">{money((item.price+upcharge(request))*item.qty)}</span></div>})}</div>
 </div>
 {overflow&&<button className="ticket-more" onClick={()=>lines.current?.scrollBy({top:lines.current.clientHeight*.75,behavior:'smooth'})}>More items below ↓</button>}
 {!mixed&&o.modifier&&<div className="modifier"><span>{o.modifier}</span>{extra>.001&&<span className="price">+{money(extra)}</span>}</div>}
 <div className="total">{confirm?<span className="turn-away" id="turn-away">Turn away {o.customer}?</span>:issue?
   <button className="as-is" onClick={()=>handoff(o,true)}>Serve anyway</button>:
   o.remedy==='credit'?<span className="adjusted">25% off one · −{money(discount(o))}</span>:
   o.remedy==='remake'?<span>Fresh cup</span>:until&&!decline?
   <button className="pass-ticket" onClick={()=>pass(o)}><Users size={14}/>Pass to team</button>:
   incoming?<button className="take-line take-next" title={takeTitle} aria-description={takeTitle} aria-keyshortcuts="A" onClick={take}>
     <Layers size={13}/><span>{line.length===1?'Take '+line[0].customer:'Take all '+line.length}</span>
     <b>{lineAmount}</b>
   </button>:all&&!full?<button className="take-line" title={takeTitle} aria-keyshortcuts="A" onClick={take}>
     <Layers size={13}/>{line.length===1?'Take order':'Take all '+line.length}
   </button>:o.status==='waiting'&&next?<button className="in-progress" onClick={()=>select(next.id)}
     title={'Next up · '+next.customer} aria-description={'Show '+next.customer+'’s ticket'}>
     <Coffee size={14}/>{making.length} in prep<ChevronRight size={12}/>
   </button>:<span>Total</span>}
 {choosing&&!decline&&<button className="decline" ref={declineAction} onClick={()=>set(true)}>Decline order</button>}
 {!incoming&&<b>{money(amountDue(o))}</b>}</div>
 <div className="ticket-buttons">
 {confirm?<div key="confirm-refusal" className="refusal" role="group" aria-labelledby="turn-away">
   <button className="outline" autoFocus onClick={()=>set(false)}>Keep order</button>
   <button onClick={()=>change(()=>dismissOrder(g,o.id))}>Decline</button>
 </div>:<>
 {scheduled?<div className="accepted">
   <ShoppingBag size={17}/>{o.status==='packed'?'Pay at pickup':'Auto prep · Pay at pickup'}
 </div>:o.status==='waiting'?(checking||paid)&&paused?
 <button className="solid wide" onClick={pause} aria-label="Resume service">
   <Play size={15} fill="currentColor"/>{paid?'Resume prep':'Resume checkout'}
 </button>:paid?
 <div className="accepted"><Coffee size={17}/>Prep starts automatically</div>:
 checking?<div className="accepted"><Layers size={17}/>{cashier?cashier+' is taking payment':o.ownerPrep?'Taking payment':'Taking the line in order'}</div>:
 behind?<div className="prep-options queue-options">
   <button className="solid wide" onClick={()=>select(waiting[0].id)} title={waiting[0].customer}>
     <ArrowRight size={15}/>Go to till
   </button>
   {!!line.length&&<button className="outline wide" onClick={take} title={takeTitle} aria-keyshortcuts="A">
     <Layers size={15}/>{line.length===1?'Take order':'Take all '+line.length}
   </button>}
 </div>:
 full&&all?<button className="solid wide take-orders" onClick={take} title={takeTitle} aria-keyshortcuts="A">
   <Layers size={17}/>{line.length===1?'Take order':'Take orders · '+line.length}
 </button>:blocker?<><p className="problem">{blocker}</p><button className="solid wide" onClick={()=>go('stock')}>Check stock</button></>:<>
 <div className="prep-options" data-batch={multiple||undefined}>
 <button className="solid wide" onClick={quick} aria-label="Quick prep" title={tuned?'Dialed in · Less prep time on this drink':undefined}>
   <Coffee size={18}/>Quick prep{tuned&&<small className="dialed">Dialed in</small>}
 </button>
 {multiple&&<button key={names} className="solid wide batch" onClick={batch} aria-keyshortcuts="B"
     aria-label={'Start '+tray.length+' orders'} aria-description={names} title={'Start '+names+' (B)'}>
   <span><Layers size={15}/>Start {tray.length}</span>
   <small>+ {tray.slice(1).map(q=>labelFor(g,q)).join(', ')}</small>
 </button>}
 <button className="outline wide" onClick={manual} aria-label="Make by hand">
   <Sparkles size={17}/><span>Make by hand</span><span className="short">By hand</span>
 </button>
 </div></>:
 o.status==='making'?<div className="making">
   <span><strong>{team?(o.remedy?'Remake':'Lead')+' · '+worker.name:
     worker?worker.name+(o.remedy?' is remaking one drink…':' is preparing…'):(o.remedy?'Remaking one drink':stageLabel(g,o))+'…'}</strong>
     {paused?<button className="start-clock" aria-label="Resume preparation" onClick={pause}>
       <Play size={11} fill="currentColor"/>Resume
     </button>:<b>{preparationTime}s</b>}
   </span>
   <div role="progressbar" aria-label="Preparation" aria-valuenow={Math.round(progress)}><span style={{width:progress+'%'}}/></div>
 </div>:
 returningToBar?<button className="outline wide" onClick={pause} disabled={!paused}>
   {paused?<><Play size={16}/> Resume pickup</>:'Collecting order…'}
 </button>:
 recall?<button className="solid wide recall" onClick={()=>call(o)} aria-keyshortcuts="R"
   title={'Call '+o.customer+' again (R)'} aria-label={'Call '+o.customer+' again'}>
   <BellRing size={16}/>Call {o.customer} again
 </button>:
 issue?<button className="solid wide check-cup" onClick={()=>show('talk')}><Coffee size={18}/>Check drink</button>:
 <div className="ready-actions">
   <button className="solid wide serve" onClick={quick}><HandPlatter size={19}/> Serve {o.customer}</button>
   <button className="outline wide recall" onClick={()=>call(o)}
     aria-keyshortcuts="R" title={'Call '+o.customer+' again (R)'} aria-label={'Call '+o.customer+' again'}>
     <BellRing size={16}/>Call again
   </button>
 </div>}
 {firstPrep&&<p className="first-tip">Prep takes payment. Guests collect when called.</p>}
 </>}
 </div>
 </section></div>
}

function NextArrival({game:g,paused,speed,playback,stopFast,change}:Props){
 if(g.phase==='closing')return <div className="next">Closing up</div>
 const quiet=lull(g)
 if(!quiet||paused)return <div className="next">{g.nextArrival>=g.closeHour*60?'No more walk-ins':'Service paused'}</div>
 const rate=minutesPerSecond(g)*speed
 const time=nextSeconds(g,speed,playback)
 const label=quiet.walkIn?'Next guest in '+time+'s':quiet.until<g.closeHour*60?'Hour ends in '+time+'s':'No more walk-ins'
 const skip=quiet.stop-g.time>2.5*rate
 return <div className="next">
   <BellRing size={16}/>{label}
   {speed!==playback?<button aria-label="Turn off quiet time speedup" title="Back to normal speed" onClick={stopFast}>
     <FastForward size={16}/>Auto {playback}×
   </button>:skip&&<button aria-label="Skip quiet time" title="Skip quiet time" onClick={()=>change(()=>skipLull(g))}>
     <FastForward size={16}/>Skip
   </button>}
 </div>
}

export function Floor(props:Props){
 const {game:g,ticket:o,select,controls,go,quality,edit,room,visit,show,paused,pause,speed,setSpeed,open}=props
 const {back,setBack}=props
 const receipt=props.notice?.receipt
 const workshop=room==='stock'||room==='kitchen'
 const planning=g.phase==='planning'
 const held=!planning&&workshop&&back?.bay!=='oven'
 const floor=room==='floor'
 const action=planning&&floor&&!back&&openingAction(g)
 const Weather={Sunny:Sun,Overcast:Cloud,Rain:CloudRain,Heat:SunMedium,Cold:Snowflake}[g.weather]
 
 const hired=g.staff.filter(s=>planning?onRota(g,s):onDuty(g,s))
 const preferred=g.orders.find(order=>ownerUntil(g,order)!==null)
 const choosing=floor&&o&&atRegister(o)
 const tray=choosing&&registerLine(g)[0]===o?barBatch(g,o):[]
 // The till stays within reach when the selected ticket is already on
 // the bar or waiting at pickup. Don't pull work back from a teammate.
 const head=choosing?o:floor?g.orders.find(q=>atRegister(q)&&!q.passed):undefined
 const line=head?takeLine(g,head):[]
 const rail=useRef<HTMLDivElement>(null)
 const position=o?g.orders.indexOf(o):-1
 const nextTicket=(delta:number)=>{
   if(position<0||g.orders.length<2)return
   select(g.orders[(position+g.orders.length+delta)%g.orders.length].id)
 }
 const work=room==='kitchen'?'bakery':room==='stock'?'stock':'menu'
 const sceneName=rooms.find(([key])=>key===room)![1]
 const [watch,setWatch]=useState(false)
 const service=floor&&(g.phase==='open'||g.phase==='closing')
 const [explore,walk]=useState(false)
 useEffect(()=>props.exploring(explore),[explore,props.exploring])
 const [spot,aimAt]=useState<Spot|null>(null)
 const [unavailable,offline]=useState(false)
 const [seen,acknowledge]=useState(false)
 useEffect(()=>{if(!service||unavailable||explore)setWatch(false)},[service,unavailable,explore])
 useEffect(()=>{if(unavailable)walk(false);else acknowledge(false)},[unavailable])
 useEffect(()=>{if(unavailable&&props.opening)props.entered()},[unavailable,props.opening])
 useEffect(()=>{if(g.phase==='report'||back)walk(false)},[g.phase,back])
 useEffect(()=>{if(!explore)aimAt(null)},[explore])
 useLayoutEffect(()=>{
   const el=rail.current
   if(!el||!o)return
   const reveal=()=>{
     const chosen=el.querySelector<HTMLButtonElement>('[aria-pressed=true]')
     if(!chosen)return
     const b=chosen.getBoundingClientRect(),r=el.getBoundingClientRect()
     if(b.top<r.top||b.bottom>r.bottom)chosen.scrollIntoView({block:'nearest',inline:'nearest'})
   }
   // Reveal a ticket chosen from a book, shortcut or crew assignment,
   // without repeatedly resetting a queue the player is scrolling.
   const observer=new ResizeObserver(reveal)
   observer.observe(el)
   reveal()
   return ()=>observer.disconnect()
 },[o,room,explore,position])
 const [hour,period]=formatTime(g.time).split(' ')
 useEffect(()=>{
   const key=(e:KeyboardEvent)=>{
     if(props.lastPickup||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.repeat||props.tab||back||document.querySelector('.overlay,.hands,.tasting-book[open]')||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return
     if(e.key==='Escape'&&explore){walk(false);e.stopImmediatePropagation();return}
     if(explore)return
     if(watch&&e.key==='Escape'){setWatch(false);e.stopImmediatePropagation();return}
     if(service&&!unavailable&&e.code==='KeyV'&&!e.shiftKey){
       e.preventDefault()
       setWatch(active=>!active)
       return
     }
     if(floor&&o&&g.orders.length>1&&(e.key==='ArrowDown'||e.key==='ArrowUp')){
       const target=e.target instanceof HTMLElement?e.target:null
       if(target?.closest('.ticket-lines,[contenteditable],textarea'))return
       e.preventDefault()
       const delta=e.key==='ArrowDown'?1:-1
       nextTicket(delta)
       if(target?.closest('.queue-item')){
         const index=(position+g.orders.length+delta)%g.orders.length
         rail.current?.querySelectorAll<HTMLButtonElement>('.queue-item')[index]?.focus({preventScroll:true})
       }
       return
     }
     if(floor&&o&&(e.key==='Enter'&&e.shiftKey||!e.shiftKey&&(e.code==='KeyB'||e.code==='KeyR'||e.code==='KeyA'))){
       if(e.isComposing||document.querySelector('.ticket .refusal')||
         e.target instanceof HTMLElement&&e.target.closest('textarea,[contenteditable]'))return
       if(e.key==='Enter'){
         const pinned=pinnedPickup(g,o)
         if(pinned){
           e.preventDefault()
           props.handoff(pinned)
         }
       }
       if(e.code==='KeyA'&&line.length>0){
         e.preventDefault()
         props.take()
       }
       if(e.code==='KeyB'&&tray.length>1){
         e.preventDefault()
         props.batch()
       }
       if(e.code==='KeyR'&&o.status==='ready'&&o.calledBackAt===undefined&&(o.missedCall||!remedies(g,o))){
         e.preventDefault()
         props.call(o)
       }
       return
     }
     const n=Number(e.key)
     if(n>=1&&n<=6){
       go(n===6?'office':tabs[n-1][0])
     }else if(e.code==='KeyW'&&!unavailable)walk(true)
     else if(e.code==='KeyD'&&planning)go('studio')
     else if(e.code==='KeyT'&&floor&&o)show('talk')
     else if(e.code==='KeyJ')show('journal')
     else if(e.code==='KeyH')show('guide')
   }
   window.addEventListener('keydown',key,true)
   return ()=>window.removeEventListener('keydown',key,true)
 },[watch,service,explore,planning,props.lastPickup,props.tab,props.call,props.batch,props.handoff,props.take,tray,line,go,back,unavailable,floor,o,position,g.orders.length])
 // Mount the shop as soon as the owner signs the lease. The setup
 // book obscures controls and the simulation stays in planning.
 const final=props.lastPickup
 const world=<World lastPickup={final?.id} onPickup={final?.shown} watch={!final&&watch&&service&&!props.opening} onGuest={props.opening?id=>{if(id===props.opening)props.entered()}:undefined} speaker={props.speaker} onSpot={aimAt} speed={props.playback} backFocus={explore?null:back} setUnavailable={offline} g={g} view={room as View} ticket={o} explore={explore} paused={paused&&!planning||!!props.tab} quality={quality}/>
 if(final)return <div className="floor service last-pickup" data-presented={final.presented||undefined}>
   {world}<div className="vignette"/>
   <div className="farewell" role="status"><b>{final.receipt.customer}</b><p>“{final.receipt.line}”</p></div>
   <button className="glass finish-pickup" onClick={final.finish}>Closing report <ArrowRight size={16}/></button>
 </div>
 if(props.setup)return <div className="floor setup-view">{world}</div>
 return <div className={'floor '+(planning?'planning':'service')+(!floor?' away':'')}>
 {world}
 <div className="vignette"/>
 {explore&&props.notice&&<Feedback notice={props.notice} walking/>}
 {explore?<WalkPad {...props} g={g} spot={spot} checkIn={name=>show('table:'+name)} close={()=>walk(false)}/>:<>
 <header className="hud">
   <button className="brand-tag" title="Edit café identity" aria-label={'Edit café identity · '+g.brand.name} onClick={edit}>
    <span className="seal"><Logo brand={{...g.brand,color:'#ffdfad'}} size={48}/></span>
    <span className="store-details"><b>{g.brand.name}</b><small>Day {g.day} <i/> {weekday(g.day)}</small></span>
   </button>
   {props.notice&&<Feedback notice={props.notice}/>}
   <div className="clock">
    {planning&&floor?<button className="dial schedule" title={'Set hours · '+g.weather} onClick={()=>go('hours')}
     aria-label={'Set hours · '+formatTime(g.openHour*60)+' to '+formatTime(g.closeHour*60)+' · '+g.weather}>
      <Weather size={21} strokeWidth={1.6}/><Hour value={g.openHour}/><span>–</span><Hour value={g.closeHour}/><ChevronRight size={15}/>
    </button>:<button className="dial" title={'Set hours · '+g.weather} onClick={()=>go('hours')}>
      <Weather size={21} strokeWidth={1.6}/><strong>{hour}</strong><small>{period}</small>
    </button>}
    {held?<div className="clock-held"><Pause size={13} fill="currentColor"/> Time held</div>:!planning&&<div className="pace">
     <button aria-label={paused?'Resume':'Pause'} title="Pause or resume (Space)" onClick={pause}>{paused?<Play size={13} fill="currentColor"/>:<Pause size={13} fill="currentColor"/>}</button>
     <button title="Change game speed" aria-label="Change speed" onClick={()=>setSpeed(speed===1?2:speed===2?4:speed===4?.5:1)}>{speed}×</button>
    </div>}
   </div>
   {floor&&o&&g.orders.length>1&&<button className="flip-ticket" aria-label="Next ticket"
     title="Change ticket (↑ ↓)" aria-description={'Ticket '+(position+1)+' of '+g.orders.length}
     onClick={()=>nextTicket(1)}>
     <ReceiptText size={16}/>{position+1}/{g.orders.length}<ChevronRight size={14}/>
   </button>}
   <div className="stats">
     <button title="Rating and reviews" onClick={()=>show('reviews')}><Star size={17} fill="currentColor"/>{g.reputation.toFixed(2)}</button>
     <button title="Finances" onClick={()=>go('finance')}>{money(g.money)}</button>
   </div>
   {controls}
 </header>
 {!back&&<div className="side-tools">
 {planning&&<button className="open-studio" aria-label="Design studio" title="Design studio (D)" onClick={()=>go('studio')}><SwatchBook size={20}/><span>Design</span></button>}
 {service&&!unavailable&&<button className="watch-bar" data-watching={watch||undefined} aria-label={watch?'Back to counter':'Watch bar'} aria-keyshortcuts={watch?'V Escape':'V'}
   title={watch?'Back to counter (V or Esc)':'Watch the active station (V)'} onClick={()=>setWatch(!watch)}>
   {watch?<ArrowLeft size={18}/>:<ScanEye size={19}/>}<span>{watch?'Counter':'Watch bar'}</span>
 </button>}
 <button aria-label="Walk around" title={unavailable?"Walking requires WebGL 2":"Walk around (W)"} disabled={unavailable} onClick={()=>walk(true)}><Footprints size={19}/>{planning&&<span>Walk</span>}</button>
 <button title="How to play (H)" aria-label="How to play" onClick={()=>show('guide')}><CircleHelp size={19}/>{planning&&floor&&g.day===1&&!action&&<span className="pocket-guide">First shift guide</span>}</button>
 <button title="Shift journal (J)" aria-label="Shift journal" onClick={()=>show('journal')}><NotebookTabs size={19}/></button>
 {!planning&&g.phase==='open'&&<button title="Close early" aria-label="Close early" onClick={()=>show('closing')}><DoorOpen size={19}/></button>}
 </div>}
 {unavailable&&!seen&&!back&&<div className="render-notice" role="status">
   Enable WebGL 2 for 3D and walking
   <button aria-label="Dismiss 3D notice" onClick={()=>acknowledge(true)}><X size={14}/></button>
 </div>}
 {(planning||!floor)?<>
 {workshop?<Backroom game={g} room={room} focus={back} onFocus={setBack} change={props.change} go={go} paused={paused}/>:
 floor?<Destinations game={g} visit={visit} go={go}/>:<DrinkBar game={g} room={room} visit={visit} go={go}/>}
 {!back&&<>
 <div className="prepare">
 {floor?<><PlayLength game={g} change={props.change}/>
 <button className="engraved" onClick={open}><DoorOpen size={19}/> Open café</button></>:<>
 <button className="hours-link" onClick={()=>visit('floor')}><ArrowLeft size={15}/>Back to counter</button>
 {work==='menu'?<StationPractice key={room} bar={room==='bar'?'espresso':'prep'} game={g} quality={quality} change={props.change} go={go}/>:
 <button className="engraved" onClick={()=>go(work)}>{work==='stock'?'Manage stock':'Open bakery'}<ArrowRight size={17}/></button>}</>}
 </div>
 {action?<button className="preopen morning-link" onClick={()=>go(action.target)}>
   <span className="eyebrow">{action.note}</span><strong>{action.label}<ChevronRight size={18}/></strong>
 </button>:floor&&g.day===1?<button className="preopen morning-link" onClick={()=>show('guide')}>
   <span className="eyebrow">{g.weather}</span><strong>First shift guide<ChevronRight size={18}/></strong>
 </button>:floor?<div className="preopen"><span className="eyebrow">{g.weather}</span><h2>Before opening</h2></div>:<div className="preopen"><span className="eyebrow">Behind the counter</span><h2>{sceneName}</h2></div>}</>}
 </>:<>
 <div className="shift-status">
 <span><i/>{g.phase==='closing'?'Closing':paused?'Paused':'Open'}</span>
 <button title="Team on duty" aria-label="Team on duty" aria-description={hired.length+' on shift'} onClick={()=>go('staff')}><Users size={15}/>{hired.length}</button>
 <button title="Seating and house rules" aria-label="Seating and house rules" aria-description={occupied(g)+' of '+seats(g)+' seats taken'} onClick={()=>go('policies')}><Utensils size={15}/>{occupied(g)}/{seats(g)}</button>
 <span className="served-count">{g.today.served} served</span>
 <HourProgress game={g}/></div>
 {!o&&receipt?.line&&<div className="farewell" role="status">
   <b>{receipt.customer}</b><p>“{receipt.line}”</p>
 </div>}
 {o?<><div className="queue">
 <Handoff {...props}/>
 <div className="queue-roll" ref={rail} role="group" aria-label="Order queue" aria-description="Up and down arrows change tickets.">
 {g.orders.map(q=>{
   const issue=q.status==='ready'&&!awaitingPickup(g,q)&&remedies(g,q)
   const making=q.status==='making'
   const worker=making&&g.staff.find(s=>s.id===q.assigned)
   const urgent=waitingLong(g,q)
   const status=phoneStatus(g,q)??(issue?'Check drink':q.checkoutAt!==undefined?'Checking out':q.status==='ready'?awaitingPickup(g,q)&&q.calledBackAt===undefined?'Call again':q.calledBackAt!==undefined?'On the way':'Ready':q===preferred?'Yours':
     making?barStage(g,q)+' · '+secondsToFinish(g,q,speed)+'s':q.paid!==undefined?'Paid · In line':q.passed&&hired.length?'Passed to team':'Waiting')
   const linked=tray.length>1&&q!==o&&tray.includes(q)
   const groups=groupNumbers(g,q)
   const first=q.items[0],extra=q.items.length-1
   const item=(first.qty>1?first.qty+' × ':'')+first.name+(extra?' +'+extra:'')
   const details=[q.pickupAt!==undefined?'Due '+formatTime(q.pickupAt):q.preorder?'Pickup':q.takeaway?'To go':'For here',item,q.modifier,worker&&worker.name,status,
     q.paid!==undefined&&q.status!=='waiting'&&'Paid',q.status==='ready'&&freshness(g,q),urgent&&'Long wait',linked&&'Included in Start '+tray.length].filter(Boolean).join(' · ')
   return <button key={q.id} className="queue-item" title={q.customer+' · '+details}
     data-state={q.status} data-linked={linked||undefined} data-owner={q===preferred||undefined} data-urgent={urgent||undefined}
     aria-label={q.customer+' · '+(q===preferred?'Yours':making?'In prep':q.status)}
     aria-description={details} aria-pressed={q.id===o.id} onClick={()=>select(q.id)}>
     <Face id={q.portrait} name={q.customer}/>
     <span className="rail-title"><b>{q.customer}</b>
       <small>{status==='Waiting'?item:groups.length>1?'Groups '+groups.join(' + '):status}</small>
     </span>
     {!!groups.length&&<strong className="live-group" aria-hidden>{groups.join('·')}</strong>}
     {linked&&<Layers size={15} className="with-ticket"/>}
     {q===preferred&&<Star className="your-star" size={15} fill="currentColor"/>}
     {issue?<MessageCircleWarning className="needs-check" size={18}/>:q.status==='ready'&&<Check size={16}/>}
     {urgent&&<em>Wait</em>}
     {making&&!urgent&&<i><span style={{width:Math.min(100,(g.time-q.startedAt)/q.duration*100)+'%'}}/></i>}
   </button>
 })}</div></div>
 <Ticket key={o.id} {...props} ticket={o} tray={tray} line={line}/>
 {o.id!==props.opening&&<CounterCaption key={'caption-'+o.id} game={g} order={o} open={()=>show('talk')}/>}
 </>:<NextArrival {...props}/>}
 {paused&&<button className="unpause" onClick={pause}><Play size={18}/>Resume</button>}
 </>}
 {!back&&<nav className="dock" aria-label="Manage café">
 {tabs.slice(0,6).map(([id,label,Icon],i)=>{
   const office=i===5
   const Symbol=office?BookMarked:Icon
   return <button key={id} title={office?'Office · Décor, hours, house rules, marketing, finance and gear (6)':label+' ('+(i+1)+')'} onClick={()=>go(office?'office':id)}>
    <Symbol size={24} strokeWidth={1.55}/><span>{office?'Office':label}</span>
    {id==='bakery'&&g.batches.length>0&&<i/>}
   </button>
 })}
 </nav>}
 </>}
 </div>
}
