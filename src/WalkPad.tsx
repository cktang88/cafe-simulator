import {useEffect,type ReactNode} from 'react'
import {AlarmClock,ArrowLeft,Armchair,Boxes,ChevronDown,ChevronLeft,ChevronRight,ChevronUp,Coffee,Croissant,DoorOpen,Leaf,MessageCircle,Pause,Play,ReceiptText,Shirt,Users,Utensils,type LucideIcon} from 'lucide-react'
import {slotLabel} from './sim/tables'
import {drinkStation} from './sim/equipment'
import {clearTable,resetSlot,formatTime,orderBlocker,type Game,type Order} from './sim'
import {remedies} from './sim/remake'
import type {Spot} from './world/places'
import type {BackBay,BackFocus} from './world/backView'
import './walk.css'

interface WalkProps {
  change:(fn:()=>unknown)=>void
  g:Game;ticket?:Order;room:string;spot:Spot|null;pause:()=>void;paused:boolean;close:()=>void
  select:(s:string)=>void;visit:(r:string)=>void;go:(s:string)=>void;show:(s:string)=>void
  setBack:(s:BackFocus)=>void;handoff:(order:Order)=>void;quick:()=>void;manual:()=>void;checkIn:(s:string)=>void
}
const shelves:Record<BackBay,string>={
  baking:'Baking bins',roastery:'Coffee & tea',supplies:'Cups & syrups',dairy:'Chilled drinks',
  produce:'Food & fruit',desk:'Receiving desk',bench:'Prep bench',oven:'Check oven',rack:'Cooling rack',
}
type Action={icon:LucideIcon;label:string;run:()=>void}
function options(p:WalkProps):Action[]{
  const {spot,g,ticket,go,show,visit,close,select}=p
  if(!spot)return []
  const planning=g.phase==='planning'
  const link=(icon:LucideIcon,label:string,run:()=>void)=>({icon,label,run})
  const book=(icon:LucideIcon,label:string,id:string)=>link(icon,label,()=>go(id))
  const rules=book(Armchair,'House rules','policies')
  const menu=book(Coffee,'Menu board','menu')
  const serve=(o:Order):Action[]=>{
    const counter=()=>{select(o.id);visit('floor');close()}
    const talk=link(MessageCircle,'Talk to '+o.customer,()=>{select(o.id);show('talk')})
    const read=link(ReceiptText,o.customer+'’s order',counter)
    if(o.status==='ready')return [remedies(g,o)?link(MessageCircle,'Check drink',talk.run):
      link(Coffee,'Serve '+o.customer,()=>p.handoff(o)),read]
    if(o.status==='waiting'&&!o.reply)return [talk,read]
    return [read]
  }
  if(spot.startsWith('ticket:')){
    const o=g.orders.find(o=>o.id===spot.slice(7))
    return o?serve(o):[]
  }
  if(spot.startsWith('guest:')){
    const name=spot.slice(6)
    return g.guests.some(q=>q.customer===name)?
      [link(MessageCircle,'Check on '+name,()=>p.checkIn(name)),rules]:[]
  }
  if(spot.startsWith('clear:')){
    const slot=Number(spot.slice(6))
    const queue=g.clearing?.filter(r=>resetSlot(r)===slot)
    if(!queue?.length)return [rules]
    const action=(queue.every(p=>p.returned)?'Wipe ':'Clear ')+slotLabel(slot)
    return [link(Utensils,action,()=>p.change(()=>clearTable(g,slot,queue[0].from))),rules]
  }
  if(spot in shelves){
    const bay=spot as BackBay
    return [link(bay==='bench'||bay==='oven'||bay==='rack'?Croissant:Boxes,shelves[bay],()=>{close();p.setBack({bay})})]
  }
  if(spot==='register')return ticket?serve(ticket):[menu,book(ReceiptText,'Sales','finance')]
  if(spot==='passage')return [link(Croissant,'Kitchen',()=>visit('kitchen')),link(Boxes,'Stockroom',()=>visit('stock'))]
  if(spot==='floor')return [link(DoorOpen,'Café floor',()=>visit('floor')),p.room==='kitchen'?
      link(Boxes,'Stockroom',()=>visit('stock')):link(Croissant,'Kitchen',()=>visit('kitchen'))]
  if(spot==='water'){
    const next=g.guests.find(guest=>!guest.attention)
    return next?[link(MessageCircle,'Check on '+next.customer,()=>p.checkIn(next.customer)),rules]:[rules]
  }
  if(spot==='hours')return [book(AlarmClock,'Opening hours','hours'),rules]
  if(spot==='menu')return [menu]
  if(spot==='staff')return [book(Users,'Your team','staff')]
  if(spot==='merch')return [book(Shirt,'Merchandise','merch')]
  if(spot==='stock')return [book(Boxes,'Check stock','stock'),link(DoorOpen,'Stockroom',()=>visit('stock'))]
  if(spot==='bakery')return [book(Croissant,'Bake a batch','bakery')]
  if(spot==='espresso'||spot==='tea'){
    const tea=spot==='tea'
    if(planning)return [link(tea?Leaf:Coffee,tea?'Tea station':'Espresso bar',()=>{
      visit(tea?'tea':'bar')
      close()
    }),book(ReceiptText,'Drink recipes','menu')]
    const product=ticket&&g.products.find(z=>z.id===ticket.items[0].productId)
    const match=product?.temp&&tea===(drinkStation(product)==='prep')
    if(ticket&&match&&ticket.status==='waiting'&&!orderBlocker(g,ticket)){
      return [link(tea?Leaf:Coffee,'Make by hand',p.manual),link(Coffee,'Quick prep',p.quick)]
    }
    return [book(tea?Leaf:Coffee,tea?'Tea & matcha':'Coffee recipes','menu'),book(Boxes,'Check stock','stock')]
  }
  return planning?[book(Armchair,'Design studio','studio'),book(Users,'Seating plan','decor')]:[rules]
}

