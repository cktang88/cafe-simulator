import {bakeNotes,bakeReady,bakedMessage,bellTime,benchTime} from './bakeNotes'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import {
  ArrowDown, ArrowDownToLine, ArrowRight, ArrowUp, ArrowUpFromLine, Boxes, Check, ChevronDown, CircleAlert,
  ClipboardList, Clock3, Croissant, Flame, Minus, Plus, Snowflake, Wheat, X, type LucideIcon,
} from 'lucide-react'
import { prepCue, type PrepCue } from './audio'
import {
  available, BATCH_SIZE, editProduct, formatTime, freeQty, ingredients, money, ovenCapacity,
  productionQuote, restock, restockQuote, setAutoRestock, setPar, type Game, type Ingredient, type ProductionQuote, type Result,
} from './sim'
import { pantryTray } from './backroomAdvice'
import { ShelfSpecial } from './ShelfSpecial'
import { useQuote } from './management/common'
import { DeliveryChoice, usePackOrder } from './management/PackOrder'
import { deliveryTime, eta, manifest, packsShort } from './sim/deliveries'
import { qty } from './management/shelves'
import { overBudget } from './management/shiftPlan'
import { benchRecipe, benchStroke, benchTask } from './world/backBench'
import { loadOven, pullTray } from './sim/oven'
import { unloadAt } from './sim/products'
import { stockBays, stockFocus, type BackBay, type BackFocus, type StockBay, type ShelfZone } from './world/backView'
import { RefillReview } from './management/RefillReview'
import './backroom.css'

interface Props {
  game:Game
  room:string
  focus:BackFocus|null
  onFocus:(focus:BackFocus|null)=>void
  change:(fn:()=>unknown)=>void
  go:(tab:string)=>void
  paused?:boolean
}
interface PadProps extends Omit<Props,'focus'> {
  focus:BackFocus
  grip:RefObject<HTMLButtonElement|null>
  run:(action:()=>Result,message:string,to?:BackFocus,cue?:PrepCue)=>void
}
const names:Record<BackBay,string>={
  baking:'Baking bins',roastery:'Coffee & tea',supplies:'Cups & syrups',
  dairy:'Chilled drinks',produce:'Food & fruit',desk:'Receiving',bench:'Prep bench',oven:'Oven',rack:'Cooling rack',
}
const grouped:BackBay[][]=[['baking','roastery','supplies'],['dairy','produce'],['bench','oven','rack']]
const byId=new Map(ingredients.map(item=>[item.id,item]))
const expires=(g:Game,day:number)=>!day?'Shelf stable':day===g.day+1?'Use today':'Through day '+(day-1)
function start(bay:BackBay):BackFocus {
  return bay in stockBays ? {bay,item:stockBays[bay as StockBay][0]} : {bay}
}

function Pins({game:g,room,onFocus}:Props) {
  const hot=g.batches.some(b=>b.readyAt<=g.time)
  const pin=(x:number,y:number,label:string,Icon:LucideIcon,click:()=>void,ready=false)=>
    <button type="button" className={'pin'+(ready?' boh-hot':'')} style={{left:x+'%',top:y+'%'}} onClick={click}>
      <span><Icon size={18} strokeWidth={1.65}/></span><b>{label}</b>
    </button>
  return <div className="boh-pins">
    {room==='stock'?<>
      {pin(19,44,'Dry goods',Boxes,()=>onFocus(start('baking')))}
      {pin(49,49,'Receiving desk',ClipboardList,()=>onFocus(start('desk')))}
      {pin(80,43,'Cold storage',Snowflake,()=>onFocus(start('dairy')))}
    </>:<>
      {pin(22,43,'Cooling rack',Croissant,()=>onFocus(start('rack')))}
      {pin(47,67,'Prep bench',Wheat,()=>onFocus(start('bench')))}
      {pin(79,45,hot?'Ready to pull':g.batches.length?'Check oven':'Oven',Flame,()=>onFocus(start('oven')),hot)}
    </>}
  </div>
}

function Count({name,value,set,min=1,max,step=1}:{name:string;value:number;set:(n:number)=>void;min?:number;max:number;step?:number}){
  return <div className="boh-count">
    <button type="button" disabled={value<=min} aria-label={'Fewer '+name} onClick={()=>set(Math.max(min,value-step))}><Minus size={16}/></button>
    <output aria-label={name}>{value}</output>
    <button type="button" disabled={value>=max} aria-label={'More '+name} onClick={()=>set(Math.min(max,value+step))}><Plus size={16}/></button>
  </div>
}

