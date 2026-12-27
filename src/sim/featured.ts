import {ingredients,MINUTES_PER_SECOND} from './catalog'
import {distribute} from './footfall'
import {clamp,log,margin,preferenceRoll} from './common'
import {buyStock,stockQuote,type Dispatch} from './deliveries'
import {callTime} from './phone'
import {atRegister,matchesOwner,awaitingPickup,callAgain,collectAt} from './checkout'
import {scheduled,shiftEnd} from './callOut'
import {freeQty} from './inventory'
import {forecast} from './customers'
import {chooseEvent} from './events'
import {nextChange,openDay,planNextWalkIn,stageWalkIns,tick} from './game'
import {atBreak,hourCount,minutesPerSecond,oneHour,rememberHour} from './hourClock'
import {remedies} from './remake'
import {ownerUntil,passToTeam,registerWait,ringUp,scorePrep,serveOrder} from './service'
import type {Game,Order,Result} from './types'

export {atBreak,oneHour,minutesPerSecond} from './hourClock'

export function setPace(g:Game,pace:'day'|'hour'):Result{
  if(g.phase!=='planning')return 'Choose how long to play before opening.'
  if(pace!=='hour'&&pace!=='day')return 'Choose one hour or the full day.'
  g.pace=pace
  return null
}

function traffic(g:Game){
  return distribute(Array.from({length:g.closeHour-g.openHour},(_,i)=>forecast(g,g.openHour+i)))
}

export function hourPlan(g:Game){
  const saved=g.today.featured
  if(saved)return {start:saved.start,end:saved.end,expected:saved.expected}
  const start=g.openHour*60
  return {start,end:start+60,expected:traffic(g).expected}
}

export function startShift(g:Game):Result{
  const short=oneHour(g)
  const plan=short&&{...traffic(g),start:g.openHour*60,end:g.openHour*60+60}
  // After choosing a full day, don't erase the first half-hour of the
  // morning rush. The first ticket retains its longer patience either way.
  const error=openDay(g,short?30:10)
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
  delete g.today.featured!.soloCover
  g.today.featured!.extended=true
  g.afternoon={seed:g.seed,entered:0}
  return null
}

type WorkPlan={
  eligible:Set<string>; pass:Set<string>; learned:Set<string>
  limit:{orders:number;handmade:number}; personal:number
}

// Respond on the cadence actually observed at the bar. A staffed hour in
// which the owner did no service stays staff-only. No sales are invented if
// nobody worked. The projected handoffs still consume real ingredients,
// tie up the fitted machines, occupy tables and earn tips at the usual rates.
function work(g:Game,plan:WorkPlan,covering:boolean){
  const {eligible,pass,learned,limit,personal}=plan
  let due=Infinity
  const h=g.today.featured!
  if(!h.owner&&!covering&&!pass.size)return due
  const wait=h.owner?h.wait/h.owner:1.5
  const hold=h.handoffs?h.hold/h.handoffs:Infinity
  const pick=(o:Order,salt:number)=>preferenceRoll(o.id+' '+o.customer,salt+g.day)
  for(const o of [...g.orders]){
    if(o.assigned==='player'&&awaitingPickup(g,o)){
      if(o.calledBackAt===undefined){
        const at=callTime(o)+hold
        if(g.time>=at)callAgain(g,o)
        else due=Math.min(due,at)
      }
    }else if(o.status==='ready'&&o.assigned==='player'&&g.time<collectAt(o)&&!remedies(g,o)){
      const at=callTime(o)+hold
      if(g.time>=at)serveOrder(g,o.id)
      else due=Math.min(due,at)
    }else if(pass.has(o.id)&&!covering&&ownerUntil(g,o)!==null){
      const focus=h.focus!
      const at=o.arrivedAt+focus.passWait/focus.passed
      if(g.time>=at)passToTeam(g,o.id)
      else due=Math.min(due,at)
    }else if(atRegister(o)&&eligible.has(o.id)&&!o.passed&&(covering||limit.orders>0)){
      const at=o.arrivedAt+wait
      if(g.time<at)due=Math.min(due,at)
      else {
        const own=h.owner===0||pick(o,914)<personal
        if(!ringUp(g,o,own)&&!covering)limit.orders--
      }
    }
  }
  if(!limit.handmade)return due
  for(const o of g.orders){
    if(o.assigned!=='player'||o.status!=='making'||o.pickupAt!==undefined||o.remedy||learned.has(o.id))continue
    learned.add(o.id)
    if(o.precision===null&&pick(o,341)<h.handmade/h.handoffs){
      scorePrep(g,o.id,clamp(h.skill/h.handmade+(pick(o,408)-.5)*.12,0,1))
      if(!--limit.handmade)break
    }
  }
  return due
}