function Shortcut({action,hotkey}:{action:Action;hotkey:string}){
 const Icon=action.icon
 return <button aria-label={action.label} onClick={action.run}><kbd>{hotkey}</kbd><Icon size={18}/><span>{action.label}</span></button>
}
function Hold({code,children}:{code:string;children:ReactNode}){
 const key=(held:boolean)=>window.dispatchEvent(new CustomEvent('walk-key',{detail:{key:'Key'+code,held}}))
 return <button key={code} title={'Walk '+code} aria-label={'Walk '+code}
   onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);key(true)}}
   onLostPointerCapture={()=>key(false)}>{children}</button>
}

export function WalkPad(p:WalkProps){
 const {g,room,paused,pause,close,visit}=p
 const live=g.phase!=='planning',held=live&&room!=='floor'
 const ready=g.orders.filter(o=>o.status==='ready').length
 const actions=options(p)
 const back=()=>{visit('floor');close()}
 useEffect(()=>{
   const hot=(e:KeyboardEvent)=>{
     if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.repeat||
         document.querySelector('.walk-controls')?.closest('[inert]'))return
     if(e.code==='KeyE'||e.code==='KeyF'||e.code==='KeyC'){
       e.preventDefault()
       if(e.code==='KeyC')back()
       else actions[e.code==='KeyE'?0:1]?.run()
     }
   }
   window.addEventListener('keydown',hot)
   return ()=>window.removeEventListener('keydown',hot)
 })
 return <div className="walk-controls">
   <div className="walk-top">
     <button className="walk-back" onClick={back} title="Back to counter (C)" aria-label="Exit walk mode"><ArrowLeft size={19}/>Counter</button>
     <div className="walk-hint"><span>WASD to move · Arrows or drag to look</span><b>Use the pad to move · Drag to look</b></div>
     {live&&<div className="walk-clock">
       <span>{formatTime(g.time)}</span>
       {held?<b>Time held</b>:<button title="Pause or resume (Space)" aria-label={paused?'Resume':'Pause'} onClick={pause}>{paused?<Play size={15} fill="currentColor"/>:<Pause size={15} fill="currentColor"/>}</button>}
       <button onClick={back} aria-label="View tickets"><ReceiptText size={18}/>{ready?ready+' ready':g.orders.length}</button>
     </div>}
   </div>
   <div aria-hidden="true" className={'walk-aim'+(actions.length?' found':'')}/>
   <div className="walk-pad">
     <Hold code="W"><ChevronUp/></Hold>
     <Hold code="A"><ChevronLeft/></Hold>
     <Hold code="S"><ChevronDown/></Hold>
     <Hold code="D"><ChevronRight/></Hold>
   </div>
   <div className="walk-action" aria-live="polite">
    {actions.map((action,i)=><Shortcut key={action.label} action={action} hotkey={i?'F':'E'}/>)}
   </div>
 </div>
}