function Budget({game,charge}:{game:Game;charge:number}){
  const excess=overBudget(game,charge)
  if(charge>game.money)return <p className="boh-alert">Only {money(game.money)} available</p>
  return excess>0?<p className="boh-alert">Would put spending {money(excess)} over budget</p>:null
}

function Supplies({game:g,focus,onFocus,run,go,change}:PadProps) {
  const ids:readonly string[]=stockBays[focus.bay as StockBay]
  const id=focus.item && ids.includes(focus.item)?focus.item:ids[0]
  const item=byId.get(id)!
  const order=usePackOrder(g,item)
  const {planning,packs,receipt,adjust,quote:{limit,cost,blocked,due}}=order
  const buy=useQuote(cost+'@'+due,()=>run(order.order,order.confirmation,undefined,'pack'))
  const stock=g.inventory[id],held=stock.qty-freeQty(g,id)
  const need=packsShort(g,item)
  const tray=pantryTray(g,id)
  return <>
    <label className="boh-choice">
      <select aria-label="Ingredient" value={id} onChange={e=>onFocus({bay:focus.bay,item:e.target.value})}>
        {ids.map(key=><option key={key} value={key}>{byId.get(key)!.name}</option>)}
      </select><ChevronDown size={19}/>
    </label>
    <div className="boh-line"><strong>On the shelf</strong><b>{qty(stock.qty,item)}</b></div>
    {held>0 && <p>{qty(held,item)} reserved · {qty(freeQty(g,id),item)} free</p>}
    {!stock.lots.length ? <p className="boh-alert">Empty shelf</p> :
      <div className="boh-lots" role="list" aria-label="Stock lots, oldest first">
        {stock.lots.map((lot,i)=><div className="boh-line" role="listitem" key={i}>
          <span>{qty(lot.qty,item)}</span>
          <span className={lot.expires===g.day+1?'boh-alert':''}>{expires(g,lot.expires)}</span>
        </div>)}
      </div>}
    {manifest(g,id).map(d=><div className="boh-line" key={d.due}>
      <strong>Paid · {qty(item.pack*d.count,item)}</strong><b>{deliveryTime(d.due)}</b>
    </div>)}
    <ShelfSpecial game={g} item={item} change={change}/>
    {tray&&<button type="button" className="boh-link boh-use" onClick={()=>go('visit:kitchen/'+tray.recipe.id+'/1')}>
      <Wheat size={16}/><span>Use {qty(tray.amount,item)} for {tray.recipe.name}</span><ArrowRight size={14}/>
    </button>}
    {limit?<><div className="boh-line">
      <div><strong>Order packs · {limit} max</strong><p>{qty(item.pack,item)} · {money(item.cost)} each</p></div>
      <Count name="packs" value={packs} set={adjust} max={limit}/>
    </div>
    {need>0 && need!==packs && <button type="button" className="boh-link" onClick={()=>{order.choose('route');adjust(need)}}>
      Set to target · {need} {need===1?'pack':'packs'} <ArrowRight size={15}/>
    </button>}
    <DeliveryChoice game={g} order={order}/>
    {receipt?<button type="button" className="boh-buy" onClick={()=>adjust(1)}><Check size={16}/>Order again</button>:
      <button type="button" className="boh-buy" disabled={!!blocked} {...buy}>
        {planning?'Receive':'Order'} {qty(item.pack*packs,item)} · {money(cost)}
      </button>}
    {!receipt&&<Budget game={g} charge={cost}/>}</>:<p>Shelf full, including incoming packs.</p>}
    <div className="boh-line">
      <div><strong>Target · {item.unit}</strong><p>{!stock.par?'No refill':g.autoRestock?'Refill at dawn':'Auto order off'}</p></div>
      <Count name="target packs" value={stock.par} min={0} step={item.pack} max={item.pack*10}
        set={n=>run(()=>setPar(g,id,n),'Target set to '+qty(n,item))}/>
    </div>
    <RefillReview key={id} game={g} item={id} change={change}/>
    <button type="button" className="boh-link" onClick={()=>go('stock')}>Full inventory <ArrowRight size={14}/></button>
  </>
}

