import { ArrowRight, Boxes, Check, ChevronDown, Search, ShoppingBasket, X } from 'lucide-react'
import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { restock, restockQuote, setAutoRestock, setPar, type Result } from '../sim'
import { deliveryTime, eta, manifest } from '../sim/deliveries'
import { DeliveryChoice, usePackOrder } from './PackOrder'
import { overBudget } from './shiftPlan'
import { prepCue } from '../audio'
import { clearSearch, money, Stepper, useQuote, type PanelProps } from './common'
import { inventoryLines, qty, shelfGroups, supplyAlert, type Count, type Filter } from './shelves'
import { SupplyArt } from './SupplyArt'
import { ShelfSpecial } from '../ShelfSpecial'
import {RefillReview} from './RefillReview'
import './pantry.css'

interface SlipProps extends PanelProps {
  line:Count
  close:()=>void
  receive:(fn:()=>Result,description:string)=>void
}

function OrderSlip({game:g,change,go,line,close,receive,setup}:SlipProps){
  const {stock,item,held,free,short,incoming}=line
  const order=usePackOrder(g,item)
  const {planning,packs,adjust,receipt,confirmation,quote:{cost,limit,blocked,due}}=order
  const slip=useRef<HTMLDivElement>(null)
  const inMenu=g.products.filter(p=>p.enabled&&(p.ingredients[item.id]||
    item.id==='cups'&&p.temp&&g.house?.service!=='here'))
  const excess=overBudget(g,cost)
  const buy=useQuote(cost+'@'+due,()=>receive(order.order,confirmation))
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
    {(!receipt||incoming.length>1)&&incoming.map(d=><p className="slip-inbound" key={d.due}>Paid · {qty(item.pack*d.count,item)} due {deliveryTime(d.due)}</p>)}
    {!setup&&<ShelfSpecial game={g} item={item} change={change}/>}
    <div className="slip-actions">
      <div className="order-supply">
        <div className="slip-caption"><strong>{limit?'Packs · '+limit+' max':'Shelf full'}</strong><small>{qty(item.pack,item)} · {money(item.cost)} each</small></div>
        {limit>0&&<>
          <DeliveryChoice game={g} order={order}/>
          <div className="buy-size">
            <Stepper name={item.name+' packs'} value={packs} min={1} max={limit} onChange={adjust}/>
            {receipt?<button className="mg-button" onClick={()=>adjust(1)}><Check size={16}/>Order again</button>:
              <button className="mg-primary" aria-label={'Buy '+packs+' pack'+(packs===1?'':'s')+' of '+item.name+' for '+money(cost)}
                data-purchase disabled={!!blocked} {...buy}>{planning?'Buy':'Order'} · {money(cost)}</button>}
          </div>
        </>}
        {receipt?<small className="mg-green">{receipt}</small>:
          !limit?<small>Incoming packs count toward shelf space.</small>:
          cost>g.money?<small className="mg-warn">Need {money(cost-g.money)} more cash</small>:
          blocked?<small className="mg-warn">{blocked}</small>:
          excess>0?<small className="mg-warn">Would put spending {money(excess)} over budget</small>:
          <small>{planning?'Receive ':'Order '}{qty(item.pack*packs,item)} · {money(g.money-cost)} cash left</small>}
      </div>
      <div className="supply-target">
        <div className="slip-caption"><strong>Target · {item.unit}</strong>
          <small>{!stock.par?'Off':g.autoRestock?'Refill at dawn':'Manual refill'}</small>
        </div>
        <div className="buy-size">
          <Stepper name={item.name+' target'} value={stock.par} step={item.pack} max={item.pack*10}
            onChange={n=>change(()=>setPar(g,item.id,n))}/>
          {short!==packs&&short>0?
            <button className="mg-link" onClick={()=>{order.choose('route');adjust(short)}}>Set {short} {short===1?'pack':'packs'}<ArrowRight size={14}/></button>:
            <small>{short?short+(short===1?' pack':' packs')+' short':stock.par?incoming.length?'On order':'At target':'No target'}</small>}
        </div>
        <small>Set to zero to skip refills.</small>
      </div>
    </div>
    {held>0&&<p className="slip-note">{qty(held,item)} reserved for {g.batches.some(b=>b.supplierAt)?'orders and baking':'tickets'}.</p>}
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
  const booked=manifest(g)
  const arrival=g.phase==='planning'?'':' · '+deliveryTime(eta(g))
  const low=lines.filter(l=>l.low)
  const manual=low.filter(l=>!l.stock.par)
  const soon=lines.filter(l=>l.soon)
  const short=lines.filter(l=>l.short)
  const excess=overBudget(g,quote)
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
  const refill=useQuote(quote+arrival,()=>receive(()=>quote===restockQuote(g)?restock(g):'The supply quote changed. Check your order.',
    (arrival?'Ordered ':'Refilled ')+short.length+(short.length===1?' supply':' supplies')+' · '+money(quote)+arrival))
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
        <button className={quote?'mg-primary':'stocked'} data-purchase disabled={!quote||quote>g.money} {...refill}>
          {quote?<><ShoppingBasket size={17}/>Refill all · {money(quote)}</>:<><Check size={16}/>{booked.length?'On order':'All at target'}</>}
        </button>
        {quote>0&&arrival&&<small className="slip-route">Regular{arrival}</small>}
        <label className="mg-check">
          <input type="checkbox" checked={g.autoRestock} aria-label="Refill automatically overnight"
            onChange={()=>change(()=>setAutoRestock(g,!g.autoRestock))}/>Refill overnight
        </label>
      </div>
    </div>
    <div className="supply-receipt" role="status" ref={status}>
      {receipt&&<p><Check size={15}/>{receipt}</p>}
      {booked.length>0&&<details className="slip-tracking">
        <summary>Paid · {booked.reduce((sum,line)=>sum+line.count,0)} {booked.length===1&&booked[0].count===1?'pack':'packs'} · next delivery {deliveryTime(booked[0].due)}</summary>
        {booked.map(d=><p key={d.id+'-'+d.due}>{deliveryTime(d.due)} · {d.count} × {lines.find(l=>l.item.id===d.id)!.item.name}</p>)}
      </details>}
      {quote>g.money?<p className="mg-warn">Short by {money(quote-g.money)}. Order individual packs below.</p>:
        excess>0&&<p className="mg-warn">A full refill would put spending {money(excess)} over budget.</p>}
      {manual.length>0&&<p className="mg-warn">{manual.map(l=>l.item.name).join(', ')} · Low with no refill target</p>}
    </div>
    {!setup&&<RefillReview game={g} change={change}/>}
    <div className="stock-tools">
      <div className="supply-tabs" role="group" aria-label="Pantry filter">
        {filters.map(([id,name])=><button key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{name}</button>)}
      </div>
      <label className="supply-search">
        <Search size={16} aria-hidden/>
        <input type="search" placeholder="Find supplies" aria-label="Search supplies" value={query} onKeyDown={clearSearch(()=>search(''))}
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