function participation(g:Game){
  const h=g.today.featured!
  const lost=g.today.lostByReason
  const unserved=(lost['Timed out']??0)+(lost.Declined??0)
  // A ticket waiting at the break is a chance to take the next order.
  // Don't count it once as ignored and again when it reaches the till.
  // People who didn't want anything on a working menu don't measure
  // attentiveness either. A shuttered menu leaves no evidence of pace.
  const opportunities=Math.max(1,h.taken+unserved)
  const audience=h.expected+(h.boost??0)
  // The street forecast includes people the posted rules turn away.
  // Count whole parties when removing them. If the sign changes at the
  // break, a quiet sit-in morning cannot promise a full takeaway rush.
  let blocked=0
  if(g.house?.service==='here')blocked+=lost['Dine-in only']??0
  if(g.house?.service==='takeaway')blocked+=lost['To go only']??0
  if(g.house&&g.house.laptops!=='always')blocked+=lost['Laptop policy']??0
  const visitors=blocked?hourCount(g):audience
  const sample=visitors-Math.max(0,g.today.lost-unserved-(h.unavailable??0))
  // One or two sales alongside many menu refusals don't tell us the
  // proprietor could handle a rush after changing the board at the break.
  const representative=h.taken>=.7*sample&&h.taken>=.5*Math.max(1,visitors-blocked)
  const share=h.owner/Math.max(opportunities,representative?1:audience)
  return {unserved,representative,share}
}

// When the team gets there first we did not observe what the proprietor
// would do alone. Offer a handover only after a genuine hour of trade.
// An ignored queue or an unavailable menu still limits the projection.
export function ownerCover(g:Game){
  if(!atBreak(g))return
  const h=g.today.featured!
  if(h.taken<2||h.taken<=h.owner||!Object.values(g.today.byEmployee??{}).some(n=>n>0))return
  const {unserved,representative}=participation(g)
  if(unserved||!representative)return
  const solo:number[]=[]
  for(let at=g.time;at<g.closeHour*60;at+=60){
    if(!g.staff.some(e=>scheduled(g,e,at))&&!(g.today.sick&&at<g.today.sick.until))solo.push(at)
  }
  if(!solo.length)return
  // One order, especially the lesson, may be all the proprietor meant
  // to do today. A staffed register can beat a normal response on every
  // subsequent party, even when the owner is actively playing.
  const active=h.owner>=2||h.owner===1&&h.wait>=registerWait(g,h.start)
  return {from:solo[0],until:solo.at(-1)!+60,continuous:solo.at(-1)!-solo[0]===(solo.length-1)*60,
    taking:h.soloCover??active}
}

export function setOwnerCover(g:Game,taking:boolean):Result{
  if(!ownerCover(g)||typeof taking!=='boolean')return 'No open shift to cover.'
  g.today.featured!.soloCover=taking
  return null
}