function Receiving({game:g,run,go,onFocus,change}:PadProps) {
  const due=ingredients.filter(i=>packsShort(g,i)>0)
  const booked=manifest(g)
  const arrival=g.phase==='planning'?'':'Due '+deliveryTime(eta(g))
  const expiresToday=ingredients.filter(i=>g.inventory[i.id].lots[0]?.expires===g.day+1)
  const quote=restockQuote(g)
  const buy=useQuote(quote+arrival,()=>run(
    ()=>quote===restockQuote(g)?restock(g):'The supply quote changed. Check your order.',
    (arrival||'Shelves filled')+' · '+money(quote),undefined,'pack'))
  const jump=(item:Ingredient)=>{
    const next=stockFocus(item.id)
    if(next)onFocus(next)
  }
  return <>
    {booked.length>0&&<>
      <strong>Paid deliveries</strong>
      <div className="boh-list">{booked.map(d=><button type="button" key={d.id+'-'+d.due} onClick={()=>jump(byId.get(d.id)!)}>
        <span>{d.count} × {byId.get(d.id)!.name}</span><b>{deliveryTime(d.due)}</b>
      </button>)}</div>
    </>}
    <RefillReview game={g} change={change}/>
    <div className="boh-line"><strong>Supplier order</strong><b>{money(quote)}</b></div>
    {due.length?<div className="boh-list">{due.map(item=>{
      const packs=packsShort(g,item)
      return <button type="button" key={item.id} onClick={()=>jump(item)}>
        <span>{packs} × {item.name}</span><b>{money(packs*item.cost)}</b>
      </button>
    })}</div>:<p>{booked.length?'Orders cover all targets.':'All shelves are at their targets.'}</p>}
    {arrival&&due.length>0&&<p>{arrival} · regular delivery</p>}
    <button type="button" disabled={!due.length || quote>g.money} className="boh-buy" {...buy}>
      {arrival?'Place':'Receive'} order · {money(quote)}
    </button>
    <Budget game={g} charge={quote}/>
    <label className="boh-toggle">
      <input type="checkbox" checked={g.autoRestock} onChange={e=>{
        const enabled=e.target.checked
        run(()=>setAutoRestock(g,enabled),enabled?'Morning deliveries on':'Morning deliveries off')
      }}/>Refill to targets each morning
    </label>
    {expiresToday.length>0 && <>
      <strong className="boh-alert">Use before closing</strong>
      <div className="boh-list">{expiresToday.map(item=><button type="button" key={item.id} onClick={()=>jump(item)}>
        <span>{item.name}</span><b>{qty(g.inventory[item.id].lots[0].qty,item)}</b>
      </button>)}</div>
    </>}
    <div className="boh-line">
      <button type="button" className="boh-link" onClick={()=>go('stock')}>Full inventory <ArrowRight size={14}/></button>
      <button type="button" className="boh-link" onClick={()=>go('finance')}>Accounts <ArrowRight size={14}/></button>
    </div>
  </>
}

function CoolingRack({game:g,focus,onFocus,run,go}:PadProps){
  const products=g.products.filter(p=>p.category==='bakery' && p.stock)
    .sort((a,b)=>Number(b.enabled)-Number(a.enabled))
  const selected=products.find(p=>p.id===focus.item)??products[0]
  return <>
    <div className="boh-line"><strong>Fresh today</strong><b>{products.reduce((n,p)=>n+p.stock,0)} pieces</b></div>
    {selected?<>
      <div className="boh-list">{products.map(p=>
        <button type="button" key={p.id} aria-pressed={selected===p} onClick={()=>onFocus({bay:'rack',item:p.id})}>
          <span>{p.name}{!p.enabled?' · Off menu':''}</span><b>{p.stock}</b>
        </button>)}</div>
      <div className="boh-line"><strong>{selected.name}</strong><b>{money(selected.price)}</b></div>
      <p>{available(g,selected)} available · {selected.stock-available(g,selected)} reserved</p>
      <button type="button" className="boh-link" onClick={()=>{
        const enabled=!selected.enabled
        run(()=>editProduct(g,selected.id,{enabled}),enabled?'Added to the menu':'Removed from the menu',{bay:'rack',item:selected.id})
      }}>{selected.enabled?'Take off menu':'Add to menu'} <ArrowRight size={14}/></button>
    </>:<p>The rack is empty. Your next batch will cool here.</p>}
    <button type="button" className="boh-buy" onClick={()=>onFocus({bay:'oven',item:selected?.id})}>
      <Flame size={17}/> {selected?'Bake more':'Use oven'}
    </button>
    <button type="button" className="boh-link" onClick={()=>go('bakery')}>Recipes &amp; morning prep <ArrowRight size={14}/></button>
  </>
}

