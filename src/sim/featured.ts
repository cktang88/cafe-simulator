import {ingredients,MINUTES_PER_SECOND} from './catalog'
import {cents,clamp,log,preferenceRoll} from './common'
import {atRegister,collectAt} from './checkout'
import {scheduled} from './callOut'
import {freeQty} from './inventory'
import {forecast} from './customers'
import {chooseEvent} from './events'
import {openDay,planNextWalkIn,stageWalkIns,tick} from './game'
import {atBreak,minutesPerSecond,oneHour,rememberHour} from './hourClock'
import {remedies} from './remake'
import {scorePrep,serveOrder,startOrder} from './service'
import type {Game,Order,Result} from './types'

export {atBreak,oneHour,minutesPerSecond} from './hourClock'

export function setPace(g:Game,pace:'day'|'hour'):Result{
  if(g.phase!=='planning')return 'Choose how long to play before opening.'
  if(pace!=='hour'&&pace!=='day')return 'Choose one hour or the full day.'
  g.pace=pace
  return null
}

export function hourPlan(g:Game){
  const saved=g.today.featured
  if(saved)return {start:saved.start,end:saved.end,expected:saved.expected}
  const start=g.openHour*60
  let daily=0
  for(let h=g.openHour;h<g.closeHour;h++)daily+=forecast(g,h)
  return {start,end:start+60,expected:cents(Math.max(1,daily/(g.closeHour-g.openHour)))}
}

export function startShift(g:Game):Result{
  const short=oneHour(g)
  const plan=short&&hourPlan(g)
  const error=openDay(g)
  if(error)return error
  g.walkIns=[]
  if(!plan){stageWalkIns(g);return null}
  g.today.featured={...plan,served:0,lost:0,sales:0,owner:0,wait:0,taken:0,handoffs:0,hold:0,handmade:0,skill:0}
  planNextWalkIn(g)
  // One decision in the live window on subsequent days, when trading
  // long enough for an event. Keep the first morning for learning service.
  if(g.day>1&&g.nextIncident<=g.closeHour*60){
    g.nextIncident=plan.start+19+25*preferenceRoll(g.brand.name,98102+g.day)
  }
  return null
}

export function keepPlaying(g:Game):Result{
  if(!atBreak(g))return 'Finish the first hour before extending your shift.'
  rememberHour(g)
  g.today.featured!.extended=true
  return null
}

// Respond on the cadence actually observed at the bar. A staffed hour in
// which the owner did no service stays staff-only. No sales are invented if
// nobody worked. The projected handoffs still consume real ingredients,
// tie up the fitted machines, occupy tables and earn tips at the usual rates.
function work(g:Game,eligible:Set<string>,learned:Set<string>,covering:boolean){
  const h=g.today.featured!
  if(!h.owner&&!covering)return
  const wait=h.owner?h.wait/h.owner:1.5
  const hold=h.handoffs?h.hold/h.handoffs:Infinity
  const pick=(o:Order,salt:number)=>preferenceRoll(o.id+' '+o.customer,salt+g.day)
  for(const o of [...g.orders]){
    if(o.status==='ready'&&o.assigned==='player'&&g.time>=o.readyAt+hold&&
      g.time<collectAt(o)&&!remedies(g,o)){
      serveOrder(g,o.id)
    }else if(atRegister(o)&&eligible.has(o.id)&&!o.passed&&g.time>=o.arrivedAt+wait*(.6+.8*pick(o,125))){
      // Other tickets may have been deliberately left to the team.
      // Never charge the entire line as a side effect of one acceptance.
      startOrder(g,o.id)
    }
  }
  if(!h.handmade)return
  for(const o of g.orders){
    if(o.assigned!=='player'||o.status!=='making'||o.remedy||learned.has(o.id))continue
    learned.add(o.id)
    if(o.precision===null&&pick(o,341)<h.handmade/h.handoffs){
      scorePrep(g,o.id,clamp(h.skill/h.handmade+(pick(o,408)-.5)*.12,0,1))
    }
  }
}

// Simulate with the same scheduler and RNG used by live service. Resolve
// later incidents conservatively without committing extra cash or borrowing.
function run(g:Game,beforeClose?:(shop:Game)=>void):Result{
  rememberHour(g)
  const h=g.today.featured!
  h.simulated=true
  const unserved=(g.today.lostByReason['Timed out']??0)+(g.today.lostByReason.Declined??0)
  // A quiet owner behind a busy cashier stays an occasional helper even
  // after the cashier clocks out. Count real requests at the register,
  // excluding passers-by who disliked the menu or couldn't find a seat.
  const left=g.orders.filter(o=>atRegister(o)&&g.time-o.arrivedAt>2).length
  const share=h.owner/Math.max(1,h.taken+unserved+left)
  const eligible=new Set<string>(),observed=new Set<string>(),learned=new Set<string>(g.orders.map(o=>o.id))
  let fraction=preferenceRoll(g.brand.name,g.day+4901)
  const through=g.closeHour*60+100
  while(g.phase!=='report'){
    if(g.event){
      const options=g.event.options
      const free=options.map((option,i)=>option.cost===0?i:-1).filter(i=>i!==-1)
      // Prefer to decline optional commitments where both choices are free.
      if(!free.reverse().some(i=>!chooseEvent(g,i)))return 'A decision needs you at the counter.'
    }
    // A free sick-leave response explicitly promises to cover. This is
    // an exception to the observed pace, not a full-day replacement.
    const leave=g.today.sick
    const covering=!!leave&&g.time<leave.until&&!g.staff.some(e=>scheduled(g,e))
    for(const o of g.orders){
      if(!atRegister(o))continue
      if(covering){eligible.add(o.id);continue}
      if(observed.has(o.id))continue
      observed.add(o.id)
      fraction+=share
      if(fraction>=1){
        fraction--
        eligible.add(o.id)
      }
    }
    work(g,eligible,learned,covering)
    const now=g.time
    const step=(h.owner||covering) ? .75 : leave&&g.time<leave.until ?
      Math.min(leave.until-g.time,5):through-now
    tick(g,step/MINUTES_PER_SECOND,beforeClose)
    if(!g.event&&(g.phase as string)!=='report'&&(g.time<=now||g.time>through))return 'Keep playing to finish the open orders.'
  }
  log(g,'Simulated to close · '+(g.today.served-h.served)+' more orders. No optional purchases.')
  return null
}

