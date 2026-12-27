// Observe real counter bookings for one representative hour. Works without
// a browser or a saved profile. To compare commits, copy this tool and run
// it against each checkout with the same SEEDS value.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {createGame,hire,campaigns,launchCampaign,MINUTES_PER_SECOND,serveOrder,
  takeOrders,tick,validateGame,type Order} from '../../src/sim/index'
import {atBreak,startShift} from '../../src/sim/featured'
import {atRegister,awaitingPickup,callAgain,tillStep} from '../../src/sim/checkout'
import {registerMinutes,type BarJob} from '../../src/sim/barFlow'
import {remedies,makeRight} from '../../src/sim/remake'

const seeds=Number(process.env.SEEDS??96)
assert(Number.isInteger(seeds)&&seeds>0)
const cashierFree=new Set(['group','tea','filter','blend'])
const staff={normal:[],campaign:[],jo:['jo'],pair:['jo','ria'],split:['jo','mei']}
const measures=(o:Order)=>{
  const jobs=o.bar!
  const finishes=jobs.filter(j=>j.tool==='finish')
  const lead=finishes.find(j=>!j.cup)
  if(!lead)return
  const shots:number[]=[]
  for(const [i,pump] of jobs.entries()){
    if(pump.tool!=='group')continue
    const dose=jobs[i-1]
    assert(dose.tool==='grind'&&pump.cup===dose.cup)
    const age=pump.from-dose.to
    assert(age>=0&&age<=.14+1e-7,'dose waited more than a rinse cycle')
    assert(Math.abs((pump.to-pump.from)*60-28)<1e-7)
    shots.push(60*age)
  }
  const wait=o.readyAt-Math.min(...finishes.map(j=>j.to))
  const delay=o.readyAt-Math.max(...jobs.map(j=>j.to))
  assert(delay>=0&&delay<=.22+1e-6,'call delayed after the last task')
  return {id:o.id,party:o.party,worker:o.assigned,shots,wait,delay,
    lead:o.readyAt-lead.to,firstContact:(o.paidAt??o.startedAt)-o.arrivedAt,
    items:o.items.map(i=>i.qty+' '+i.productId)}
}

function run(seed:number,mode:keyof typeof staff){
  const g=createGame(seed)
  const crew=staff[mode]
  for(const id of crew)assert.equal(hire(g,id),null)
  if(mode!=='normal')for(const c of campaigns)assert.equal(launchCampaign(g,c.id),null)
  assert.equal(startShift(g),null)
  const jobs=new Map<string,BarJob[]>()
  const paid=new Map<string,{from:number,to:number,entry?:number}>()
  const drinks:NonNullable<ReturnType<typeof measures>>[]=[]
  for(let clock=0;clock<1000&&!atBreak(g);clock++){
    assert(!g.event)
    if(!crew.length){
      const head=g.orders.find(atRegister)
      if(head)assert.equal(takeOrders(g,head.id),null)
      for(const o of [...g.orders]){
        if(o.status!=='ready')continue
        if(awaitingPickup(g,o)){
          if(!o.calledBackAt)callAgain(g,o)
        }else if(remedies(g,o)){
          if(makeRight(g,o.id,'remake'))assert.equal(makeRight(g,o.id,'credit'),null)
        }else assert.equal(serveOrder(g,o.id),null)
      }
    }
    for(const o of g.orders){
      if(o.paidAt!==undefined&&!paid.has(o.id)&&o.pickupAt===undefined){
        const at=o.paidAt
        // The player's one action starts a reserved terminal interval.
        // Cashiers instead read back for a timed interval *before* the
        // payment. The next guest's readback can begin on their last tap.
        paid.set(o.id,o.till?{from:o.till.start,to:at}:
          {from:at,to:at+tillStep(o),entry:!crew.length?at-registerMinutes(o):undefined})
      }
      if(o.status!=='making'||!o.bar||o.remedy||jobs.has(o.id))continue
      jobs.set(o.id,o.assigned==='player'?o.bar.filter(j=>!cashierFree.has(j.tool)):[])
      const result=measures(o)
      if(result)drinks.push(result)
    }
    tick(g,.25/MINUTES_PER_SECOND)
  }
  assert(atBreak(g)&&validateGame(g))
  const sequence=[...paid.entries()].sort((a,b)=>a[1].from-b[1].from)
  for(const [i,[id,p]] of sequence.entries()){
    if(i)assert(p.from>=sequence[i-1][1].to-1e-7,'two transactions on the same terminal '+JSON.stringify({seed,mode,previous:sequence[i-1],current:[id,p]}))
    if(p.entry===undefined)continue
    for(const [other,list] of jobs)if(id!==other){
      for(const j of list)assert(p.entry>=j.to-1e-7||p.from<=j.from+1e-7,'keying an order while using the grinder or wand')
    }
  }
  return {seed,mode,checks:paid.size,drinks,served:g.today.served,lost:g.today.lost}
}

const rows=[]
for(let seed=1;seed<=seeds;seed++)for(const mode of Object.keys(staff))rows.push(run(seed,mode as keyof typeof staff))
if(process.env.JSON)writeFileSync(process.env.JSON,JSON.stringify(rows))
const cups=rows.flatMap(r=>r.drinks),ages=cups.flatMap(c=>c.shots)
const hold=cups.map(o=>o.wait).sort((a,b)=>a-b)
const fixed=(n:number)=>Math.round(n*1000)/1000
console.log({
  openings:rows.length,observedPayments:rows.reduce((n,r)=>n+r.checks,0),
  drinkTickets:cups.length,shots:ages.length,maxDoseWaitSeconds:fixed(Math.max(...ages)),
  maxCallSeconds:fixed(60*Math.max(...cups.map(o=>o.delay))),
  leadOverTwoMinutes:cups.filter(o=>o.lead>2).length,anyOverTwoMinutes:hold.filter(m=>m>2).length,
  anyOverFourMinutes:hold.filter(m=>m>4).length,p95HoldMinutes:fixed(hold[Math.ceil(.95*hold.length)-1]),
  maxHoldMinutes:fixed(hold.at(-1)!)
})