/** The handle follows the projected lip of the real selected tray. A tap
 * has the same effect as a completed drag. Canceling a drag changes no stock. */
function TrayGrip({focus,onFocus,grip,accept,charge}:Pick<PadProps,'focus'|'onFocus'|'grip'>&{
  accept:()=>void; charge:number
}){
  const pointer=useRef<{id:number;x:number;y:number;charge:number;moved:boolean;progress:number}|null>(null)
  const pulling=!!focus.pull
  const cost=charge?' · '+money(charge):''
  function cancel(){
    if(!pointer.current)return
    pointer.current=null
    if(focus.drag)onFocus({...focus,drag:0})
  }
  return <button ref={grip} type="button" className="boh-grip" aria-label={(pulling?'Pull tray':'Push tray')+cost}
    onPointerDown={e=>{
      if(!e.isPrimary || e.button!==0)return
      e.currentTarget.setPointerCapture(e.pointerId)
      pointer.current={id:e.pointerId,x:e.clientX,y:e.clientY,charge,moved:false,progress:0}
    }}
    onPointerMove={e=>{
      const p=pointer.current
      if(!p || e.pointerId!==p.id)return
      const dy=(e.clientY-p.y)*(pulling?1:-1)
      if(!p.moved && Math.hypot(e.clientX-p.x,dy)<5)return
      p.moved=true
      const amount=Math.round(24*Math.max(0,Math.min(1,dy/Math.min(93,window.innerHeight*.12))))/24
      if(p.progress===amount)return
      p.progress=amount
      onFocus({...focus,drag:amount})
    }}
    onPointerUp={e=>{
      const p=pointer.current
      if(!p || p.id!==e.pointerId)return
      pointer.current=null
      // Capture keeps sending releases outside the handle. Check the final
      // displacement too, since a fast swipe can skip pointermove entirely.
      const dx=e.clientX-p.x
      const dy=(e.clientY-p.y)*(pulling?1:-1)
      const tap=!p.moved && Math.hypot(dx,dy)<5
      const slide=dy>=.78*Math.min(93,window.innerHeight*.12) && dy>Math.abs(dx)
      if((tap || slide) && p.charge===charge)accept()
      else onFocus({...focus,drag:0})
    }}
    onPointerCancel={cancel}
    onLostPointerCapture={cancel}
    onClick={e=>{if(e.detail===0)accept()}}>
    {pulling?<ArrowDownToLine size={19}/>:<ArrowUpFromLine size={19}/>}
    <span>{pulling?'Pull':'Push'}{cost}</span>
  </button>
}

function ShapeGrip({focus,onFocus,grip,task,shape}:Pick<PadProps,'focus'|'onFocus'|'grip'>&{
  task:ReturnType<typeof benchTask>; shape:()=>void
}){
  const pointer=useRef<{id:number;x:number;y:number;reach:number;moved:boolean;progress:number}|null>(null)
  const across=task.stroke==='across'
  const Arrow=across?ArrowRight:task.stroke==='down'?ArrowDown:ArrowUp
  function cancel(){
    if(!pointer.current)return
    pointer.current=null
    onFocus({...focus,drag:0})
  }
  return <button ref={grip} type="button" className="boh-shape" aria-label={'Drag to '+task.action.toLowerCase()}
    onPointerDown={e=>{
      if(!e.isPrimary || e.button!==0 || pointer.current)return
      const box=e.currentTarget.getBoundingClientRect()
      e.currentTarget.setPointerCapture(e.pointerId)
      pointer.current={id:e.pointerId,x:e.clientX,y:e.clientY,reach:Math.min(128,(across?box.width:box.height)*.56),moved:false,progress:0}
    }}
    onPointerMove={e=>{
      const p=pointer.current
      if(!p || e.pointerId!==p.id)return
      const movement=benchStroke(task.stroke,e.clientX-p.x,e.clientY-p.y,p.reach)
      p.moved||=movement.moved
      if(p.progress===movement.progress)return
      p.progress=movement.progress
      onFocus({...focus,drag:p.progress})
    }}
    onPointerUp={e=>{
      const p=pointer.current
      if(!p || p.id!==e.pointerId)return
      pointer.current=null
      const movement=benchStroke(task.stroke,e.clientX-p.x,e.clientY-p.y,p.reach)
      if(movement.complete || (!p.moved&&!movement.moved))shape()
      else onFocus({...focus,drag:0})
    }}
    onPointerCancel={cancel}
    onLostPointerCapture={cancel}
    onClick={e=>{if(e.detail===0)shape()}}>
    <span><Arrow size={17} strokeWidth={2.3}/>{task.action}</span>
  </button>
}

