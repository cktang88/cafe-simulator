import {useEffect,useState} from 'react'
import {ArrowLeft,ChevronDown,Minus,Plus,Truck} from 'lucide-react'
import {freeQty,ingredients,money,type Ingredient} from './sim'
import {inbound} from './sim/deliveries'
import {withDelivery,type projection} from './sim/featured'
import {DeliveryChoice,usePackOrder} from './management/PackOrder'
import {overBudget} from './management/shiftPlan'
import {qty} from './management/shelves'
import type {PanelProps} from './management/common'

type Slip=Pick<PanelProps,'game'|'change'>&{
 forecast:ReturnType<typeof projection>
 back:(receipt?:string)=>void
}

export function HourDelivery(props:Slip){
 const {game:g,forecast,back}=props
 const choices=forecast.stock.map(name=>ingredients.find(i=>i.name===name)!)
 const [id,pick]=useState(choices[0].id)
 const item=choices.find(i=>i.id===id)??choices[0]
 return <section className="sheet paper hour-delivery" role="dialog" aria-modal="true" aria-labelledby="delivery-title"
   onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();back()}}}>
   <header>
     <button className="back-hour" onClick={()=>back()} aria-label="Back to forecast" autoFocus>
       <ArrowLeft size={18}/> Forecast
     </button>
     <span>Cash <b>{money(g.money)}</b></span>
   </header>
   <div className="choose-restock">
     <h2 id="delivery-title">Stock for today</h2>
     <label className="order-supply">
       <Truck size={19}/>
       <select value={item.id} onChange={e=>pick(e.target.value)} aria-label="Ingredient at risk">
         {choices.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}
       </select>
       <ChevronDown size={15}/>
     </label>
     <div className="on-hand">{qty(freeQty(g,item.id),item)} free
       {!!inbound(g,item.id)&&<> · {qty(item.pack*inbound(g,item.id),item)} due</>}
     </div>
   </div>
   <Compare key={item.id} item={item} {...props}/>
 </section>
}

function Compare({game:g,forecast,back,change,item}:Slip&{item:Ingredient}){
 const order=usePackOrder(g,item)
 const {packs,adjust,quote,method}=order
 const [preview,show]=useState<{key:string,value:ReturnType<typeof withDelivery>}>()
 const key=packs+'/'+method
 // Let quantity and method controls paint before replaying the afternoon.
 // A fast series of taps needs just one forecast.
 useEffect(()=>{
   const timer=window.setTimeout(()=>{
     show({key,value:withDelivery(g,item.id,packs,method)})
   },120)
   return ()=>window.clearTimeout(timer)
 },[g,item,packs,method,key])
 const alternative=preview?.key===key?preview.value:undefined
 const over=overBudget(g,quote.cost)
 const error=quote.blocked??alternative?.error
 const difference=alternative?alternative.served-forecast.served:0
 const confirm=()=>{
   if(error||!alternative)return
   change(()=>{
     const issue=order.order()
     if(!issue)back(item.name+' · '+order.confirmation)
     return issue
   })
 }
 return <>
   <div className="delivery-packs">
     <button aria-label="One less pack" onClick={()=>adjust(packs-1)} disabled={packs<=1}><Minus size={17}/></button>
     <span>{packs} {packs===1?'pack':'packs'} · {qty(item.pack*packs,item)}</span>
     <button aria-label="One more pack" onClick={()=>adjust(packs+1)} disabled={packs>=quote.limit}><Plus size={17}/></button>
   </div>
   <div className="choose-method">
     <DeliveryChoice game={g} order={order}/>
     <div className="pack-compare" role="status">
       {error?<p>{error}</p>:<>
         <div><span>Day profit</span><div className="original">{money(forecast.profit)}</div>
           <b>{alternative?money(alternative.profit):'…'}</b></div>
         <div><span>Closing cash</span><div className="original">{money(forecast.cash)}</div>
           <b>{alternative?money(alternative.cash):'…'}</b></div>
         <small>{over>0?money(over)+' over today’s budget':!alternative?'Checking the shift…':
           !difference?'No change in orders expected':Math.abs(difference)+(difference>0?' more':' fewer')+
             (Math.abs(difference)===1?' order':' orders')+' expected'}</small>
       </>}
     </div>
   </div>
   <button className="solid wide buy-pack" disabled={!!error||!alternative} onClick={confirm}>Order for {money(quote.cost)}</button>
 </>
}
