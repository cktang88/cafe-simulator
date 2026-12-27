import {useLayoutEffect,useRef} from 'react'
import {ArrowRight,Banknote,Pause} from 'lucide-react'
import {pickupTime} from './sim/phone'
import {deliveryTime,eta,manifest} from './sim/deliveries'
import {chooseEvent,formatTime,ingredients} from './sim'
import {cash,type PanelProps} from './management/common'
import {callOutBudget,overBudget} from './management/shiftPlan'
import {ReplyList} from './ReplyList'

export function Situation({game:g,change}:Pick<PanelProps,'game'|'change'>){
  const event=g.event!
  const paper=useRef<HTMLElement>(null)
  const oat=event.id==='oat-drop'
  const pickup=pickupTime(g)
  const call=callOutBudget(g)
  const booked=oat&&manifest(g,'oat')[0]
  const usual=!oat?null:booked?'Already paid · '+booked.count+' L due '+deliveryTime(booked.due):
    'Order in Stock for '+cash(ingredients.find(i=>i.id==='oat')!.cost)+' per liter · Due '+deliveryTime(eta(g))
  // A shift can pause mid-keystroke. Focus the question, never a purchase.
  useLayoutEffect(()=>{paper.current?.focus({preventScroll:true})},[event])
  return <section ref={paper} tabIndex={-1} className="paper sheet situation" role="dialog"
    aria-modal="true" aria-labelledby="incident-title" aria-describedby="incident-description">
    <header>
      <div className="eyebrow">Day {g.day} · {formatTime(g.time)} <Pause size={12} fill="currentColor"/> Paused</div>
      <h2 id="incident-title">{event.title}</h2>
      <p id="incident-description">{event.description}{pickup&&<> <b>Pickup at {formatTime(pickup)}.</b></>}</p>
      {event.options.some(q=>q.cost>0)&&<div className="incident-cash">
        <Banknote size={18}/>Cash on hand <b>{cash(g.money)}</b>
      </div>}
    </header>
    <ReplyList>
      {event.options.map(({label,detail,cost},i)=>{
        const blocked=cost>0&&cost>g.money
        const excess=cost&&call?call.over:overBudget(g,cost)
        return <button className="choice" key={i} disabled={blocked} onClick={()=>change(()=>chooseEvent(g,i))}>
          <strong>{oat&&!cost?'Pass on express':label} {!blocked&&<ArrowRight size={17}/>}</strong>
          <small>{pickup&&i===0?'Prep starts automatically. Collect payment at pickup.':oat&&!cost?usual:detail}</small>
          {cost>0&&<span className="incident-charge">
            <b>{cash(cost)}</b>
            {blocked?<em>{cash(cost-g.money)} short</em>:<>
              {cash(g.money-cost)} left
              {!!call?.extra&&<em>+{cash(call.extra)} overtime at close</em>}
              {excess>0&&<em>{cash(excess)} over budget</em>}
            </>}
          </span>}
        </button>
      })}
    </ReplyList>
  </section>
}
