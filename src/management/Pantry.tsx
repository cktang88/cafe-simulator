import { ArrowRight, Boxes, Check, ChevronDown, Search, ShoppingBasket, X } from 'lucide-react'
import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { buyStock, restock, restockQuote, setAutoRestock, setPar, type Result } from '../sim'
import { cents, spending } from '../sim/common'
import { prepCue } from '../audio'
import { money, Stepper, type PanelProps } from './common'
import { inventoryLines, qty, shelfGroups, supplyAlert, type Count, type Filter } from './shelves'
import { SupplyArt } from './SupplyArt'
import './pantry.css'

// A press can blur a number field and change the price before release.
// Only charge the price that was visible at the start of the press.
function useQuote(price:number,order:()=>void){
  const pressed=useRef<number|null>(null)
  return {
    onPointerDown:()=>{pressed.current=price},
    onClick:(event:{detail:number})=>{
      if(!event.detail||pressed.current===null||pressed.current===price)order()
      pressed.current=null
    },
  }
}

interface SlipProps extends PanelProps {
  line:Count
  close:()=>void
  receive:(fn:()=>Result,description:string)=>void
}

function OrderSlip({game:g,change,go,line,close,receive,setup}:SlipProps){
  const {stock,item,held,free,short}=line
  const [packs,setPacks]=useState(1)
  const [bought,mark]=useState(0)
  const slip=useRef<HTMLDivElement>(null)
  const inMenu=g.products.filter(p=>p.enabled&&(p.ingredients[item.id]||
    item.id==='cups'&&p.temp&&g.house?.service!=='here'))
  const cost=cents(item.cost*packs)
  const remaining=g.budget?cents(g.budget-spending(g.today)-cost):0
  const adjust=(n:number)=>{setPacks(n);mark(0)}
  const buy=useQuote(cost,()=>receive(()=>{
    const issue=buyStock(g,item.id,packs)
    if(!issue){mark(packs);setPacks(1)}
    return issue
  },'Received '+packs+' × '+item.name+' · '+money(cost)))
  useLayoutEffect(()=>{
    const el=slip.current!
    const book=el.closest('.mg')!
    // Keep the item and its quote on the same page, even when the
    // selected shelf is near the lower edge of a short phone.
    const available=book.clientHeight
    el.scrollIntoView({block:el.offsetHeight>available?'start':'nearest'})
  },[])
  return <div className="supply-slip" role="group" aria-label={item.name+' order'} id="supply-order" ref={slip}>
    <div className="slip-title">
      <SupplyArt id={item.id}/>
      <div>
        <h3>{item.name}</h3>
        <small>{qty(stock.qty,item)} on hand{held>0?' · '+qty(free,item)+' free':''}</small>
      </div>
      <button type="button" className="slip-close" onClick={close} aria-label="Close order"><X size={19}/></button>
    </div>
    <div className="slip-actions">
      <div className="order-supply">
        <div className="slip-caption"><strong>Packs</strong><small>{qty(item.pack,item)} · {money(item.cost)} each</small></div>
        <div className="buy-size">
          <Stepper name={item.name+' packs'} value={packs} min={1} max={100} onChange={adjust}/>
          {bought?<button className="mg-button" onClick={()=>mark(0)}><Check size={16}/>Order again</button>:
            <button className="mg-primary" aria-label={'Buy '+packs+' pack'+(packs===1?'':'s')+' of '+item.name+' for '+money(cost)}
              disabled={cost>g.money} {...buy}>Buy · {money(cost)}</button>}
        </div>
        {bought?<small className="mg-green">Received {qty(item.pack*bought,item)} · {money(item.cost*bought)}</small>:
          cost>g.money?<small className="mg-warn">Need {money(cost-g.money)} more cash</small>:
          remaining<0?<small className="mg-warn">Would put spending {money(-remaining)} over budget</small>:
          <small>Receive {qty(item.pack*packs,item)} · {money(g.money-cost)} cash left</small>}
      </div>
      <div className="supply-target">
        <div className="slip-caption"><strong>Target · {item.unit}</strong>
          <small>{!stock.par?'Off':g.autoRestock?'Refill at dawn':'Manual refill'}</small>
        </div>
        <div className="buy-size">
          <Stepper name={item.name+' target'} value={stock.par} step={item.pack} max={item.pack*10}
            onChange={n=>change(()=>setPar(g,item.id,n))}/>
          {short!==packs&&short>0?
            <button className="mg-link" onClick={()=>adjust(short)}>Set {short} {short===1?'pack':'packs'}<ArrowRight size={14}/></button>:
            <small>{short?short+(short===1?' pack':' packs')+' short':stock.par?'At target':'No target'}</small>}
        </div>
        <small>Set to zero to skip refills.</small>
      </div>
    </div>
    {held>0&&<p className="slip-note">{qty(held,item)} reserved for tickets.</p>}
    {item.id==='cups'&&<p className="slip-note">One cup and lid per takeaway drink.</p>}
    <div className="slip-foot">
      {item.shelfLife>0&&<details>
        <summary>{stock.lots.length?'Use by day '+(stock.lots[0].expires-1):item.shelfLife+' days fresh'}</summary>
        <p>{item.shelfLife} days of freshness · Oldest first</p>
        {stock.lots.map(lot=><div className="mg-between" key={lot.expires}>
          <span>{qty(lot.qty,item)}</span><b>Day {lot.expires-1}</b>
        </div>)}
      </details>}
      {!!inMenu.length&&<details>
        <summary>{inMenu.length} {inMenu.length===1?'recipe':'recipes'}</summary>
        <p>{inMenu.map(p=>p.name).join(', ')}</p>
      </details>}
      {!setup&&<button className="supply-tour" onClick={()=>go('visit:stock/'+item.id)}
        aria-label={'Inspect '+item.name+' on the shelf'}>Inspect shelf <ArrowRight size={15}/></button>}
    </div>
  </div>
}

