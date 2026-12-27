import {HourSplit} from './FocusHour'
import {lossLabel} from './sim/market'
import {onRota} from './sim/week'
import {groupName} from './sim/referrals'
import {useMemo,useState} from 'react'
import {ArrowRight,Star} from 'lucide-react'
import {cashChange,DAWN_MINUTES,formatTime,margin,money,profit,teamTips,weekday,type Game} from './sim'
import {openingPlan,wasteNote,type MorningLine} from './sim/opening'
import {repeatCandidates} from './sim/products'
import {WeekTape} from './WeekTape'
import {Logo} from './Art'

function toggle(set:ReadonlySet<string>,id:string){
 const next=new Set(set)
 if(next.has(id))next.delete(id)
 else next.add(id)
 return next
}

function bakeStatus(line?:MorningLine){
 const bake=line?.bake
 if(!line||!bake)return 'Pantry'
 if(!bake.pieces)return 'Skipped'
 const timing=bake.readyAt?formatTime(Math.ceil(bake.readyAt)):'At open'
 return bake.pieces<line.quantity?bake.pieces+' · '+timing:timing
}

export function Report({game:g,advance}:{game:Game;advance:(holds:ReadonlySet<string>,repeats:ReadonlySet<string>,pickup:boolean,pack?:string)=>void}){
 const l=g.today
 const [held,hold]=useState<Set<string>>(()=>new Set())
 const [daily,repeat]=useState<Set<string>>(()=>new Set())
 const offers=repeatCandidates(g)
 const [booked,book]=useState(!!g.preorder)
 const [extra,include]=useState(false)
 const morning=useMemo(()=>openingPlan(g,held,daily,booked,extra),[g,held,daily,booked,extra])
 const offer=morning.offer
 const invite=morning.invitation
 const scheduled=morning.lines.filter(line=>!daily.has(line.id))
 const packs=g.deliveries?.reduce((n,d)=>n+(d.kind==='print'?0:d.count),0)??0
 const prints=g.deliveries?.reduce((n,d)=>n+(d.kind==='print'?d.count:0),0)??0
 const paid=[packs&&packs+(packs===1?' ingredient pack':' ingredient packs'),
   prints&&prints+(prints===1?' printed item':' printed items')].filter(Boolean).join(' · ')
 const best=Object.entries(l.byProduct).sort((a,b)=>b[1]-a[1])[0]
 const review=g.log.find(x=>x.day===g.day&&x.kind==='review')
 const earnings=margin(l)
 const hours=l.ownerShift&&(l.ownerShift.until-l.ownerShift.from)/60
 const direct=teamTips(l)
 const team=g.staff.filter(e=>onRota(g,e))
 const referral=l.referral
 const sick=l.sick
 const cover=sick?.relief&&g.staff.find(e=>e.id===sick.relief!.id)
 const relief=l.relief
 const trial=relief?.cover?.trial&&g.staff.find(e=>e.id===relief.cover!.id)
 const shorter=team.length>1&&team.find(e=>e.endHour-e.startHour>1&&
   team.some(other=>other!==e&&other.startHour<=e.startHour&&other.endHour>=e.endHour))
 const adjustments:[string,number][]=[
   ['Sales',l.sales],[direct?'Tips kept':'Tips',l.tips],['Wages',-l.wages],['Rent',-l.rent],
   ['Stock purchases',-l.supplies],['Advertising',-l.advertising],
   ['Décor & gear',-l.improvements],['Extra utilities',-(l.power??0)],['Other bills',-l.other+(l.power??0)],
 ]
 if(l.creditChange||l.supplierDrawn||l.supplierPaid)adjustments.push(['Before financing',profit(l)])
 if(l.creditChange)adjustments.push(['Bank credit change',l.creditChange])
 if(l.supplierDrawn)adjustments.push(['Supplier advance',l.supplierDrawn])
 if(l.supplierPaid)adjustments.push(['Supplier payment',-l.supplierPaid])
 return <section className="paper sheet report" role="dialog" aria-modal="true" aria-label="Closing time">
  <div className="day-tape">
   <div className="rec-head"><Logo brand={g.brand} size={56} paper="#faf7ef"/><div>
    <span className="eyebrow">{weekday(g.day)} · Day {g.day}</span><h2>Closing time</h2>
   </div></div>
   <div className="recap"><div><b>{l.served}</b>Served</div><div><b>{l.lost}</b>Lost</div><div><b><Star size={17}/>{g.reputation.toFixed(2)}</b>Rating</div></div>
   <HourSplit game={g}/>
   {(l.lastCall!==undefined||g.time>=g.closeHour*60+1)&&<p>Doors closed {formatTime(l.lastCall??g.closeHour*60)}{g.time>=(l.lastCall??g.closeHour*60)+1?' · Finished '+formatTime(g.time):''}</p>}
   {l.dining&&<p>{l.dining.here} for here · {l.dining.away} to go · {l.dining.cups} paper {l.dining.cups===1?'cup':'cups'}</p>}
   <div className="row">{l.tips?direct?'Sales & tips kept':'Sales & tips':'Sales'}<b>{money(l.sales+l.tips)}</b></div>
   <div className="row">Wages<b>{money(l.wages)}</b></div>
   <div className={'row earnings'+(earnings<0?' issue':'')}>Trading profit<b>{money(earnings)}</b></div>
   <div className="row">Cash flow<b>{money(cashChange(l))}</b></div>
   <div className="row">Cash balance<b>{money(g.money)}</b></div>
   <details className="reconcile">
    <summary>How the numbers add up</summary>
    <p>Profit counts {money(l.costOfGoods)} in goods sold and {money(l.waste)} in waste. Cash flow tracks actual payments, including any loans and upgrades.</p>
    {adjustments.filter(([,val])=>val).map(([label,val])=><div className="row" key={label}>{label}<b>{money(val)}</b></div>)}
    <div className="row">Net cash flow<b>{money(cashChange(l))}</b></div>
    {!!hours&&hours>=1&&<p>{money(earnings/hours)} trading profit per hour · {Math.round(hours*10)/10}h from opening to finish{l.ownerShift?.solo?' · '+Math.round(l.ownerShift.solo/6)/10+'h solo':''}</p>}
    {!!direct&&<p>Guests tipped the team {money(direct)} directly.</p>}
   </details>
   {g.day%7===0&&<WeekTape game={g}/>}
   {referral?.ticket&&<p>{groupName(referral.id)} · {referral.paid?
     money(referral.paid)+' paid · '+referral.rating+'★':'Missed pickup'}</p>}
   {sick&&<p>
     {g.staff.find(e=>e.id===sick.id)?.name.split(' ')[0]} left sick on full pay.
     {cover&&<> {cover.name.split(' ')[0]} covered · {l.byEmployee?.[cover.id]??0} served · {money(sick.relief!.paid)} paid</>}
   </p>}
   {relief&&!relief.keep&&<p>
     {trial&&<>Paid trial · {trial.name} served {l.byEmployee?.[trial.id]??0}. </>}
     Usual shifts resume tomorrow.
   </p>}
   {earnings<0&&shorter&&<p className="issue">Shifts overlap. Shortening {shorter.name.split(' ')[0]}’s shift in Team saves {money(shorter.wage)} per hour.</p>}
   {!!g.supplierDebt&&<p>Supplier balance · {money(g.supplierDebt)}</p>}
   {l.lost>0&&<p>Lost orders · {Object.entries(l.lostByReason).map(([reason,n])=>lossLabel(g,reason)+' '+n).join(' · ')}</p>}
   {best&&<p>Best seller · {l.productNames[best[0]]??g.products.find(p=>p.id===best[0])?.name} × {best[1]}</p>}
   {!!l.waste&&<p>{wasteNote(l)}</p>}
   {invite?<div className="pickup-note">
     <span className="eyebrow">{invite.plan.customer} · {g.regulars[invite.plan.customer]} visits</span>
     <blockquote>{g.preorder?'“See you at opening for the team order.”':'“Can I pick up three of my usual for the team each morning, Wednesday to Friday?”'}</blockquote>
     <strong>3 × {invite.plan.name}{invite.plan.modifier?' · '+invite.plan.modifier:''}</strong>
     <small>{money(invite.ticket.total)} per pickup · {money(invite.cost)} in supplies · ~{Math.ceil(invite.ticket.duration)}&nbsp;min</small>
     <label className="pickup-check">
       <input type="checkbox" checked={booked} onChange={e=>{include(false);book(e.target.checked)}}/>
       {g.preorder?'Keep':'Book'} {invite.plan.until-g.day} {invite.plan.until-g.day===1?'pickup':'pickups'} at opening
     </label>
     {!booked&&g.preorder&&<small>Remaining pickups will be canceled.</small>}
     {booked&&<small>{invite.issue?'Review before opening in Menu.':'Pay on arrival. Manage in Menu.'}</small>}
   </div>:review&&<blockquote>{review.text}</blockquote>}
  </div>
  <div className="morning">
    <span className="eyebrow">Day {g.day+1} · {weekday(g.day+1)}</span>
    <h2>Tomorrow morning</h2>
    {paid&&<p>Already paid · {paid}</p>}
    {scheduled.length?<p>Uncheck a task to skip it just this once.</p>:!offers.length&&!paid&&<p>No deliveries or maintenance due.</p>}
    {scheduled.map(line=><label key={line.id} className={'delivery'+(line.held?' held':'')}>
       <input type="checkbox" checked={!line.held} onChange={()=>{include(false);hold(toggle(held,line.id))}} aria-label={line.label+' tomorrow'}/>
       <span>{line.quantity?line.quantity+' × ':''}{line.label}</span>
       <strong>{line.held?'On hold':line.bake?bakeStatus(line):line.skipped&&!line.cost?'Skipped':line.quote?money(line.cost):'Bake'}</strong>
    </label>)}
    {offer&&<label className="delivery extra-pack">
      <input type="checkbox" aria-label={'Extra '+offer.item.name.toLowerCase()+' tomorrow only'}
        disabled={!!offer.cashGap} checked={!!morning.accepted} onChange={e=>include(e.target.checked)}/>
      <span>Extra {offer.item.name.toLowerCase()}
        <small>{offer.item.pack} {offer.item.unit} · Tomorrow only</small></span>
      <strong>{money(offer.item.cost)}</strong>
      <small>{offer.misses} missed orders today. {offer.cashGap?
        <span className="issue">{money(offer.cashGap)} short after bills.</span>:
        !morning.accepted&&offer.over>0?<span className="issue">Would put you {money(offer.over)} over budget.</span>:null}</small>
    </label>}
    {!!offers.length&&<fieldset className="repeats">
     <legend>Repeat each morning</legend>
     <p>Based on today’s sales. Adjust in Bakery or Merch.</p>
     {offers.map(line=><label key={line.id} className="delivery">
       <input type="checkbox" checked={daily.has(line.id)} onChange={()=>{include(false);repeat(toggle(daily,line.id))}} aria-label={line.label+' each morning'}/>
       <span>{line.quote?'Stock to ':'Bake '}{line.quantity} × {line.label}</span>
       <strong>{line.quote?money(line.quote):bakeStatus(morning.lines.find(l=>l.id===line.id))}</strong>
     </label>)}
    </fieldset>}
    {!!morning.bench&&<p>Bakery prep · {morning.bench} of {DAWN_MINUTES} min</p>}
    {morning.issues.map((note,i)=><p key={i} className="issue">{note}</p>)}
    <div className="opening-total" aria-live="polite">
     <div className="row">Morning spend<b>{money(morning.total)}</b></div>
     <div className="row">Opening cash<b>{money(morning.balance)}</b></div>
     <div className="row">{morning.fixed.power?'Closing bills':morning.fixed.interest?'Rent & wages + interest':'Rent & wages'}<b>{money(morning.fixed.total)}</b></div>
     <div className="row">Planned spend<b>{money(morning.committed)}</b></div>
     {morning.overBudget>0&&<p className="issue">{money(morning.overBudget)} over your {money(g.budget)} daily budget.{morning.total>0?' Hold a delivery or service to reduce spending.':morning.fixed.wages?' Review shifts before opening.':' Check your target in Finance.'}</p>}
     {morning.help&&<p className="issue">{morning.help.pickup?'Team pickup. ':'Nothing ready to sell. '}{morning.help.message}</p>}
     {!morning.help?.offer&&morning.balance<morning.fixed.total&&<p className="issue">You’ll need {money(morning.fixed.total-morning.balance)} in sales or credit to cover closing costs.</p>}
    </div>
    <button className="solid wide" onClick={()=>advance(held,daily,booked,morning.accepted)}>Start day {g.day+1} <ArrowRight size={18}/></button>
  </div>
 </section>
}