// History is append-only during service. Copy its spine so a long running
// save is no more expensive to preview than a first week in business.
function ahead(g:Game,beforeClose?:(shop:Game)=>void){
  const copy=structuredClone({...g,history:[] as Game['history']})
  copy.history=g.history.slice()
  const error=run(copy,beforeClose)
  return {copy,error}
}

export function simulate(g:Game):Result{
  if(!atBreak(g))return 'Finish the live hour first.'
  const {copy,error}=ahead(g)
  if(error)return error
  // Replace deleted optional fields too (e.g. the next walk-in, departed
  // parties, and a preorder that ended during the afternoon).
  for(const key of Object.keys(g) as (keyof Game)[])if(!Object.hasOwn(copy,key))delete g[key]
  Object.assign(g,copy)
  return null
}

// Compare usable servings immediately before evening disposal. An almost
// empty jug can block seven recipes, while a full one expiring overnight
// never interrupted dinner service. Show the biggest menu impacts first.
export function stockRisk(g:Game,closing:Game){
  const impact=new Map<string,number>()
  for(const p of g.products){
    if(!p.temp||!p.enabled)continue
    const recipe=Object.entries(p.ingredients)
    if(recipe.some(([id,qty])=>freeQty(g,id)<qty))continue
    for(const [id,qty] of recipe)if(closing.inventory[id].qty<qty){
      impact.set(id,(impact.get(id)??0)+1)
    }
  }
  if(g.house?.service!=='here'&&freeQty(g,'cups')>0&&!closing.inventory.cups.qty)impact.set('cups',100)
  for(const [id,n] of Object.entries(closing.today.stockMisses??{})){
    if(n>(g.today.stockMisses?.[id]??0))impact.set(id,(impact.get(id)??0)+n)
  }
  return ingredients.filter(i=>impact.has(i.id)).sort((a,b)=>impact.get(b.id)!-impact.get(a.id)!).map(i=>i.name)
}

export function projection(g:Game){
  let stock:string[]=[]
  const {copy,error}=atBreak(g)?ahead(g,shop=>{stock=stockRisk(g,shop)}):{copy:g,error:null}
  const {served,lost,sales}=copy.today
  const coverage=coverageForecast(g,copy)
  return {served,lost,sales,stock,extra:Math.max(0,g.closeHour*60-g.time),error,...coverage}
}

// Surface future coverage gaps in the decision before the player accepts.
// A sick colleague who is sent home is paid through the scheduled end.
function coverageForecast(g:Game,copy:Game){
  const sick=copy.today.sick
  const from=sick?Math.max(g.time,sick.at):Infinity
  const live={...g,today:{...g.today,sick}}
  let cover: {name:string;from:number;until:number}|undefined
  let empty:number|undefined
  if(sick&&!sick.relief&&from<sick.until){
    const name=g.staff.find(e=>e.id===sick.id)?.name.split(' ')[0]??'staff'
    for(let at=from;at<sick.until;at=Math.min(sick.until,Math.floor(at/60)*60+60)){
      if(!g.staff.some(e=>scheduled(live,e,at))){
        cover={name,from:at,until:sick.until}
        break
      }
    }
  }
  if(!g.today.featured?.owner){
    for(let at=g.time;at<g.closeHour*60;at+=60){
      if(cover&&at>=cover.from&&at<cover.until)continue
      if(!g.staff.some(e=>scheduled(live,e,at))){empty=at;break}
    }
  }
  return {cover,empty}
}

// Leave time to see the next person cross the room at normal speed.
// A live decision or the hour ending takes priority over that arrival.
export function lull(g:Game){
  if(g.phase!=='open'||g.orders.length||g.event||atBreak(g))return null
  const end=Math.min(g.closeHour*60,oneHour(g)?g.today.featured!.end:Infinity)
  const walkIn=g.nextArrival<end
  const stop=Math.min(end,g.nextIncident,walkIn?g.nextArrival-3*minutesPerSecond(g):Infinity)
  return {walkIn,stop,until:walkIn?g.nextArrival:end}
}

export function skipLull(g:Game):Result{
  const quiet=lull(g)
  if(!quiet||quiet.stop<=g.time)return 'Stay at the counter.'
  tick(g,(quiet.stop-g.time)/MINUTES_PER_SECOND)
  return null
}
