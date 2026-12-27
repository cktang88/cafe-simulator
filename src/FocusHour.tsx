import {useMemo,useState} from 'react'
import {ArrowRight,Check,Clock3,FastForward,PackageOpen,Sun} from 'lucide-react'
import {formatTime,money,type Game} from './sim'
import {hourPlan,minutesPerSecond,oneHour,projection,setOwnerCover,setPace} from './sim/featured'
import type {PanelProps} from './management/common'
import {HourDelivery} from './HourDelivery'
import {Logo} from './Art'

function stamp(minute:number){
 return formatTime(minute).replace(':00','').toLowerCase()
}
function interval(start:number,end:number){
 const a=stamp(start),b=stamp(end)
 return (a.slice(-2)===b.slice(-2)?a.slice(0,-3):a)+'–'+b
}
function orders(value:number,more=false){
 return value+(more?' more':'')+(value===1?' order':' orders')
}

export function PlayLength({game:g,change}:Pick<PanelProps,'game'|'change'>){
 const short=oneHour(g)
 const {start,end,expected}=hourPlan(g)
 const single=g.closeHour-g.openHour===1
 const shift=interval(60*g.openHour,60*g.closeHour)
 // The clock runs at different rates in the two modes. Show the
 // uninterrupted duration before asking the player to open the doors.
 const seconds=Math.round((short?end-start:60*(g.closeHour-g.openHour))/minutesPerSecond(g))
 const duration=Math.floor(seconds/60)+(seconds%60?'m '+seconds%60+'s':' min')
 return <div className="play-length">
   {!single&&<div role="group" aria-label="Play time">
     <button aria-pressed={short} onClick={()=>change(()=>setPace(g,'hour'))}
       title="Play an hour, then choose whether to simulate the rest">
       <Clock3 size={15}/>One hour
     </button>
     <button aria-pressed={!short} onClick={()=>change(()=>setPace(g,'day'))}
       title={'Play from opening to close · '+shift}>
       <Sun size={15}/>Full day
     </button>
   </div>}
   <small aria-live="polite">
     <span>{short?interval(start,end)+' · ~'+orders(Math.round(expected)):shift}</span>
     <b>{duration} at 1×</b>
   </small>
 </div>
}

export function HourProgress({game:g}:{game:Game}){
 if(g.phase!=='open'||!oneHour(g))return null
 const {end,start}=g.today.featured??hourPlan(g)
 const left=Math.max(0,Math.ceil(end-g.time))
 const part=1-left/(end-start)
 return <span className="hour-progress" title={'Live hour · '+interval(start,end)}>
   <svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden>
     <circle cx="10" cy="10" r="8" stroke="currentColor" opacity=".35" strokeWidth="2"/>
     <circle cx="10" cy="10" r="8" pathLength="100" strokeDasharray={part*100+' 100'}
       transform="rotate(-90 10 10)" stroke="currentColor" strokeWidth="2"/>
     <path d="M10 4.7v5.5l3.4 1.9" stroke="currentColor" strokeWidth="1.5"/>
   </svg>
   <span>{left}<span className="unit"> min</span><span className="unit-short">m</span> left</span>
 </span>
}

