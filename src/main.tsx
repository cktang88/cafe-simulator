import {finishPickup,liveStep} from './lastPickup'
import {receiptFor,type Receipt} from './farewell'
import {TableTalk} from './TableTalk'
import {createRoot} from 'react-dom/client'
import {useEffect,useReducer,useState,useRef,type ReactNode,lazy,Suspense} from 'react'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/fraunces/wght-italic.css'
import '@fontsource-variable/caveat'
import '@fontsource-variable/cormorant-garamond'
import '@fontsource-variable/cormorant-garamond/wght-italic.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './base.css'
import './game.css'
import { ArrowRight,Check,Coffee,Settings2,Volume2,VolumeX,X, CircleHelp, DoorClosed } from 'lucide-react'
import {openStore,type Save,type WriteState} from './state'
import {preference,setPreference} from './preferences'
import {quietPace} from './quietPace'
import {sound,prepCue} from './audio'
import {advanceMorning} from './sim/opening'
import {remedies} from './sim/remake'
import {HourBreak} from './FocusHour'
import {atBreak,keepPlaying,minutesPerSecond,simulate,startShift} from './sim/featured'
import {atRegister,awaitingPickup,callAgain,heldPayments,registerLine} from './sim/checkout'
import {startBatch,takeOrders,MINUTES_PER_SECOND,openingHelp,closeDay,fixedCosts,serveOrder,startOrder,finishLead,ownerUntil,passToTeam,formatTime,money,type Order} from './sim'
import {BrandEditor} from './Brand'
import {setBranding} from './sim/merchRuns'
import {clearSketch} from './identity/sketch'
import {clearRecipe,recoverRecipe} from './management/recipeDraft'
import {Desk,Journal,Report,Settings,Situation,warmBook} from './menus'
import {Guide} from './FirstShift'
import {Floor} from './Floor'
import {Conversation} from './Conversation'
import {stockFocus,type BackFocus} from './world/backView'
import {Manual} from './Manual'
import './opening.css'
import './sheets.css'

const Studio=lazy(()=>import('./design/Studio'))