// Simulate with the same scheduler and RNG used by live service. Resolve
// later incidents conservatively without committing extra cash or borrowing.
function run(g:Game,beforeClose?:(shop:Game)=>void):Result{
  rememberHour(g)
  const h=g.today.featured!
  const {representative,share,unserved}=participation(g)
  const solo=ownerCover(g)?.taking
  h.simulated=true
  g.afternoon={seed:g.seed,entered:0}
  const hours=(g.closeHour*60-h.end)/60
  const limit={orders:representative?Infinity:Math.ceil(hours*h.owner*1.2),
    handmade:Math.ceil(hours*h.handmade*1.2)}
  const eligible=new Set<string>(),observed=new Set<string>(),learned=new Set<string>(g.orders.map(o=>o.id))
  // Replay the chosen kind of work. Making every special while leaving
  // regular orders to a barista is different from taking every third check.
  const samples=h.focus?.role===g.ownerFocus?h.focus:undefined
  const focus=samples&&(samples.owner||samples.passed)&&
    (representative&&!unserved||!h.owner)?samples:undefined
  const regular=focus&&h.taken>focus.taken?(h.owner-focus.owner)/(h.taken-focus.taken):0
  const personal=((h.personal??0)-(focus?.owner??0))/Math.max(1,h.owner-(focus?.owner??0))
  const pass=new Set<string>()
  const plan={eligible,pass,learned,limit,personal}
  let fraction=preferenceRoll(g.brand.name,g.day+4901)
  let preferred=preferenceRoll(g.brand.name,g.day+4902)
  const through=g.closeHour*60+100
  while(g.phase!=='report'){
    if(g.event){
      const options=g.event.options
      const free=options.map((option,i)=>option.cost===0?i:-1).filter(i=>i!==-1)
      // Prefer to decline optional commitments where both choices are free.
      if(!free.reverse().some(i=>!chooseEvent(g,i)))return 'A decision needs you at the counter.'
    }
    // Take every ticket in a promised solo interval. While a teammate
    // is on the clock the owner still works their share of the line.
    const leave=g.today.sick
    const team=g.staff.some(e=>scheduled(g,e))
    const covering=(solo||!!leave&&g.time<leave.until)&&!team
    for(const o of g.orders){
      if(!atRegister(o))continue
      if(covering){
        // The last shift may end before a passed ticket reaches the till.
        delete o.passed
        eligible.add(o.id)
        continue
      }
      // A declined handover leaves the till empty even if the owner
      // took some orders during the rush. Paid tickets still finish.
      if(solo===false&&!team){
        eligible.delete(o.id)
        continue
      }
      if(observed.has(o.id))continue
      observed.add(o.id)
      if(focus&&team&&matchesOwner(g,o)){
        preferred+=focus.owner/(focus.owner+focus.passed)
        if(preferred>=1){preferred--;eligible.add(o.id)}
        else pass.add(o.id)
        continue
      }
      fraction+=team&&focus?regular:share
      if(fraction>=1){
        fraction--
        eligible.add(o.id)
      }
    }
    const due=work(g,plan,covering)
    const now=g.time
    // Stop at a clock-out even when the owner had no turn on the till.
    // A long tick would otherwise skip the entire unstaffed interval.
    let until=leave&&leave.until>now?leave.until:through
    if(solo||leave)for(const e of g.staff){
      if(scheduled(g,e))until=Math.min(until,shiftEnd(g,e))
    }
    const next=h.owner||covering||focus?.passed?nextChange(g,Math.min(until,due)):until
    tick(g,Math.max(1e-8,(next-now)/MINUTES_PER_SECOND),beforeClose)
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

// The decision is shown with the clock held. Reuse that exact shift if
// the player accepts it. A change to stock, hours, team or any other
// input invalidates it. Prior days are append-only during service.
const previews=new WeakMap<Game,{input:string;copy:Game}>()
const inputs=(g:Game)=>JSON.stringify({...g,history:g.history.slice(-27)})
export function simulate(g:Game):Result{
  if(!atBreak(g))return 'Finish the live hour first.'
  const preview=previews.get(g)
  previews.delete(g)
  const {copy,error}=preview&&preview.input===inputs(g)?{copy:preview.copy,error:null}:ahead(g)
  if(error)return error
  // Replace deleted optional fields too (e.g. the next walk-in, departed
  // parties, and a preorder that ended during the afternoon).
  for(const key of Object.keys(g) as (keyof Game)[])if(!Object.hasOwn(copy,key))delete g[key]
  Object.assign(g,copy)
  return null
}

function shortages(g:Game,closing:Game){
  const short:Record<string,number>={}
  for(const [id,count] of Object.entries(closing.today.stockMisses??{})){
    const missed=count-(g.today.stockMisses?.[id]??0)
    if(missed>0)short[id]=missed
  }
  return short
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
  for(const [id,n] of Object.entries(shortages(g,closing)))impact.set(id,(impact.get(id)??0)+n)
  return ingredients.filter(i=>impact.has(i.id)).sort((a,b)=>impact.get(b.id)!-impact.get(a.id)!).map(i=>i.name)
}

export function projection(g:Game){
  let stock:string[]=[]
  const {copy,error}=atBreak(g)?ahead(g,shop=>{stock=stockRisk(g,shop)}):{copy:g,error:null}
  if(copy!==g&&!error)previews.set(g,{input:inputs(g),copy})
  const {served,lost,sales}=copy.today
  const coverage=coverageForecast(g,copy)
  const reasons=Object.entries(copy.today.lostByReason).flatMap(([reason,n])=>{
    const more=n-(g.today.lostByReason[reason]??0)
    return more>0?[{reason,more}]:[]
  }).sort((a,b)=>b.more-a.more)
  const short=shortages(g,copy)
  return {served,lost,sales,stock,short,profit:margin(copy.today),cash:copy.money,reasons,extra:Math.max(0,g.closeHour*60-g.time),error,...coverage}
}

// Try one supplier order in a separate copy. Using the real delivery
// and receipt path matters when a truck arrives after the rush, or a
// pack pushes a shortage from beans to milk. Leave today's forecast
// intact until a purchase actually appears in the ledger.
export function withDelivery(g:Game,id:string,count:number,method:Dispatch){
  const item=ingredients.find(i=>i.id===id)
  if(!item||!atBreak(g))return
  const quote=stockQuote(g,item,count,method)
  if(quote.blocked||quote.due===null)return
  const cart=structuredClone({...g,history:[] as Game['history']})
  cart.history=g.history.slice()
  if(buyStock(cart,id,count,method))return
  return projection(cart)
}

// Surface future coverage gaps in the decision before the player accepts.
// A sick colleague who is sent home is paid through the scheduled end.
function coverageForecast(g:Game,copy:Game){
  const sick=copy.today.sick
  const from=sick?Math.max(g.time,sick.at):Infinity
  const live={...g,today:{...g.today,sick}}
  let cover: {name:string;from:number;until:number}|undefined
  let empty:number|undefined
  const back=sick?.relief?.start??sick?.until??0
  if(sick&&from<back){
    const name=g.staff.find(e=>e.id===sick.id)?.name.split(' ')[0]??'staff'
    for(let at=from;at<back;at=Math.min(back,Math.floor(at/60)*60+60)){
      if(!g.staff.some(e=>scheduled(live,e,at)))cover??={name,from:at,until:back}
      else if(cover){cover.until=at;break}
    }
  }
  const solo=ownerCover(g)
  const hasOwner=solo?.taking??!!g.today.featured?.owner
  if(!hasOwner){
    for(let at=g.time;at<g.closeHour*60;at+=60){
      if(cover&&at>=cover.from&&at<cover.until)continue
      if(!g.staff.some(e=>scheduled(live,e,at))){empty=at;break}
    }
  }
  return {cover,empty,solo}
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
