import {useMemo,useState} from 'react'
import {ArrowRight,Star} from 'lucide-react'
import {cashChange,money,profit,spending,weekday,type Game} from './sim'
import {openingPlan,wasteNote} from './sim/opening'
import {Logo} from './Art'

export function Report({game:g,advance}:{game:Game;advance:(holds:ReadonlySet<string>)=>void}){
 const l=g.today
 const [held,hold]=useState<Set<string>>(()=>new Set())
 const morning=useMemo(()=>openingPlan(g,held),[g,held])
 const best=Object.entries(l.byProduct).sort((a,b)=>b[1]-a[1])[0]
 const review=g.log.find(x=>x.day===g.day&&x.kind==='review')
 const toggle=(id:string)=>{
   const next=new Set(held)
   if(next.has(id))next.delete(id)
   else next.add(id)
   hold(next)
 }
 const adjustments:[string,number][]=[
   ['Sales',l.sales],['Tips',l.tips],['Rent & payroll',-l.rent-l.wages],
   ['Stock & other spend',-(spending(l)-l.rent-l.wages)],
 ]
 if(l.creditChange||l.supplierDrawn||l.supplierPaid)adjustments.push(['Before financing',profit(l)])
 if(l.creditChange)adjustments.push(['Bank credit change',l.creditChange])
 if(l.supplierDrawn)adjustments.push(['Supplier advance',l.supplierDrawn])
 if(l.supplierPaid)adjustments.push(['Supplier payment',-l.supplierPaid])
 adjustments.push(['Cash flow',cashChange(l)],['Cash balance',g.money])
 return <section className="paper sheet report" role="dialog" aria-modal="true" aria-label="Closing time">
  <div className="day-tape">
   <div className="rec-head"><Logo brand={g.brand} size={56} paper="#faf7ef"/><div>
    <span className="eyebrow">{weekday(g.day)} · Day {g.day}</span><h2>Closing time</h2>
   </div></div>
   <div className="recap"><div><b>{l.served}</b>Served</div><div><b>{l.lost}</b>Lost</div><div><b><Star size={17}/>{g.reputation.toFixed(2)}</b>Rating</div></div>
   {l.dining&&<p>{l.dining.here} for here · {l.dining.away} to go · {l.dining.cups} paper {l.dining.cups===1?'cup':'cups'}</p>}
   {adjustments.map(([label,val])=><div className="row" key={label}>{label}<b>{money(val||0)}</b></div>)}
   {!!g.supplierDebt&&<p>Supplier balance · {money(g.supplierDebt)}</p>}
   {l.lost>0&&<p>Lost orders · {Object.entries(l.lostByReason).map(([reason,n])=>reason+' '+n).join(' · ')}</p>}
   {best&&<p>Best seller · {l.productNames[best[0]]??g.products.find(p=>p.id===best[0])?.name} × {best[1]}</p>}
   {!!l.waste&&<p>{wasteNote(l)}</p>}
   {review&&<blockquote>{review.text}</blockquote>}
  </div>
  <div className="morning">
    <span className="eyebrow">Day {g.day+1} · {weekday(g.day+1)}</span>
    <h2>Tomorrow morning</h2>
    {morning.lines.length?<p>Uncheck a task to skip it once. Your usual targets will stay in place.</p>:<p>No deliveries or service scheduled.</p>}
    {morning.lines.map(line=><label key={line.id} className={'delivery'+(line.held?' held':'')}>
       <input type="checkbox" checked={!line.held} onChange={()=>toggle(line.id)} aria-label={line.label+' tomorrow'}/>
       <span>{line.quantity?line.quantity+' × ':''}{line.label}</span>
       <strong>{line.held?'On hold':line.skipped&&!line.cost?'Skipped':line.quote?money(line.cost):'Bake'}</strong>
    </label>)}
    {morning.issues.map((note,i)=><p key={i} className="issue">{note}</p>)}
    <div className="opening-total" aria-live="polite">
     <div className="row">Morning spend<b>{money(morning.total)}</b></div>
     <div className="row">Opening cash<b>{money(morning.balance)}</b></div>
     <div className="row">Rent &amp; wages{morning.fixed.interest>0?' + interest':''}<b>{money(morning.fixed.total)}</b></div>
     <div className="row">Planned spend<b>{money(morning.committed)}</b></div>
     {morning.overBudget>0&&<p className="issue">{money(morning.overBudget)} over your {money(g.budget)} daily budget.{morning.total>0?' Hold a delivery or service to reduce spending.':morning.fixed.wages?' Review shifts before opening.':' Check your target in Finance.'}</p>}
     {morning.help&&<p className="issue">Nothing ready to sell. {morning.help.message}</p>}
     {!morning.help?.offer&&morning.balance<morning.fixed.total&&<p className="issue">You’ll need {money(morning.fixed.total-morning.balance)} in sales or credit to cover closing costs.</p>}
    </div>
    <button className="solid wide" onClick={()=>advance(held)}>Start day {g.day+1} <ArrowRight size={18}/></button>
  </div>
 </section>
}