function App(){
 const [store]=useState(openStore)
 useEffect(warmBook,[])
 const [save,setSave]=useState(store.initial)
 const saveState=useRef<WriteState>(store.recovery!==null?'protected':store.accessible?'saved':'unavailable')
 const previousNotice=useRef('')
 const [session,restart]=useReducer(n=>n+1,0)
 const {game:g,stage}=save
 const [tab,setTab]=useState(()=>stage==='menu'?(recoverRecipe(g)?.tab??'menu'):'')
 const studioBack=useRef('')
 const [popup,setPopup]=useState(store.recovery!==null?'settings':'')
 const returnAfterSheet=useRef<HTMLButtonElement|null>(null)
 // The browser may leave a clicked HUD button focused for the rest of
 // a rush. Preserve that focus for accessibility while keeping Space and
 // Enter available for service until the player navigates by keyboard.
 const pointerControl=useRef<HTMLButtonElement|null>(null)
 const show=(name:string)=>{
   if(name&&!popup&&document.activeElement instanceof HTMLButtonElement)
     returnAfterSheet.current=document.activeElement
   setPopup(name)
 }
 const tableTalk=popup.startsWith('table:')
 const checkIn=(name:string,button:HTMLButtonElement)=>{
   if(!g.guests.some(q=>q.customer===name))return
   returnAfterSheet.current=button
   setPopup('table:'+name)
 }
 useEffect(()=>{
   if(popup||!returnAfterSheet.current)return
   const trigger=returnAfterSheet.current
   // Accepted remedies replace the original Check control. Return keyboard
   // focus to that ticket without making Enter serve a different guest.
   if(trigger.isConnected)trigger.focus({preventScroll:true})
   else document.querySelector<HTMLButtonElement>('.ticket .speaker')?.focus({preventScroll:true})
   returnAfterSheet.current=null
 },[popup])
 const [speed,setSpeed]=useState(1)
 const [quickLulls,chooseLulls]=useState(()=>preference('quiet')==='fast')
 const setQuickLulls=(fast:boolean)=>{chooseLulls(fast);setPreference('quiet',fast?'fast':'normal')}
 const [exploring,explore]=useState(false)
 const [paused,pause]=useState(g.phase==='open'||g.phase==='closing')
 const [edit,setEdit]=useState(false)
 const cancelBrand=()=>{clearSketch();setEdit(false)}
 const [selected,select]=useState('')
 const [manual,make]=useState('')
 const [lastCup,setLastCup]=useState<{id:string;receipt:Receipt}>()
 const [presented,acknowledgePickup]=useState('')
 const [room,setRoom]=useState('floor')
 const [back,setBack]=useState<BackFocus|null>(null)
 const visit=(r:string)=>{setRoom(r);setBack(null)}
 const [editing,setEditing]=useState(false)
 const [dirty,setDirty]=useState(false)
 const [discard,ask]=useState<string|null>(null)
 const [toast,flash]=useState<{text:string;service:boolean;receipt?:Receipt}|null>(null)
 useEffect(()=>{
   if(!toast)return
   const expire=()=>flash(current=>current===toast?null:current)
   if(!toast.receipt){
     const timer=window.setTimeout(expire,2700)
     return ()=>clearTimeout(timer)
   }
   // Hold the receipt through a slow camera switch. Only count frames
   // the browser got to show, capped at a tenth of a second each.
   let last=0,remaining=3500
   function shown(now:number){
     if(last)remaining-=Math.min(100,now-last)
     last=now
     if(remaining>0)frame=requestAnimationFrame(shown)
     else expire()
   }
   let frame=requestAnimationFrame(shown)
   return ()=>cancelAnimationFrame(frame)
 },[toast])
 const [,draw]=useReducer(n=>n+1,0)
 const [quality,qualityState]=useState(()=>preference('fx')!=='off'&&!matchMedia('(prefers-reduced-motion:reduce)').matches)
 const setQuality=(v:boolean)=>{qualityState(v);setPreference('fx',v?'on':'off')}
 const playing=stage==='play'&&!edit
 const setup=stage==='menu'
 const ticket=g.orders.find(o=>o.id===selected)??g.orders.find(o=>o.assigned==='player'&&o.status==='ready')??
  g.orders.find(o=>ownerUntil(g,o)!==null)??g.orders.find(atRegister)??g.orders[0]
 // The first walk-in can be booked before its rig is decoded. Wait
 // for the first visible frame unless the owner already acted. A failed
 // GLB must never block a shift, even on an otherwise healthy renderer.
 const [arrival,arrived]=useState<Order>()
 const opening=arrival&&ticket===arrival&&atRegister(arrival)?arrival.id:undefined
 useEffect(()=>{
   if(!arrival)return
   if(!opening){arrived(undefined);return}
   const timer=window.setTimeout(()=>arrived(undefined),25000)
   return ()=>window.clearTimeout(timer)
 },[arrival,opening])
 const live=g.phase==='open'||g.phase==='closing'
 const watchOven=room==='kitchen'&&back?.bay==='oven'
 const hourBreak=atBreak(g)
 const reserved=g.orders.find(o=>o.id===manual)
 const prep=reserved?.assigned==='player'&&reserved.status==='making'&&
   !g.event&&!hourBreak&&!popup&&!tab&&playing&&room==='floor'?reserved:undefined
 useEffect(()=>{
   if(manual&&reserved?.status!=='waiting'&&reserved?.status!=='making')make('')
 },[manual,reserved?.status])
 const locked=!!(lastCup||popup||tab||g.event||hourBreak||discard!==null||prep||!playing||(room!=='floor'&&!watchOven))
 const auto=quickLulls&&room==='floor'&&!exploring&&!paused&&!locked&&!opening&&!toast?.service
 const playback=quietPace(g,speed,auto)
 const msg=(text:string,service=false)=>{
   flash({text,service})
 }
 const record=(data:Save,replace=false)=>{
   const result=store.write(data,replace)
   saveState.current=result
   if(result!=='saved'&&(previousNotice.current!==result||replace)){
     msg(result==='protected'?'Original save protected. Check Settings.':result==='conflict'?
       'Another tab changed this café. Export before reloading.':'Autosave unavailable. Export a save in Settings.')
   }
   previousNotice.current=result
   return result
 }
 const persist=()=>record(save)
 const watchLast=()=>room==='floor'&&!exploring&&!!document.querySelector('.viewport canvas.shown')&&
   !matchMedia('(prefers-reduced-motion:reduce)').matches
 const finishLast=()=>{
   if(!lastCup)return
   finishPickup(g)
   setLastCup(undefined)
   acknowledgePickup('')
   flash(null)
   persist()
   draw()
 }
 useEffect(()=>{
   if(!lastCup)return
   // The worker confirms the lift after a drawn frame. An interrupted
   // canvas, background tab or missing rig must never trap the player.
   const timer=window.setTimeout(finishLast,presented===lastCup.id?800:8000)
   return ()=>window.clearTimeout(timer)
 },[lastCup,presented])
 useEffect(()=>{
   // A saved pickup already includes the sale. On reload the old
   // pose is gone, so go straight to the one outstanding report.
   if(playing&&!lastCup&&g.phase==='closing'&&!g.orders.length&&!g.event){
     finishPickup(g)
     persist()
     draw()
   }
 },[g,g.phase,g.orders.length,playing,lastCup])
 const change=(fn:()=>unknown)=>{
   const result=fn();if(typeof result==='string'&&result){msg(result);return false}
   persist();draw();return true
 }
 const move=(t:string)=>{
   if(setup&&editing)clearRecipe()
   if(t==='studio')studioBack.current=tab
   if(t&&back)setBack(null)
   setEditing(false)
   setDirty(false)
   if(t==='back'){save.stage='identity';persist();draw();setTab('');return}
   if(t==='visit:close'){
     if(g.phase==='open'&&!g.event){
       show('closing')
     }
     return
   }
   if(t.startsWith('visit:ticket/')){
     const order=g.orders.find(o=>o.id===t.slice('visit:ticket/'.length))
     if(order){
       visit('floor')
       select(order.id)
       setTab('')
     }
     return
   }
   if(t.startsWith('visit:kitchen/')){
     const [,item,count]=t.split('/')
     const trays=Number(count)
     if(g.products.some(p=>p.category==='bakery'&&p.id===item)&&Number.isInteger(trays)&&trays>=1&&trays<=4){
       visit('kitchen')
       setBack({bay:'bench',item,load:trays})
       setTab('')
     }
     return
   }
   if(t.startsWith('visit:stock/')){
     const focus=stockFocus(t.slice('visit:stock/'.length))
     if(focus){
       visit('stock')
       setBack(focus)
       setTab('')
     }
     return
   }
   if(t==='visit:kitchen'||t==='visit:stock'){
     visit(t.slice(6))
     setTab('')
     return
   }
   setTab(t)
 }
 const go=(t:string)=>{if(editing&&t===(tab||'menu'))return;if(dirty)ask(t);else move(t)}
 const handoff=(order:Order,asIs=false)=>{
   if(awaitingPickup(g,order)){
     if(order.calledBackAt===undefined)call(order)
     else if(paused)pause(false)
     return
   }
   // A formerly ready cup can cool while the player reads another order.
   // Only a deliberate choice on its own receipt bypasses the guest's concern.
   if(!asIs&&remedies(g,order)){
     select(order.id)
     show('talk')
     return
   }
   const tips=g.today.tips
   if(change(()=>{
     const error=serveOrder(g,order.id)
     if(!error){
       const receipt=receiptFor(g,order,tips)
       if(g.phase==='closing'&&!g.orders.length){
         if(watchLast())setLastCup({id:order.id,receipt})
         else finishPickup(g)
       }else flash({text:'Served '+order.customer,service:true,receipt})
     }
     return error
   })){
     sound.handoff(order.takeaway)
     if(order.id===selected)select('')
   }
 }
 const pass=(order:Order)=>{
   if(change(()=>passToTeam(g,order.id))){
     const crew=g.staff.find(s=>s.id===order.assigned)
     msg(order.customer+' → '+(crew?.name??'Next free teammate'),true)
     if(order.id===selected)select('')
   }
 }
 const call=(o:Order)=>{
   if(o.status!=='ready'||!g.orders.includes(o))return
   if(o.missedCall&&o.calledBackAt===undefined)change(()=>callAgain(g,o))
   msg(o.customer+'!  ·  '+(o.party>1?'Your order is ready':o.items[0].name),true)
   sound.call(o,()=>g.orders.includes(o))
 }
 const take=()=>{
   if(!ticket)return
   const taking=atRegister(ticket)
   const first=taking?ticket:g.orders.find(o=>atRegister(o)&&!o.passed)
   if(!first)return
   const before=heldPayments(g),waiting=g.orders.filter(atRegister).length
   if(change(()=>takeOrders(g,first.id))){
     const count=waiting-g.orders.filter(atRegister).length
     msg(g.orders.some(o=>o.checkoutAt!==undefined)?'Taking '+count+(count===1?' order':' orders')+' at the till':
       count+(count===1?' order':' orders')+' paid · '+money(heldPayments(g)-before),true)
     select(taking?g.orders.find(atRegister)?.id??ticket.id:ticket.id)
   }
 }
 const quick=(batch=false)=>{
   if(!ticket)return
   if(ticket.status==='ready')handoff(ticket)
   else if(atRegister(ticket)&&registerLine(g)[0]!==ticket)select(registerLine(g)[0].id)
   else if(atRegister(ticket)&&change(()=>batch?startBatch(g,ticket.id):startOrder(g,ticket.id))){
      const next=g.orders.find(q=>atRegister(q)&&!q.passed)
      select(next?.id??ticket.id)
      if(ticket.checkoutAt!==undefined){msg(ticket.customer+' · Next at the till',true);return}
      const items=ticket.items.map(item=>g.products.find(p=>p.id===item.productId)!)
      const drink=items.find(p=>p.temp)
      prepCue(!drink?items[0].category==='bakery'&&!ticket.takeaway?'plate':'pack':
        drink.base==='filter'?'pour':drink.base==='frappe'||drink.base==='smoothie'?'blend':
        drink.ingredients.beans||drink.ingredients.decaf?'shot':drink.ingredients.matcha||drink.base==='cocoa'?'whisk':'pour')
   }
 }
 const visibleRoom=tableTalk&&tab==='policies'?'floor':room
 useEffect(()=>{
   if(!playing)return
   const focus=popup==='talk'||tableTalk?'talk':prep?'prep':popup==='settings'?'floor':
     (tab||popup||g.event||hourBreak)?'office':paused&&live?'paused':'floor'
   sound.room(g,visibleRoom,focus)
 })
 useEffect(()=>{
   sound.inside=playing;if(sound.started)sound.play()
   const hide=()=>{if(document.hidden){if(g.phase==='open'||g.phase==='closing')pause(true);persist()}}
   const page=()=>persist()
   document.addEventListener('visibilitychange',hide)
   window.addEventListener('pagehide',page);window.addEventListener('track',draw)
   return ()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',page);window.removeEventListener('track',draw)}
 },[save,playing])
 useEffect(()=>{
   if(locked||paused||!live||opening){if(!prep&&room==='floor')sound.stopPrep();return}
   let last=performance.now(),stored=last
   const t=window.setInterval(()=>{
     const now=performance.now()
     // A frame can occupy the main thread for longer than the timer
     // interval. React may still be cleaning up the previous interval.
     if(document.hidden||g.phase==='closing'&&!g.orders.length){last=now;return}
     const seq=g.sequence,served=g.today.served,lost=g.today.lost,away=g.today.dining?.away??0
     const working=g.orders.filter(o=>o.status==='making'||o.status==='packed')
     const listening=g.orders.filter(o=>o.assigned!=='player'&&o.missedCall&&o.calledBackAt===undefined)
     const tips=g.today.tips
     const lastOrder=liveStep(g,Math.min(.5,(now-last)/1000)*playback*minutesPerSecond(g)/MINUTES_PER_SECOND)
     last=now
     if(lastOrder){
       if(watchLast()){
         setLastCup({id:lastOrder.id,receipt:receiptFor(g,lastOrder,tips)})
       }else finishPickup(g)
     }
     if(g.sequence!==seq&&speed<=2&&g.orders.some(o=>o.arrivedAt>=g.time-1))sound.arrival()
     if(speed<=2)for(const o of listening){
       if(o.calledBackAt!==undefined)sound.call(o,()=>g.orders.includes(o))
     }
     const ready=working.filter(o=>o.status==='ready')
     if(ready.length){
       if(!g.orders.some(o=>o.status==='making'&&o.assigned==='player'))sound.stopPrep()
       for(const order of ready){
         const teammate=order.assigned!=='player'
         sound.ready(order,teammate?undefined:()=>g.orders.includes(order),speed<=2)
       }
     }
     if(g.today.served!==served&&speed<=2)sound.handoff((g.today.dining?.away??0)>away,true)
     if(lost!==g.today.lost)msg(g.log.find(x=>x.kind==='loss')?.text||'A guest left',true)
     if(now-stored>1200||atBreak(g)||g.event||g.phase==='report'||g.today.served!==served){persist();stored=now}
     draw()
   },100)
   return ()=>clearInterval(t)
 },[g,locked,paused,live,speed,prep,opening,playback,room,exploring])
 useEffect(()=>{
   const handle=(e:KeyboardEvent)=>{
     if(e.key==='Tab'||e.key.startsWith('Arrow'))pointerControl.current=null
     if(e.defaultPrevented||e.isComposing)return
     if(lastCup){
       if(e.key==='Escape'){e.preventDefault();finishLast()}
       return
     }
     if(hourBreak&&!popup){if(e.repeat&&['Enter',' '].includes(e.key))e.preventDefault();return}
     if(tab==='studio'){if(e.key==='Escape')move(studioBack.current);return}
     if(e.key==='Escape'){
       if(discard!==null)ask(null)
       else if(popup)show('')
       else if(manual)make('')
       else if(edit)cancelBrand()
       else if(tab||setup)go(setup?'back':'')
       else if(room!=='floor')visit('floor')
       else if(!g.event&&g.phase!=='report')show('settings')
       return
     }
     if(e.repeat||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||locked||!live)return
     if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return
     if(e.target instanceof HTMLButtonElement&&e.target!==pointerControl.current)return
     if(e.code==='Space'){e.preventDefault();pause(!paused)}
     if(e.key==='Enter'&&room==='floor'&&!document.querySelector('.walk-controls')){e.preventDefault();quick()}
   }
   window.addEventListener('keydown',handle)
   return ()=>window.removeEventListener('keydown',handle)
 })
 const replace=(s:Save)=>{
   if(record(s,true)==='conflict')return
   clearSketch()
   clearRecipe()
   flash(null)
   setSave(s);restart();setTab(s.stage==='menu'?'menu':'');show('');setEdit(false);visit('floor')
   make('');ask(null);select('');pause(s.game.phase==='open'||s.game.phase==='closing')
   setSpeed(1);explore(false);setEditing(false);setDirty(false)
 }
 const controls=<div className="tools">
 <button className="glass circle" aria-label={sound.enabled?'Mute sound':'Enable sound'} title={sound.enabled?'Mute sound':'Enable sound'} onClick={()=>{sound.enabled=!sound.enabled;sound.save();draw()}}>{sound.enabled?<Volume2 size={20}/>:<VolumeX size={20}/>}</button>
 <button className="glass circle" aria-label="Settings" title="Settings" onClick={()=>show('settings')}><Settings2 size={20}/></button>
 </div>
 const blocked=!!(popup||discard!==null||playing&&(hourBreak||g.event||g.phase==='report'))
 let sheet:ReactNode=null
 const cancel=()=>{if(discard!==null)ask(null);else show('')}
 if(discard!==null)sheet=<><h2>Leave this recipe?</h2><p>Changes to this draft will be lost.</p><div className="row"><button onClick={cancel}>Keep editing</button><button className="mini danger" onClick={()=>{move(discard);ask(null)}}>Discard</button></div></>
 else if(popup==='talk'&&ticket)sheet=<Conversation game={g} order={ticket} change={fn=>{
   // A fresh cup can move the selected order behind another ready ticket.
   // Keep the same guest in the conversation and on the receipt.
   select(ticket.id)
   return change(fn)
 }} close={cancel}/>
 else if(tableTalk)sheet=<TableTalk fromBook={tab==='policies'} g={g} name={popup.slice(6)} change={change} close={cancel}/>
 else if(popup==='settings')sheet=<Settings save={save} notify={msg} render={draw} close={cancel} replace={replace} state={saveState.current} recovery={store.recovery} quality={quality} setQuality={setQuality}
   quickLulls={quickLulls} setQuickLulls={setQuickLulls} inside={playing} speakers={playing&&!manual&&!tab&&!g.event&&(g.phase==='open'||g.phase==='planning')?()=>{cancel();go('policies')}:undefined}/>
 else if(popup==='journal'||popup==='reviews')sheet=<Journal g={g} reviews={popup==='reviews'}/>
 else if(popup==='guide')sheet=<Guide game={g} ticket={ticket} close={cancel}/>
 else if(popup==='closing'){
   const {total,wages,interest,power}=fixedCosts(g,g.time)
   const bills=new Intl.ListFormat('en').format(['Rent',wages?'wages':'',interest?'interest':'',power?'utilities':''].filter(Boolean))
   const line=g.orders.length
   sheet=<div className="last-orders">
     <span className="eyebrow"><DoorClosed size={16}/> {formatTime(g.time)}</span>
     <h2 id="close-early-title">Close early?</h2>
     <p>{line?'Stop new arrivals and finish '+(line===1?'the last ticket.':line+' tickets.'):'No tickets left. Settle up now.'}</p>
     {g.guests.length>0&&<p>Seated guests can finish their cups. Cutting a longer visit short can hurt your rating.</p>}
     <p>{bills} still due · <b>{money(total)}</b></p>
     {g.batches.some(b=>b.supplierAt===undefined)&&<p className="issue">Trays still in the oven count as waste at close.</p>}
     {g.batches.some(b=>b.supplierAt!==undefined)&&<p>Any bakes still waiting on ingredients will be canceled. Paid packs arrive next morning.</p>}
     <div>
       <button className="mini" onClick={cancel}>Keep open</button>
       <button className="solid" onClick={()=>{
         if(change(()=>closeDay(g))){
           visit('floor')
           setTab('')
           cancel()
           pause(false)
         }
       }}>Close doors</button>
     </div>
   </div>
 }
 return <main className="game" onClickCapture={e=>{
   const target=e.target instanceof Element?e.target.closest('button'):null
   if(!target?.closest('.floor'))return
   pointerControl.current=e.detail>0&&target.closest('.pace,.queue,.hud,.side-tools,.dialogue,.flip-ticket,.speaker,.dock')?target:null
 }}>
 <div key={session} className="world" inert={blocked}>
 {!playing&&!setup&&<>
 <div className="wordmark" aria-label="Café Days">
 <svg viewBox="0 0 54 48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round">
 <path d="M12 20h28c0 11-4 17-13 17S12 31 12 20Zm28 3q9-2 7 4-1 5-10 5M8 38q19 4 38 0M22 16c4-5-4-5 1-10m5 10c7-6-5-7 2-14m4 14q3-2 1-6"/>
 <path d="m8 9 1 4 4 1-4 1-1 4-1-4-4-1 4-1zm34-5 1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="currentColor" strokeWidth=".5"/>
 </svg>
 <span>Café Days</span></div>
 {controls}
 {edit&&<button className="glass cancel-brand" onClick={cancelBrand}>Cancel</button>}
 <BrandEditor initial={g.brand} seed={g.seed} edit={edit} save={b=>{
   const previous=setBranding(g,b,!edit)
   if(!edit){save.stage='menu';setTab('menu')}
   else if(previous)msg('Printed stock keeps its original art. Compare the new print in Merch.')
   setEdit(false);persist();draw()
 }}/>
 </>}
 {(playing||setup)&&<div className={"world"+(prep?" making-by-hand":"")} inert={setup||!!tab||!!prep}>
 <Floor game={g} lastPickup={lastCup&&{...lastCup,presented:presented===lastCup.id,shown:acknowledgePickup,finish:finishLast}} opening={opening} entered={()=>arrived(undefined)} setup={setup} notice={toast?.service&&live&&!locked&&room==='floor'?toast:undefined} speaker={popup==='talk'?ticket?.customer:tableTalk?popup.slice(6):undefined} go={go} change={change} tab={tab} quality={quality} visit={visit} room={visibleRoom} back={back} setBack={setBack} edit={()=>{setBack(null);setEdit(true)}} select={select} ticket={ticket} handoff={handoff} pass={pass} call={call} take={take} batch={()=>quick(true)} quick={()=>quick()} manual={()=>{
 if(change(()=>startOrder(g,ticket.id))){
   select(ticket.id);make(ticket.id)
   if(ticket.checkoutAt!==undefined)msg(ticket.customer+' · Hand prep after payment',true)
 }
 }} pause={()=>pause(!paused)} paused={!lastCup&&(paused||!!prep||blocked)} speed={speed} setSpeed={setSpeed} playback={lastCup?1:playback} stopFast={()=>setQuickLulls(false)} exploring={explore}
 open={()=>{
   const help=openingHelp(g)
   if(help){go(help.tab);return}
   if(change(()=>startShift(g))){arrived(g.orders.find(atRegister));pause(false);sound.door();select('')}
 }} show={show} controls={controls}/>
 </div>}
 {prep&&<Manual g={g} order={prep} quality={quality} skip={()=>make('')} finish={(accuracy,readings)=>{
 const working=g.orders.filter(o=>o.status==='making'||o.status==='packed')
 if(change(()=>finishLead(g,prep.id,accuracy,readings))){
   for(const order of working)if(order.status==='ready'){
     sound.ready(order,order.assigned!=='player'?undefined:()=>g.orders.includes(order))
   }
   if(!g.orders.includes(prep))msg(prep.customer+' collected the order',true)
   else msg('Technique '+Math.round(accuracy*100)+'% · '+(prep.status==='making'?'Finishing the order':prep.concern?'Check drink':'Ready to serve'),true)
 }
 make('')
 }}/>}
 {tab==='studio'?<Suspense fallback={<div className="overlay"><button className="solid" onClick={()=>move(studioBack.current)}>Opening design studio…</button></div>}>
   <Studio game={g} quality={quality} exit={()=>move(studioBack.current)} save={()=>{persist();draw();msg('Design applied')}}/>
 </Suspense>:(setup||tab)&&<Desk game={g} go={go} checkIn={checkIn} tab={tab||'menu'} change={change} setup={setup} editing={editing} onEditing={setEditing} onDirty={setDirty} back={()=>go('back')} finish={()=>{save.stage='play';setTab('');persist();draw()}}/>}
 </div>
 {blocked&&<div className="overlay modal" onMouseDown={e=>{if(e.target===e.currentTarget)cancel()}}>
 {sheet?<section className="paper sheet" role="dialog" aria-modal="true" aria-labelledby={popup==='closing'?'close-early-title':popup==='guide'?'shift-guide-title':popup==='talk'||tableTalk?'counter-speaker':popup==='journal'||popup==='reviews'?'shift-journal-title':popup==='settings'?'settings-title':undefined}>
 <button className="round dismiss" autoFocus onClick={cancel} aria-label="Close"><X size={19}/></button>{sheet}
 </section>:g.event?<Situation game={g} change={change}/>:hourBreak?<HourBreak game={g} change={change} simulate={()=>{
 if(change(()=>simulate(g))){select('');visit('floor');flash(null)}
 }} keep={()=>{if(change(()=>keepPlaying(g)))pause(false)}}/>:<Report game={g} advance={(holds,repeats,pickup,pack)=>{if(!change(()=>advanceMorning(g,holds,repeats,pickup,pack)))return;visit('floor');setSpeed(1);pause(false);select('')}}/>}
 </div>}
 {toast&&!toast.service&&<div role="status" className="toast">{toast.text}</div>}
 </main>
}
createRoot(document.getElementById('root')!).render(<App/>)