function QuickBake({quote,bake}:{quote:ProductionQuote;bake:()=>void}){
  const {units,charge,supplierAt,dawn}=quote
  const buy=useQuote([units,charge,supplierAt].join('/'),bake)
  const price=charge?' · '+money(charge):''
  if(supplierAt&&quote.readyAt){
    const times='Delivery '+bellTime(supplierAt)+' · Ready '+bellTime(quote.readyAt)
    return <button type="button" className="boh-buy boh-book" disabled={!!quote.blocked} {...buy}
      aria-label={'Book bake'+price} aria-description={units+' pieces · '+times}>
      <span><Flame size={16}/> Book bake{price}</span>
      <small>{times}</small>
    </button>
  }
  return <button type="button" className="boh-link" disabled={!!quote.blocked} {...buy}>
    <Flame size={16}/>{dawn?'Bake now':'Start oven now'}{price}
  </button>
}

function Bench({game:g,focus,onFocus,run,go,grip}:PadProps) {
  const {recipe:p,recipes}=benchRecipe(g.products,focus.item)
  const [count,set]=useState(focus.load??1)
  if(!p)return <button type="button" className="boh-buy" onClick={()=>go('bakery')}>Create a recipe</button>
  const task=benchTask(p)
  const limit=productionQuote(g,p).limit
  const trays=Math.min(count,Math.max(1,limit))
  const quote=productionQuote(g,p,trays)
  const setRecipe=(id:string)=>onFocus({bay:'bench',item:id})
  const shape=()=>{
    prepCue(['muffin','cake','brownie','tart'].includes(p.base)?'pour':'sift')
    onFocus({bay:'bench',item:p.id,shaped:true})
  }
  const bake=()=>run(()=>loadOven(g,p.id,trays,quote.charge),
    bakedMessage(quote),{bay:quote.readyAt?'oven':'rack',item:p.id},quote.supplierAt?'pack':'heat')
  return <>
    <label className="boh-choice">
      <select aria-label="Pastry" value={p.id} onChange={e=>setRecipe(e.target.value)}>
        {recipes.map(product=><option key={product.id} value={product.id}>{product.name}</option>)}
      </select><ChevronDown size={19}/>
    </label>
    <div className="boh-line">
      <div><strong>{quote.units} pieces</strong><p>{trays===1?'1 tray':trays+' trays'}{!quote.blocked&&' · '+bakeReady(quote)}</p></div>
      <Count name="trays" value={trays} set={set} max={limit}/>
    </div>
    {!p.enabled && <p className="boh-alert">Off menu · List at the cooling rack</p>}
    {!quote.blocked&&bakeNotes(quote)&&<p>{bakeNotes(quote)}</p>}
    {quote.packs.length>0 && <p>Buy {quote.packs.map(line=>line.packs+' × '+line.name).join(', ')} · {money(quote.charge)}</p>}
    {!quote.blocked&&quote.charge>0&&<Budget game={g} charge={quote.charge}/>}
    {quote.blocked?<p className="boh-alert">{quote.blocked}</p>:quote.supplierAt?
      <QuickBake quote={quote} bake={bake}/>:<>
      {focus.shaped?<p className="boh-shaped"><Check size={16}/> {trays===1?'Tray ready':'Trays ready'} · <button type="button" className="boh-link" onClick={()=>setRecipe(p.id)}>Shape again</button></p>:
        <>
          <p>{task.instruction}</p>
          <ShapeGrip focus={focus} onFocus={onFocus} grip={grip} task={task} shape={shape}/>
        </>}
      <div className="boh-confirm">
        {focus.shaped?<button type="button" className="boh-buy"
          onClick={()=>onFocus({bay:'oven',item:p.id,load:trays,shaped:true})}>Carry to oven <ArrowRight size={17}/></button>:
          <button type="button" className="boh-buy" onClick={shape}><Wheat size={16}/>{task.action}</button>}
        <QuickBake quote={quote} bake={bake}/>
      </div>
    </>}
    {quote.blocked&&<button type="button" className="boh-buy" onClick={()=>onFocus({bay:'oven',item:p.id})}>Check oven</button>}
    <button type="button" className="boh-link" onClick={()=>go('bakery')}>Recipe book <ArrowRight size={14}/></button>
  </>
}


