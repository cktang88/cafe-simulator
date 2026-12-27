import {useRef,useState} from 'react'
import {Check,ChevronDown,ChevronLeft,ChevronRight} from 'lucide-react'
import {setSuggestedPar,stockAdvice,type TargetChange} from '../sim/parAdvice'
import {type Game} from '../sim'
import {cash,money,useQuote,type PanelProps} from './common'
import {qty} from './shelves'
import './refillReview.css'

type Props=Pick<PanelProps,'game'|'change'>&{item?:string}

function history({days,hits,loss}:TargetChange){
  return (hits?hits+' missed orders':money(loss)+' expired')+' in '+days+' shifts'
}
function reason({target,hits}:TargetChange){
  if(!target)return 'Unused on this menu. Keep the stock you have.'
  if(hits)return 'Raise the target by one pack.'
  return 'Keep enough for your busiest shift plus a reserve.'
}
function orderCost({increase,target}:TargetChange){
  return increase?cash(Math.abs(increase))+(increase>0?' more':' less')+' if refilled now':
    target?'No change to today’s refill cost':'No new packs'
}

function TargetSlip({game:g,change,offer,done}:{game:Game;change:Props['change'];offer:TargetChange;done:()=>void}){
  const {item,target,par,key}=offer
  const update=useQuote(key,()=>change(()=>{
    const issue=setSuggestedPar(g,item.id,key)
    if(!issue)done()
    return issue
  }))
  return <div className="target-slip">
    <div className="target-facts">
      <strong>{item.name} · {qty(par,item)} → {target?qty(target,item):'Off'}</strong>
      <small>{reason(offer)}</small>
      <small>{orderCost(offer)}</small>
    </div>
    <button type="button" aria-label={(target?'Set target for ':'Stop refilling ')+item.name} {...update}>
      {target?'Set target':'Stop refill'} <Check size={15} aria-hidden/>
    </button>
  </div>
}

// The same note is readable on the receiving pad, inside a shelf and in
// the stock book. Only one suggestion opens at a time. Buying stays separate.
export function RefillReview({game:g,change,item}:Props){
  const card=useRef<HTMLDetailsElement>(null)
  const [index,select]=useState(0)
  const [saved,note]=useState<TargetChange>()
  const rows=stockAdvice(g).filter(r=>!item||r.item.id===item)
  const at=Math.min(index,rows.length-1)
  const offer=rows[at]
  const updated=saved&&g.inventory[saved.item.id].par===saved.target&&(!item||item===saved.item.id)
  if(!offer&&!updated)return null
  return <div className="target-review">
    {updated&&<div role="status" className="target-done">
      <Check size={15} aria-hidden/>
      <span>{saved.item.name} · {saved.target?'Target '+qty(saved.target,saved.item):'Refill off'}. No order placed.</span>
    </div>}
    {offer&&<details ref={card}>
      <summary>
        <span><strong>{item?'Review target':offer.item.name}</strong>
          <small>{history(offer)}</small>
        </span>
        {rows.length>1&&<span>{at+1} / {rows.length}</span>}
        <ChevronDown size={17} aria-hidden/>
      </summary>
      <TargetSlip game={g} change={change} offer={offer} done={()=>{
        if(card.current){
          card.current.open=false
          card.current.querySelector('summary')?.focus({preventScroll:true})
        }
        note(offer)
      }}/>
      <div className="target-foot">
        <small>{g.autoRestock?'Applies to morning refills.':'Automatic ordering is off.'} No purchase now.</small>
        {rows.length>1&&<>
          <button type="button" aria-label="Previous target" onClick={()=>select((at+rows.length-1)%rows.length)}><ChevronLeft size={17}/></button>
          <button type="button" aria-label="Next target" onClick={()=>select((at+1)%rows.length)}><ChevronRight size={17}/></button>
        </>}
      </div>
    </details>}
  </div>
}