export default function Pantry(props:PanelProps){
  const {game:g,change,go,setup}=props
  const [filter,setFilter]=useState<Filter>('all')
  const [query,search]=useState('')
  const [selected,select]=useState('')
  const [receipt,note]=useState('')
  const origin=useRef<HTMLButtonElement>(null)
  const status=useRef<HTMLDivElement>(null)
  const lines=inventoryLines(g)
  const groups=shelfGroups(lines,filter,query)
  const group=groups.find(s=>s.items.some(l=>l.item.id===selected))?.label
  const quote=restockQuote(g)
  const low=lines.filter(l=>l.low)
  const manual=low.filter(l=>!l.stock.par)
  const soon=lines.filter(l=>l.soon)
  const short=lines.filter(l=>l.short)
  const limit=g.budget?cents(g.budget-spending(g.today)):0
  const filters:[Filter,string][]=[
    ['all','All'],['low','Low · '+low.length],['soon','Expiring · '+soon.length],['short','Below target · '+short.length],
  ]
  const close=()=>{
    select('')
    origin.current?.focus({preventScroll:true})
    origin.current?.scrollIntoView({block:'nearest'})
  }
  useLayoutEffect(()=>{
    if(selected&&!group)select('')
    if(receipt&&!selected)status.current?.scrollIntoView({block:'nearest'})
  },[selected,group,receipt])
  const receive=(fn:()=>Result,description:string)=>{
    change(()=>{
      const issue=fn()
      if(!issue){
        // A replenished item can disappear from Check first or from a
        // filter. Keep the player at the receipt instead of reopening its
        // order form on a different shelf.
        const updated=shelfGroups(inventoryLines(g),filter,query)
        if(!updated.find(s=>s.label===group)?.items.some(l=>l.item.id===selected))select('')
        note(description)
        prepCue('pack')
      }
      return issue
    })
  }
  const refill=useQuote(quote,()=>receive(()=>restock(g),
    'Refilled '+short.length+(short.length===1?' supply':' supplies')+' · '+money(quote)))
  return <div className="pantry" onKeyDown={event=>{
    if(event.key==='Escape'&&selected&&!event.defaultPrevented){
      event.preventDefault();event.stopPropagation();close()
    }
  }}>
    <div className="pantry-header">
      <div>
        <h3>{low.length?low.length+' running low':soon.length?'Use soon':short.length?short.length+' below target':'Pantry supplies'}</h3>
        {!setup&&<button className="supply-tour" onClick={()=>go('visit:stock')}><Boxes size={16}/> Visit stockroom <ArrowRight size={15}/></button>}
      </div>
      <div className="refill">
        <button className={quote?'mg-primary':'stocked'} disabled={!quote||quote>g.money} {...refill}>
          {quote?<><ShoppingBasket size={17}/>Refill all · {money(quote)}</>:<><Check size={16}/>All at target</>}
        </button>
        <label className="mg-check">
          <input type="checkbox" checked={g.autoRestock} aria-label="Refill automatically overnight"
            onChange={()=>change(()=>setAutoRestock(g,!g.autoRestock))}/>Refill overnight
        </label>
      </div>
    </div>
    <div className="supply-receipt" role="status" ref={status}>
      {receipt&&<p><Check size={15}/>{receipt}</p>}
      {quote>g.money?<p className="mg-warn">Short by {money(quote-g.money)}. Order individual packs below.</p>:
        !!g.budget&&quote>0&&quote>limit&&<p className="mg-warn">A full refill would put spending {money(quote-limit)} over budget.</p>}
      {manual.length>0&&<p className="mg-warn">{manual.map(l=>l.item.name).join(', ')} · Low with no refill target</p>}
    </div>
    <div className="stock-tools">
      <div className="supply-tabs" role="group" aria-label="Pantry filter">
        {filters.map(([id,name])=><button key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{name}</button>)}
      </div>
      <label className="supply-search">
        <Search size={16} aria-hidden/>
        <input type="search" placeholder="Find supplies" aria-label="Search supplies" value={query}
          onChange={e=>{search(e.target.value);select('')}}/>
      </label>
    </div>
    {groups.map(({label,items})=>{
      return <section className="pantry-shelf" key={label} aria-label={label}>
        <h4>{label}</h4>
        <div className="supplies">
          {items.map(line=>{
            const {item,free,low,soon}=line
            const active=selected===item.id
            const hint=supplyAlert(line,g.day)
            return <Fragment key={item.id}><button aria-expanded={active} aria-controls={active?'supply-order':undefined}
              className={'supply-label'+(low||soon?' urgent':'')} ref={active?origin:undefined} onClick={()=>{
                select(active?'':item.id)
                note('')
              }}>
              <SupplyArt id={item.id}/>
              <span><strong>{item.name}</strong>
                <small>{qty(free,item)}{line.held?' free':''}{hint&&<em>{hint}</em>}</small>
              </span><ChevronDown size={14}/>
            </button>
              {active&&<OrderSlip {...props} line={line} receive={receive} close={close}/>}
            </Fragment>
          })}
        </div>
      </section>
    })}
    {!groups.length&&<div className="supplies-empty">
      <p>{query?'No matching supplies.':filter==='soon'?'Nothing expires today or tomorrow.':filter==='low'?'No supplies running low.':'Everything is at target.'}</p>
      <button className="supply-tour" onClick={()=>{search('');setFilter('all');select('')}}>Show all supplies <ArrowRight size={16}/></button>
    </div>}
  </div>
}