function Oven({game:g,focus,onFocus,run,paused,go,grip}:PadProps){
  const [count,set]=useState(1)
  const pastries=g.products.filter(p=>p.category==='bakery').sort((a,b)=>Number(b.enabled)-Number(a.enabled))
  const p=pastries.find(p=>p.id===focus.item)??pastries[0]
  const used=g.batches.reduce((n,b)=>n+b.qty/BATCH_SIZE,0)
  const capacity=ovenCapacity(g)
  const active=focus.pull && g.batches.includes(focus.pull) && focus.pull.readyAt<=g.time ? focus.pull : null
  const max=Math.max(1,p?productionQuote(g,p).limit:1)
  const trays=Math.min(max,focus.load??count)
  const quote=p?productionQuote(g,p,trays):null
  const morning=g.phase==='planning'
  const ready=g.batches.filter(b=>b.readyAt<=g.time)
  const prev=useRef(ready.length)
  const accept=()=>{
    if(active){
      run(()=>pullTray(g,active),active.qty+' moved to the rack',{bay:'rack',item:active.productId},'plate')
    }else if((focus.load||quote?.supplierAt) && p && quote && !quote.blocked){
      run(()=>loadOven(g,p.id,trays,quote.charge),bakedMessage(quote),
        {bay:quote.readyAt?'oven':'rack',item:p.id},quote.supplierAt?'pack':'heat')
      set(1)
    }
  }
  const slide=useQuote([p?.id,trays,quote?.charge,quote?.supplierAt].join('/'),accept)
  useEffect(()=>{
    if(ready.length>prev.current)prepCue('plate')
    prev.current=ready.length
  },[ready.length])
  useEffect(()=>{
    if(focus.pull&&!active)onFocus({bay:'oven',item:focus.pull.productId})
  },[active,focus,onFocus])

  return <>
    {!morning && <div className="boh-line boh-service">
      <span><Clock3 size={15}/> {paused?'Service paused':g.phase==='closing'?'Closing':'Café clock running'}</span>
      <b>{g.orders.length} {g.orders.length===1?'ticket':'tickets'}</b>
    </div>}
    {(active || (focus.load && quote && !quote.blocked && !quote.supplierAt && used+trays<=capacity)) &&
      <TrayGrip focus={focus} onFocus={onFocus} grip={grip} charge={active?0:quote?.charge??0} accept={accept}/>}
    {active?<Pull game={g} focus={focus} onFocus={onFocus} accept={accept}/>:<>
      {!focus.load && <>
        {morning&&<div className="boh-line"><strong>Owner prep</strong><b>{benchTime(g)}</b></div>}
        <div className="boh-line"><strong>{morning?'Trays at opening':'Trays booked'}</strong><b>{used} / {capacity}</b></div>
        {!!g.batches.length && <div className="boh-list">
          {g.batches.map((b,i)=>{
            const done=b.readyAt<=g.time
            const name=g.products.find(p=>p.id===b.productId)!.name
            return <button type="button" key={i} disabled={!done} aria-pressed={done} onClick={()=>onFocus({bay:'oven',pull:b})}>
              <span>{b.qty} × {name}
                {b.supplierAt&&<small className="boh-due">Delivery {bellTime(b.supplierAt)}</small>}
                {done && <small className="boh-due">Auto at {formatTime(unloadAt(g,b))}</small>}</span><b>{done?'Open door':b.supplierAt||morning?bellTime(b.readyAt):Math.ceil(b.readyAt-g.time)+' min'}</b>
            </button>
          })}
        </div>}
      </>}
      {!(p&&quote)?<p>Add a recipe in the bakery book first.</p>:(morning||used<capacity)&&<>
        {focus.load?<div className="boh-line"><strong>{p.name}</strong><b>{quote.units} pieces</b></div>:
          <label className="boh-choice">
            <select aria-label="Pastry" value={p.id} onChange={e=>onFocus({bay:'oven',item:e.target.value})}>
              {pastries.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}
            </select><ChevronDown size={19}/>
          </label>}
        {!p.enabled && <p className="boh-alert">Off menu · List at the cooling rack</p>}
        {!focus.load && <div className="boh-line"><div><strong>{quote.units} pieces</strong>
          <p>{BATCH_SIZE} on each tray</p></div>
          <Count name="trays" value={trays} set={set} max={max}/>
        </div>}
        {focus.load && <div className="boh-lots">
          {Object.entries(p.ingredients).map(([id,value])=><div className="boh-line" key={id}>
            <span>{byId.get(id)!.name}</span><span>{qty(value*quote.units,byId.get(id)!)}</span>
          </div>)}
        </div>}
        {!!quote.packs.length && <p>Buy {quote.packs.map(line=>line.packs+' × '+line.name).join(', ')} · {money(quote.charge)}</p>}
        {!quote.blocked&&quote.charge>0&&<Budget game={g} charge={quote.charge}/>}
        {quote.blocked?<p className="boh-alert">{quote.blocked}</p>:<>
          {!quote.supplierAt&&bakeNotes(quote)&&<p>{bakeNotes(quote)}</p>}
          {!quote.supplierAt&&<p>{bakeReady(quote)}{!morning&&' · Pull by hand or leave to auto-unload'}</p>}
        </>}
        <div className="boh-confirm">
          {quote.supplierAt?<QuickBake quote={quote} bake={accept}/>:focus.load?<>
            <button type="button" className="boh-buy" disabled={!!quote.blocked} {...slide}><ArrowUpFromLine size={17}/> {morning?quote.readyAt?'Start bake':'Bake & cool':'Slide in & start'}{quote.charge?' · '+money(quote.charge):''}</button>
            <button type="button" className="boh-link" onClick={()=>onFocus({
              bay:'bench',item:p.id,load:trays,shaped:focus.shaped,
            })}>Return dough to bench</button>
          </>:<button type="button" className="boh-buy" disabled={!!quote.blocked}
            onClick={()=>onFocus({bay:'oven',item:p.id,load:trays})}>
            <Flame size={17}/> {trays>1?'Prepare '+trays+' trays':'Prepare tray'}
            {!!quote.charge && <span aria-hidden="true"> · {money(quote.charge)}</span>}
          </button>}
        </div>
      </>}
      {!focus.load&&<div className="boh-line">
        <button type="button" className="boh-link" onClick={()=>go('bakery')}>Quick bake <ArrowRight size={14}/></button>
        <button type="button" className="boh-link" onClick={()=>go('equipment')}>Oven care <ArrowRight size={14}/></button>
      </div>}
    </>}
  </>
}