export function HourBreak({game:g,simulate,keep,change}:Pick<PanelProps,'change'>&{
 game:Game;simulate:()=>void;keep:()=>void
}){
 // The preview runs a copy of today's service exactly once per break.
 // No clock, stock or register changes until the player commits.
 const [buying,shop]=useState(false)
 const [receipt,note]=useState('')
 const estimate=useMemo(()=>projection(g),[g,g.money,g.today.supplies,g.today.other,g.today.featured?.soloCover])
 if(buying)return <HourDelivery game={g} forecast={estimate} change={change}
   back={text=>{if(text)note(text);shop(false)}}/>
 const {start,end}=g.today.featured??hourPlan(g)
 const rest=estimate.served-g.today.served
 const missed=estimate.lost-g.today.lost
 const due=g.orders.length
 const stock=estimate.stock
 const reason=estimate.reasons[0]
 const label=stock[0]
 const {solo}=estimate
 return <section className="sheet paper hour-break" role="dialog" aria-modal="true" aria-labelledby="hour-break-title">
   <header>
     <Logo brand={g.brand} size={49} paper="#faf7ef"/>
     <div><span className="eyebrow">Day {g.day} · {interval(start,end)}</span>
       <h2 id="hour-break-title">Your hour at the bar</h2>
     </div>
   </header>
   <div className="hour-compare">
     <div>
       <span>Served so far</span><strong>{money(g.today.sales)}</strong>
       <small>{orders(g.today.served)}</small>
     </div>
     <ArrowRight size={19} aria-hidden/>
     <div>
       <span>Day forecast</span><strong>{estimate.error?'—':money(estimate.sales)}</strong>
       <small>{estimate.error?'On hold':orders(estimate.served)}</small>
     </div>
   </div>
   <div className="to-close">
     <div className="earnings">
       <h3>Until {stamp(g.closeHour*60)}</h3>
       {!estimate.error&&<b data-loss={estimate.profit<0||undefined}>{money(Math.abs(estimate.profit))} {estimate.profit<0?'loss':'profit'}</b>}
     </div>
     {estimate.error?<p role="alert">{estimate.error}</p>:<>
     <p>{rest?orders(rest,true):'No more orders expected'}
       {!!due&&<> · {due} still open</>}
     </p>
     {estimate.cover&&<p className="pressure">You’ll cover for {estimate.cover.name} from {stamp(estimate.cover.from)} until {stamp(estimate.cover.until)}.</p>}
     {solo?<button className="solo-cover" role="checkbox" aria-checked={solo.taking}
       onClick={()=>change(()=>setOwnerCover(g,!solo.taking))}>
       <span aria-hidden>{solo.taking&&<Check size={14} strokeWidth={3}/>}</span>
       {solo.continuous?'I’ll cover the till · '+interval(solo.from,solo.until):'I’ll cover every gap in the rota'}
     </button>:estimate.empty!==undefined&&<p className="pressure">No one on the till at {stamp(estimate.empty)}. Keep playing to take over.</p>}
     {missed>0&&<p className="pressure">{missed} may pass
       {reason&&' · '+reason.reason+(reason.more<missed?' ('+reason.more+')':'')}</p>}
     {stock.length>0&&<button className="break-stock" onClick={()=>shop(true)} aria-label="Review stock">
       <PackageOpen size={17}/><span>{stock.length>1?stock.length+' items':label} may run short</span>
       <b>Review</b><ArrowRight size={14}/>
     </button>}
     {receipt&&<small className="arrival-note" role="status">{receipt}</small>}
     <small>{solo?.taking?'No extra wages.':
       solo&&estimate.empty!==undefined?'Till unattended at '+stamp(estimate.empty)+'.':
       g.today.featured?.owner||estimate.cover?'Based on your pace.':'Only staff will take orders.'} No automatic restocks.</small>
     </>}
   </div>
   <footer>
     <button className="solid" disabled={!!estimate.error} onClick={simulate}><FastForward size={17}/>Simulate to close</button>
     <button className="outline" onClick={keep} autoFocus>Keep playing</button>
   </footer>
 </section>
}

export function HourSplit({game:g}:{game:Game}){
 const l=g.today,h=l.featured
 if(!h?.simulated)return null
 const part=l.sales?100*h.sales/l.sales:0
 return <div className="hour-split">
   <div><span>Live · {interval(h.start,h.end)}</span><b>{h.served} served</b><strong>{money(h.sales)}</strong></div>
   <div><span>Simulated</span><b>{l.served-h.served} served</b><strong>{money(l.sales-h.sales)}</strong></div>
   {!!l.sales&&<div aria-hidden><i style={{width:part+'%'}}/></div>}
 </div>
}
