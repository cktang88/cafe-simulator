import {useState} from 'react'
import {buyStock,money,type Game,type Ingredient} from '../sim'
import {courierFee,courierMax,deliveryTime,eta,stockQuote,type Dispatch} from '../sim/deliveries'
import {qty} from './shelves'
import './packOrder.css'

export function usePackOrder(g:Game,item:Ingredient){
  const [packs,setPacks]=useState(1)
  const [method,setMethod]=useState<Dispatch>('route')
  const [receipt,note]=useState('')
  const planning=g.phase==='planning'
  const quote=stockQuote(g,item,packs,method)
  const adjust=(n:number)=>{setPacks(n);note('')}
  const choose=(m:Dispatch)=>{setMethod(m);note('')}
  const confirmation=(planning?'Received ':'Ordered ')+qty(item.pack*packs,item)+' · '+money(quote.cost)+
    (planning?'':' · '+deliveryTime(quote.due))
  function order(){
    const current=stockQuote(g,item,packs,method)
    if(current.due!==quote.due)return 'The next delivery time changed. Review the order.'
    const issue=buyStock(g,item.id,packs,method)
    if(!issue){
      setPacks(1)
      note(confirmation)
    }
    return issue
  }
  return {packs,adjust,method,choose,receipt,confirmation,planning,quote,order}
}

export function DeliveryChoice({game:g,order}:{game:Game;order:ReturnType<typeof usePackOrder>}){
  const {planning,method,choose,packs}=order
  if(planning)return null
  const courier=eta(g,'courier')
  return <div className="delivery-choice" role="group" aria-label="Delivery method">
    <button type="button" aria-pressed={method==='route'} onClick={()=>choose('route')}>
      <b>Regular</b><span>{deliveryTime(eta(g))} · free</span>
    </button>
    <button type="button" aria-pressed={method==='courier'} onClick={()=>choose('courier')}
      disabled={courier===null||packs>courierMax}>
      <b>Courier</b><span>{courier===null?'Closed':packs>courierMax?courierMax+' packs max':deliveryTime(courier)+' · +'+money(courierFee)}</span>
    </button>
  </div>
}