function Pull({game:g,focus,onFocus,accept}:Pick<PadProps,'game'|'focus'|'onFocus'>&{accept:()=>void}) {
  const batch=focus.pull!
  const p=g.products.find(item=>item.id===batch.productId)!
  return <>
    <div className="boh-line"><strong>{p.name}</strong><b>{batch.qty} pieces</b></div>
    <p>Heat off · Automatic transfer at {formatTime(unloadAt(g,batch))}</p>
    <button type="button" className="boh-buy" onClick={accept}>
      <ArrowDownToLine size={17}/> Pull to cooling rack
    </button>
    <button type="button" className="boh-link" onClick={()=>onFocus({bay:'oven',item:p.id})}>Close oven door</button>
  </>
}

export function Backroom(props:Props){
  const {game:g,focus,onFocus}=props
  const [note,tell]=useState('')
  const [zones,setZones]=useState<ShelfZone[]>([])
  const [error,warn]=useState(false)
  const close=useRef<HTMLButtonElement>(null)
  const grip=useRef<HTMLButtonElement>(null)
  const area=useRef<HTMLDivElement>(null)
  const bay=focus?.bay
  const active=!!focus
  useLayoutEffect(()=>{
    if(active)close.current?.focus({preventScroll:true})
  },[active])
  const ingredient=bay && bay in stockBays ? focus?.item??stockBays[bay as StockBay][0] : undefined
  // The inventory book picks an ingredient. Walk mode can also arrive at
  // the entire bay, so match its initial camera and labels to the selector.
  useLayoutEffect(()=>{
    if(ingredient && focus && (focus.shelves!==setZones||!focus.item)){
      setZones([])
      onFocus({...focus,item:ingredient,shelves:setZones})
    }
  },[focus,ingredient,onFocus])
  useLayoutEffect(()=>{area.current?.scrollTo(0,0)},[bay,ingredient,focus?.load,focus?.pull])
  useEffect(()=>{
    if(!note)return
    const timer=setTimeout(()=>tell(''),3600)
    return ()=>clearTimeout(timer)
  },[note])
  useEffect(()=>{
    if(!active)return
    const key=(e:KeyboardEvent)=>{
      if(e.key!=='Escape'||e.defaultPrevented||document.querySelector('.overlay'))return
      e.stopImmediatePropagation()
      e.preventDefault()
      onFocus(null)
      setZones([])
      tell('')
    }
    window.addEventListener('keydown',key,true)
    return ()=>window.removeEventListener('keydown',key,true)
  },[active,onFocus])
  const position=(x:number,y:number,w?:number,h?:number)=>{
    const handle=grip.current
    if(!handle)return
    handle.style.left=x*100+'vw'
    handle.style.top=y*100+'dvh'
    if(w&&h){
      handle.style.width=w*100+'vw'
      handle.style.height=h*100+'dvh'
    }
    handle.hidden=false
    handle.dataset.placed='true'
  }
  useLayoutEffect(()=>{
    if(focus?.bay==='bench' && !focus.grip)onFocus({...focus,grip:position})
  },[focus,onFocus])
  const navigate=(to:BackFocus|null)=>{
    tell('')
    if(!to || to.bay!==bay)setZones([])
    onFocus(to && (to.load || to.pull || to.bay==='bench') ? {...to,grip:position} :
      to && to.bay in stockBays ? {...to,shelves:setZones} : to)
  }
  if(!focus)return <Pins {...props} onFocus={navigate}/>
  const run:PadProps['run']=(action,message,to,cue)=>props.change(()=>{
    const issue=action()
    warn(!!issue)
    tell(issue||message)
    if(!issue){
      if(cue)prepCue(cue)
      if(to)onFocus(to)
    }
    return issue
  })
  const pad:PadProps={...props,focus,onFocus:navigate,run,grip}
  const group=grouped.find(items=>items.includes(focus.bay))
  const cold=focus.bay==='dairy'||focus.bay==='produce'
  const title=props.room==='kitchen'?'Bakehouse':focus.bay==='desk'?'Receiving desk':cold?'Cold storage':'Dry goods'
  return <>
  {focus.bay in stockBays && zones.map(({id,x,y,width,height,tag},i)=>{
    const next=stockFocus(id)
    if(!next)return null
    const item=byId.get(id)!
    const stock=g.inventory[id]
    const free=freeQty(g,id)
    const warning=stock.lots[0]?.expires===g.day+1?' · Use today':''
    const detail=!stock.qty?'Empty shelf':!free?'Reserved for tickets':qty(free,item)+(free<stock.qty?' free':'')+warning
    return <button key={id+i} type="button" className="boh-zone" aria-label={'Inspect '+item.name} aria-description={detail}
      style={{left:x*100+'%',top:y*100+'%',width:width*100+'%',height:height*100+'%','--pin-x':x*100+'vw'} as CSSProperties}
      onClick={()=>navigate(next)}>
      {tag&&<i aria-hidden="true" style={{
        left:50+(tag.x-x)/width*100+'%',top:50+(tag.y-y)/height*100+'%',
        width:tag.width/width*100+'%',height:tag.height/height*100+'%',
      }}/>}
      <span className={y-height*.5<.24?'boh-below':undefined}><strong>{item.name}</strong>{detail}</span>
    </button>
  })}
  <aside className="boh-pad" aria-label={title}>
    <header>
      <div><small>Day {g.day} · {g.brand.name}</small><h2>{title}</h2></div>
      <button ref={close} type="button" aria-label="Close station" onClick={()=>navigate(null)}><X size={22}/></button>
    </header>
    {group && <nav aria-label="Work station">{group.map(id=><button type="button" key={id} aria-pressed={id===bay}
      onClick={()=>navigate(props.room==='kitchen'?{bay:id,item:focus.item??focus.pull?.productId}:start(id))}>{names[id]}</button>)}</nav>}
    <div className="boh-scroll" ref={area}>
      {bay==='bench'?<Bench {...pad}/>:bay==='desk'?<Receiving {...pad}/>:bay==='rack'?<CoolingRack {...pad}/>:
        bay==='oven'?<Oven {...pad}/>:<Supplies key={bay+'-'+ingredient} {...pad}/>}
    </div>
    {!!note && <div role="status" className={'boh-note'+(error?' boh-error':'')}>
      {error?<CircleAlert size={16}/>:<Check size={16}/>} {note}
    </div>}
  </aside>
  </>
}
