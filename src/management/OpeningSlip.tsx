import { Check } from 'lucide-react'
import { useState } from 'react'
import { ProductArt } from '../Art'
import { BATCH_SIZE, formatTime, MAX_LOAN, money, openingHelp } from '../sim'
import { cancelPreorder, preorderPlan, supplyPreorder } from '../sim/preorder'
import { prepareToOpen } from '../sim/recovery'
import { useQuote, type PanelProps } from './common'
import './openingSlip.css'

function TeamPickup({game,go,change}:PanelProps){
  const [asked,ask]=useState(false)
  const info=preorderPlan(game)!
  const {ticket,plan,cost,issue,policy,charge,confirmation}=info
  const recipe=game.products.find(p=>p.id===plan.productId)!
  const buy=useQuote(confirmation,()=>change(()=>supplyPreorder(game,confirmation)))
  const short=charge>0&&charge>game.money&&!policy
  const canBorrow=charge<=game.money+MAX_LOAN-game.loan
  return <section className="opening-slip" aria-label="Team pickup">
    <div className="slip-recipe">
      <ProductArt product={recipe} brand={game.brand} size={54}/>
      <div>
        <span className="mg-eyebrow">{plan.customer} · {formatTime(game.openHour*60)} pickup</span>
        <h3>3 × {plan.name}{plan.modifier?' · '+plan.modifier:''}</h3>
        <p>{money(ticket.total)} due · {money(cost)} in supplies · ~{Math.ceil(ticket.duration)}&nbsp;min</p>
        {issue?<p className="mg-warn">{issue} {short&&!canBorrow&&'Over your credit limit. Cancel to open.'}</p>:<small>Ready to prep · {plan.until===game.day?'Last pickup':plan.until-game.day+1+' pickups left'}</small>}
      </div>
    </div>
    {asked?<div className="slip-accept">
      <button className="mg-button" autoFocus onClick={()=>ask(false)}>Keep pickups</button>
      <button className="mg-danger" data-purchase onClick={()=>change(()=>cancelPreorder(game))}>Cancel remaining</button>
    </div>:<div className="slip-accept">
      <button className="mg-link" onClick={()=>ask(true)}>Cancel series</button>
      {policy?<button className="mg-primary" onClick={()=>go(game.house?.service==='here'?'policies':'hours')}>Review {game.house?.service==='here'?'rules':'hours'}</button>:
        short?canBorrow&&<button className="mg-primary" onClick={()=>go('finance')}>Review credit</button>:
        charge?<button className="mg-primary" data-purchase {...buy}>Buy packs · {money(charge)}</button>:
        <button className="mg-button" onClick={()=>go('')}>Back to café</button>}
    </div>}
  </section>
}

// Stay on the relevant page so the owner can always choose another item,
// a different quantity or a different source of credit.
export function OpeningSlip(props:PanelProps) {
  const {game,tab,change,go}=props
  const [review,confirm]=useState('')
  const [receipt,record]=useState('')
  const help=openingHelp(game)
  const plan=help?.starter
  const signing=!!plan&&review===plan.confirmation
  const accept=useQuote(plan?.confirmation??'',()=>{
    if(!plan)return
    change(()=>{
      const error=prepareToOpen(game,plan.confirmation)
      if(!error)record(plan.item.name+' listed at '+money(plan.price))
      return error
    })
  })
  if(game.preorder&&tab==='menu')return <TeamPickup {...props}/>
  if(!help)return receipt?<div className="opening-slip mg-between" role="status">
    <div className="mg-stack mg-tight">
      <strong className="mg-row"><Check size={16}/> Ready to open</strong>
      <span>{receipt}</span>
    </div>
    <button className="mg-button" onClick={()=>go('')}>Back to café</button>
  </div>:null
  if(help.tab!==tab||help.offer)return null
  if(!plan)return <p className="mg-callout mg-warn">{help.message}</p>
  const {item,price,cost,order,bank,balance,interest}=plan
  const bake=!item.stock&&item.category==='bakery'
  const packs=order.map(line=>line.packs+' × '+line.name).join(', ')
  const task=bake?'Bake '+BATCH_SIZE+' & list':cost?'Order & list':'List on menu'
  const changePrice=!!item.id&&item.price!==price
  return <section className="opening-slip" aria-label="Opening plan">
    <div className="slip-recipe">
      <ProductArt product={item} brand={game.brand} size={54}/>
      <div>
        <span className="mg-eyebrow">Before opening</span>
        <h3>{item.name} · {money(price)}</h3>
        <p>{!item.id&&'New recipe · '}{!cost?'Use stock on hand':(packs||'1 × '+item.name)+' · '+money(cost)}</p>
        {changePrice&&<p>Replaces your {money(item.price)} price.</p>}
      </div>
    </div>
    {bank>0&&<p>Borrow {money(bank)}{game.money<0?' including the overdraft':''}. You’ll owe {money(balance)} at {money(interest)} interest per day.</p>}
    {(bank>0||changePrice)&&!signing?
      <button type="button" className="mg-primary" onClick={()=>confirm(plan.confirmation)}>Review plan</button>:
      <div className="slip-accept">
        {signing&&<button type="button" className="mg-button" autoFocus onClick={()=>confirm('')}>Cancel</button>}
        <button type="button" data-purchase className="mg-primary" {...accept}>
          {bank?'Borrow '+money(bank)+' & list':task+(cost?' · '+money(cost):'')}
        </button>
      </div>}
  </section>
}
