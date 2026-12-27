import {triggerIncident} from './events'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {atBreak,hourPlan,keepPlaying,minutesPerSecond,oneHour,projection,setPace,simulate,skipLull,startShift,stockRisk,withDelivery} from './featured'
import {atRegister} from './checkout'
import {barBatch,pouring} from './barFlow'
import {hourArrival,hourCount} from './hourClock'
import {bookPickup} from './customers'
import {buyStock,campaigns,margin,cashChange,chooseEvent,closeDay,createGame,defaultHouse,editProduct,finishLead,forecast,hire,launchCampaign,
  borrow,MINUTES_PER_SECOND,nextDay,openDay,schedule,serveOrder,setHours,setHouse,startBatch,startOrder,takeOrders,tick,upgradeEquipment,validateGame,type Game,type Order} from './index'
import {cents} from './common'

function workHour(g:Game,delay=1,manual=false){
  assert.equal(startShift(g),null)
  while(g.phase==='open'&&!atBreak(g)){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
    if(atBreak(g))break
    const waiting=g.orders.find(o=>atRegister(o)&&g.time>=o.arrivedAt+delay)
    if(waiting){
      if(manual){
        assert.equal(startOrder(g,waiting.id),null)
        if(waiting.checkoutAt!==undefined)tick(g,(waiting.checkoutAt-g.time)/MINUTES_PER_SECOND)
        if(!atBreak(g)&&!g.event&&waiting.status==='making')assert.equal(finishLead(g,waiting.id,.89),null)
        continue
      }
      assert.equal(takeOrders(g,waiting.id),null)
    }
    for(const o of [...g.orders])if(o.status==='ready')assert.equal(serveOrder(g,o.id),null)
    tick(g,.5/MINUTES_PER_SECOND)
  }
  assert(atBreak(g))
  assert(validateGame(g))
}

test('the default opening has a representative hour and stops exactly for a decision',()=>{
  const g=createGame(17)
  assert(oneHour(g))
  assert.equal(minutesPerSecond(g),.5)
  const rates=Array.from({length:g.closeHour-g.openHour},(_,i)=>forecast(g,g.openHour+i))
  const mean=rates.reduce((a,b)=>a+b,0)/rates.length
  assert.deepEqual(hourPlan(g),{start:420,end:480,expected:cents(mean)})
  workHour(g)
  assert.equal(g.time,480)
  assert.equal(g.today.featured?.served,g.today.served)
  assert(Math.abs(g.today.served+g.today.lost+g.orders.length-mean)<1)
  const frozen=structuredClone(g)
  tick(g,1e5)
  assert.deepEqual(g,frozen)
  const estimate=projection(g)
  assert.equal(estimate.error,null)
  assert.deepEqual(g,frozen)
  assert(estimate.served>g.today.served*3)
  assert.equal(estimate.extra,420)
  const again=JSON.parse(JSON.stringify(g))
  assert(validateGame(again))
  assert.deepEqual(projection(again),estimate)
  assert.equal(simulate(again),null)
  assert.equal(again.phase,'report')
  assert.equal(again.today.sales,estimate.sales)
  assert.equal(again.today.served,estimate.served)
  assert.equal(again.today.lost,estimate.lost)
  assert.equal(again.today.featured?.sales,g.today.sales)
  assert.equal(again.money,cents(1150+cashChange(again.today)))
  assert.equal(again.history.length,1)
  assert(validateGame(again))
  assert(simulate(again))
  assert.equal(again.history.length,1)
  assert.equal(nextDay(again),null)
  assert(oneHour(again))
  assert.equal(again.today.featured,undefined)
  assert(validateGame(again))
})

test('extra hours, early closing, a one-hour shop and legacy days never trigger a second break',()=>{
  const g=createGame(41)
  workHour(g)
  assert.equal(keepPlaying(g),null)
  assert(!oneHour(g))
  assert(!atBreak(g))
  assert.equal(minutesPerSecond(g),MINUTES_PER_SECOND)
  assert(keepPlaying(g))
  assert(simulate(g))
  assert.equal(closeDay(g),null)
  tick(g,5000)
  assert(validateGame(g))
  assert.equal(nextDay(g),null)
  assert.equal(setPace(g,'day'),null)
  assert.equal(startShift(g),null)
  tick(g,45)
  assert(g.time>g.openHour*60+60)
  assert(!atBreak(g))
  assert.equal(g.today.featured,undefined)
  assert(setPace(g,'hour'))
  const old=createGame(2)
  openDay(old)
  assert(!oneHour(old))
  const short=createGame()
  setHours(short,8,9)
  startShift(short)
  tick(short,720)
  assert.equal(short.phase,'report')
  assert(!atBreak(short))
  assert(validateGame(short))
  const early=createGame()
  startShift(early)
  closeDay(early)
  tick(early,720)
  assert.equal(early.phase,'report')
  assert(validateGame(early))
})

test('a paid group crossing the hour boundary is carried exactly once into the next part',()=>{
  const g=createGame(125)
  startShift(g)
  g.nextArrival=590
  tick(g,59.85/MINUTES_PER_SECOND)
  assert(bookPickup(g,'matcha'))
  const o=g.orders.at(-1)!
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishLead(g,o.id,.96),null)
  assert(atBreak(g))
  assert.equal(o.status,'making')
  assert.equal(o.precision,.96)
  assert(validateGame(g))
  for(const key of ['wait','taken','owner','hold','start','end','served','skill','sales'] as const){
    const bad=structuredClone(g)
    bad.today.featured![key]=-5
    assert(!validateGame(bad))
  }
  const continued=structuredClone(g)
  keepPlaying(continued)
  tick(continued,14)
  assert.equal(continued.today.served,1)
  assert.equal(continued.today.sales,o.total)
  assert.equal(simulate(g),null)
  assert.equal(g.regulars[o.customer],1)
  assert.equal(g.today.featured?.served,0)
  assert.equal(g.today.featured?.owner,1)
  assert(validateGame(g))
})

test('a scheduled pickup crossing the break is collected once, without inventing a shift at the register',()=>{
  for(const [kind,status] of [['bakery','packed'],['matcha','making'],['merch','packed']] as const){
    const g=createGame(2812)
    assert.equal(startShift(g),null)
    const end=g.today.featured!.end
    g.nextArrival=end+60
    tick(g,54/MINUTES_PER_SECOND)
    assert(bookPickup(g,kind,end+5))
    const o=g.orders.at(-1)!
    assert.equal(o.paid,undefined)
    tick(g,6/MINUTES_PER_SECOND)
    assert(atBreak(g))
    assert.equal(o.status,status)
    assert.equal(g.today.sales,0)
    assert.equal(g.today.featured?.owner,0)
    const continued:Game=JSON.parse(JSON.stringify(g))
    assert(validateGame(continued))
    assert.equal(keepPlaying(continued),null)
    tick(continued,19/MINUTES_PER_SECOND)
    assert.equal(continued.today.sales,o.total)
    assert.equal(continued.today.served,1)
    const estimate=projection(g)
    assert.equal(estimate.error,null)
    assert.equal(estimate.sales,o.total)
    assert.equal(estimate.served,1)
    assert.equal(simulate(g),null)
    assert.equal(g.today.sales,estimate.sales)
    assert.equal(g.today.byProduct[o.items[0].productId],3)
    assert.equal(g.today.featured?.owner,0)
    assert.equal(g.today.featured?.served,0)
    assert(validateGame(g))
  }
})

test('offscreen work respects empty shelves, real employee pay, ignored guests and a slow owner',()=>{
  const unstaffed=createGame(11)
  startShift(unstaffed)
  tick(unstaffed,120)
  assert(atBreak(unstaffed))
  assert.equal(projection(unstaffed).sales,0)
  const staffed=createGame(11)
  hire(staffed,'jo')
  startShift(staffed)
  tick(staffed,120)
  assert.equal(simulate(staffed),null)
  assert(staffed.today.wages>=128)
  assert(staffed.today.served>20)
  assert.equal(staffed.today.served,staffed.staff[0].served)
  assert(validateGame(staffed))
  const cups=createGame(123)
  cups.house={...defaultHouse,service:'takeaway'}
  cups.inventory.cups.qty=cups.inventory.cups.lots[0].qty=12
  workHour(cups)
  const result=projection(cups)
  assert(result.stock.some(name=>/cup/i.test(name)))
  assert.equal(simulate(cups),null)
  assert(cups.today.dining!.cups<=12)
  assert(cups.today.lost>8)
  assert(validateGame(cups))
  const fast=createGame(401),slow=createGame(401)
  workHour(fast)
  workHour(slow,19)
  simulate(fast);simulate(slow)
  assert(fast.today.served>slow.today.served)
  assert(fast.today.ratings.reduce((a,b)=>a+b,0)/fast.today.served>slow.today.ratings.reduce((a,b)=>a+b,0)/slow.today.served)
})

test('a trading month carries rota, daily decisions, training, ads, tips and stock through the same scheduler',()=>{
  const g=createGame(90)
  hire(g,'jo')
  launchCampaign(g,'office')
  for(let i=1;i<=31;i++){
    const money=g.money
    const changes=cashChange(g.today)
    workHour(g,1.5,i%2===0)
    const estimate=projection(g)
    assert.equal(estimate.error,null)
    assert.equal(simulate(g),null)
    assert.equal(g.today.sales,estimate.sales)
    assert.equal(g.today.lost,estimate.lost)
    assert.equal(g.today.served,estimate.served)
    assert.equal(g.today.ratings.length,g.today.served)
    assert.equal(g.money,cents(money+cashChange(g.today)-changes))
    assert.equal(g.orders.length,0)
    assert.equal(g.history.length,i)
    assert(validateGame(JSON.parse(JSON.stringify(g))),'day '+i)
    assert.equal(nextDay(g),null)
  }
})

test('working a single ticket never becomes a full-time afternoon behind a short shift',()=>{
  for(const staffed of [true,false]){
    const g=createGame(89)
    if(staffed){
      assert.equal(hire(g,'jo'),null)
      assert.equal(schedule(g,'jo',7,8,'barista'),null)
    }
    assert.equal(startShift(g),null)
    assert.equal(startOrder(g,g.orders[0].id),null)
    tick(g,120)
    assert(atBreak(g))
    assert.equal(g.today.featured?.owner,1)
    if(staffed){
      const forecast=projection(g)
      assert.equal(forecast.solo?.taking,false)
      assert.equal(forecast.empty,8*60)
    }
    assert.equal(simulate(g),null)
    const owner=g.today.served-(g.today.byEmployee?.jo??0)
    if(staffed)assert.equal(owner,1) // Only the opening lesson. No handover.
    else assert.ok(owner>=3&&owner<=13,String(owner))
    assert.ok(g.today.lost>20)
    assert(validateGame(g))
  }
})

test('lulls can be skipped to the door, a decision or an hour, never past a ticket',()=>{
  const g=createGame()
  startShift(g)
  const o=g.orders[0]
  assert(skipLull(g))
  takeOrders(g,o.id)
  assert(skipLull(g))
  tick(g,(o.duration+.001)/MINUTES_PER_SECOND)
  assert.equal(serveOrder(g,o.id),null)
  assert.equal(g.orders.length,0)
  g.nextIncident=g.time+1
  assert.equal(skipLull(g),null)
  assert(g.event)
  assert(skipLull(g))
  // Decline optional phone orders so the counter is actually empty.
  assert.equal(chooseEvent(g,g.event.options.map(o=>o.cost).lastIndexOf(0)),null)
  assert.equal(skipLull(g),null)
  assert.equal(g.time,g.nextArrival-1.5)
  tick(g,1)
  assert(g.orders.length)
  assert(skipLull(g))
  assert(validateGame(g))
})

test('a shared bus brings a pair of arrivals without inflating the forecast',()=>{
  for(let day=1;day<=10;day++){
    const g=createGame(300+day)
    g.day=day
    startShift(g)
    g.nextIncident=1441
    const times=[g.time]
    while(g.nextArrival<g.today.featured!.end){
      const next=g.nextArrival
      times.push(next)
      tick(g,(next-g.time+.0001)/MINUTES_PER_SECOND)
    }
    assert(times.some((t,i)=>i&&t-times[i-1]<minutesPerSecond(g)))
    assert(times.every((t,i)=>!i||t>times[i-1]))
    assert(Math.abs(times.length-hourPlan(g).expected)<1)
  }
})

for(const size of [2,3])test('a normal opening can put '+size+' different checks on the bar together',()=>{
  const g=createGame(4)
  if(size===3){
    g.brand.name='Monday 4'
    for(const offer of campaigns)assert.equal(launchCampaign(g,offer.id),null)
    assert.equal(borrow(g,1500),null)
    for(let i=0;i<2;i++)assert.equal(upgradeEquipment(g,'espresso'),null)
  }
  assert.equal(startShift(g),null)
  // Play the actual arrivals. Allow one second to read a ticket in the
  // starter café, or 2½ seconds in a busy, promoted shop. Never park a
  // lone ticket at the register waiting for another person to come in.
  const lag=minutesPerSecond(g)*(size===2?1:2.5)
  const advance=()=>tick(g,.1/MINUTES_PER_SECOND)
  let batch:Order[]=[]
  while(!atBreak(g)&&!g.event&&!batch.length){
    const first=g.orders.find(atRegister)
    if(first&&g.time-first.arrivedAt>=lag-1e-6){
      const eligible=barBatch(g,first)
      if(eligible.length>1){
        batch=eligible
        assert.equal(startBatch(g,first.id),null)
        break
      }
      assert.equal(takeOrders(g,first.id),null)
    }
    for(const o of [...g.orders])if(o.status==='ready'&&g.time-o.readyAt>=.225)assert.equal(serveOrder(g,o.id),null)
    advance()
  }
  assert.equal(batch.length,size)
  assert.equal(batch[0].paidAt,g.time)
  assert(batch.slice(1).every(o=>o.checkoutAt!>g.time&&o.paid===undefined))
  assert(validateGame(g))
  const loaded:Game=JSON.parse(JSON.stringify(g))
  const start=g.time
  let simultaneous=0
  while(g.time<start+10&&!g.event&&batch.some(o=>o.status!=='ready')){
    advance()
    tick(loaded,.1/MINUTES_PER_SECOND)
    simultaneous=Math.max(simultaneous,new Set(pouring(g).filter(Boolean)).size)
  }
  assert(batch.every((o,i)=>o.status==='ready'&&o.paid===o.total&&(!i||o.paidAt!>batch[i-1].paidAt!)))
  assert.equal(simultaneous,size===2?1:2)
  assert.deepEqual(loaded.orders,g.orders)
  assert.equal(loaded.nextArrival,g.nextArrival)
  assert.deepEqual(loaded.walkIns,g.walkIns)
})

test('a mid-hour promotion can still bring a group without moving or rerolling the sidewalk',()=>{
  const g=createGame(14)
  setHours(g,8,9)
  startShift(g)
  const queued=structuredClone([g.nextArrival,g.approaching,g.walkIns])
  for(const offer of campaigns)assert.equal(launchCampaign(g,offer.id),null)
  const h=g.today.featured!
  const saved=JSON.stringify(g)
  const remaining=hourCount(g)-h.wave!.slot
  const times=Array.from({length:remaining},(_,i)=>hourArrival(g,(g.walkIns?.length??0)+i)!)
  assert(times[0]>h.wave!.from&&times.at(-1)!<h.end)
  assert(times.every((t,i)=>!i||t>times[i-1]))
  assert(times.some((t,i)=>i&&t-times[i-1]<minutesPerSecond(g)))
  assert.deepEqual([g.nextArrival,g.approaching,g.walkIns],queued)
  assert.equal(JSON.stringify(g),saved)
})

test('a partly filled jug can block the board, while overnight expiry alone is not a stockout',()=>{
  const g=createGame(520)
  workHour(g)
  const closing=structuredClone(g)
  closing.inventory.milk.qty=closing.inventory.milk.lots[0].qty=80
  assert(stockRisk(g,closing).includes('Whole milk'))
  assert.deepEqual(stockRisk(g,g),[])
  g.inventory.milk.qty=g.inventory.milk.lots[0].qty=50000
  g.inventory.milk.lots[0].expires=g.day+1
  assert(!projection(g).stock.includes('Whole milk'))
  assert.equal(simulate(g),null)
  assert.equal(g.inventory.milk.qty,0)
})

test('a sick call at an unattended shop discloses and honors owner cover without extra purchases',()=>{
  const g=createGame(221)
  hire(g,'jo')
  while(g.day<4){
    assert.equal(openDay(g),null)
    g.nextIncident=1441
    tick(g,1200)
    assert.equal(nextDay(g),null)
  }
  startShift(g)
  g.nextIncident=1441
  tick(g,120)
  assert(atBreak(g))
  const h=g.today.featured!
  assert.equal(h.owner,0)
  // Set up a quiet handoff shortly after the live hour. Select the random
  // incident once, then require the forecast and actual result to match.
  assert.equal(g.orders.length,0)
  g.nextIncident=g.time+.25
  g.nextArrival=g.time+6
  let found=false
  for(let i=1;i<=200;i++){
    g.seed=i*8927
    const preview=structuredClone(g)
    preview.time=g.nextIncident
    triggerIncident(preview)
    if(preview.event?.id==='sick'){found=true;break}
  }
  assert(found)
  const estimate=projection(g)
  assert.equal(estimate.cover?.name,'Jo')
  assert.equal(estimate.empty,undefined)
  assert.equal(simulate(g),null)
  assert.equal(g.today.sick?.id,'jo')
  assert.equal(g.today.sick?.relief,undefined)
  assert(g.today.served-h.served>25)
  assert((g.today.lostByReason['Timed out']??0)<3)
  assert.equal(g.today.sales,estimate.sales)
  assert.equal(g.today.wages,128)
  assert(validateGame(g))
})

test('a forecast warns before an uncovered afternoon if the owner did no work',()=>{
  const g=createGame(1)
  hire(g,'jo')
  schedule(g,'jo',7,10,'barista')
  startShift(g)
  tick(g,120)
  assert.equal(projection(g).empty,600)
})

test('unlisting the board after one sale cannot turn one pour into full-time service',()=>{
  const g=createGame(123)
  const board=g.products.filter(p=>p.enabled)
  startShift(g)
  const o=g.orders[0]
  assert.equal(takeOrders(g,o.id),null)
  assert.equal(finishLead(g,o.id,.99),null)
  for(const p of board)assert.equal(editProduct(g,p.id,{enabled:false}),null)
  tick(g,(g.today.featured!.end-2-g.time)/MINUTES_PER_SECOND)
  for(const p of board)assert.equal(editProduct(g,p.id,{enabled:true}),null)
  tick(g,4)
  assert(atBreak(g))
  assert.equal(g.today.featured!.owner,1)
  assert.equal(g.today.featured!.handmade,1)
  assert(g.today.featured!.unavailable!>=4)
  const bad=structuredClone(g)
  bad.today.featured!.unavailable=g.today.lost+1
  assert(!validateGame(bad))
  assert.equal(simulate(g),null)
  assert(g.today.served>1&&g.today.served<=10,String(g.today.served))
  assert(validateGame(g))
})

test('leaving only a mug or pastry on the board after two orders cannot finance a rush',()=>{
  for(const id of ['mug','cookie']){
    const g=createGame(1)
    for(const campaign of campaigns)assert.equal(launchCampaign(g,campaign.id),null)
    const board=g.products.filter(p=>p.enabled||p.id===id).map(({id,enabled,special})=>({id,enabled,special}))
    assert.equal(startShift(g),null)
    const h=g.today.featured!
    let reduced=false,restored=false
    while(!atBreak(g)){
      if(h.taken>=2&&!reduced){
        for(const p of board)assert.equal(editProduct(g,p.id,{enabled:p.id===id}),null)
        reduced=true
      }
      if(g.time>=h.end-2&&!restored){
        for(const p of board)assert.equal(editProduct(g,p.id,{enabled:p.enabled,special:p.special}),null)
        restored=true
      }
      const guest=g.orders.find(atRegister)
      if(guest&&h.taken<2)assert.equal(takeOrders(g,guest.id),null)
      for(const o of [...g.orders])if(o.status==='ready')assert.equal(serveOrder(g,o.id),null)
      tick(g,.25/MINUTES_PER_SECOND)
    }
    assert(reduced&&restored)
    assert.equal(h.owner,2)
    // Some guests will still queue for just a cookie. Both missed opportunities
    // and an unavailable menu should count against the size of our sample.
    assert((h.unavailable??0)+(g.today.lostByReason['Timed out']??0)>=5)
    assert.equal(simulate(g),null)
    assert(g.today.served<=19,String(g.today.served))
    assert(validateGame(g))
  }
})

test('a fast owner can run the till and send the paid tickets to a free barista all day',()=>{
  const g=createGame(123)
  assert.equal(hire(g,'jo'),null)
  workHour(g,1.5)
  const h=g.today.featured!
  assert.equal(h.owner,h.taken)
  assert.equal(h.taken,7)
  assert.equal(simulate(g),null)
  assert(g.today.served>=30)
  assert((g.today.byEmployee?.jo??0)>g.today.served/2)
  assert.equal(h.personal,undefined)
  assert(validateGame(g))
})

test('a guest who could not get a seat does not train a diligent owner to ignore the register',()=>{
  const g=createGame(123)
  workHour(g)
  const hour=g.today.featured!
  assert.equal(hour.owner,hour.taken)
  // One more party saw the full room. The people who reached the
  // register were all acknowledged in the same amount of time.
  hour.expected=hour.taken+1
  g.today.lost++
  g.today.lostByReason['No seating']=(g.today.lostByReason['No seating']??0)+1
  assert.equal(simulate(g),null)
  assert.equal(g.today.lostByReason['Timed out']??0,0)
  assert(validateGame(g))
})

test('several early shoppers passing on an affordable menu never count as ignored till orders',()=>{
  const g=createGame(123)
  workHour(g)
  const h=g.today.featured!
  h.expected=h.taken+4
  g.today.lost+=4
  g.today.lostByReason['No drinks']=(g.today.lostByReason['No drinks']??0)+2
  g.today.lostByReason['High prices']=(g.today.lostByReason['High prices']??0)+2
  assert.equal(simulate(g),null)
  assert.equal(g.today.lostByReason['Timed out']??0,0)
  assert(validateGame(g))
})

test('the afternoon reflects who could order under the posted house rules',()=>{
  for(const [seed,service,reason] of [
    [1,'here','Dine-in only'],[3,'takeaway','To go only'],[155,'both','Laptop policy'],
    [41,'here','Dine-in only'], // one other party could not get a seat
  ] as const){
    const g=createGame(seed)
    g.brand.name='Monday '+seed
    assert.equal(setHouse(g,{service,laptops:service==='both'?'never':'always'}),null)
    workHour(g)
    const h=g.today.featured!
    assert((g.today.lostByReason[reason]??0)>=2)
    assert(h.taken>0&&h.taken<h.expected/2)
    assert.equal(h.owner,h.taken)
    assert.equal(g.orders.length,0)
    const estimate=projection(g)
    const restored=JSON.parse(JSON.stringify(g))
    assert.deepEqual(projection(restored),estimate)
    assert.equal(simulate(restored),null)
    assert.equal(restored.today.served,estimate.served)
    assert(restored.today.served>h.taken)
    assert.equal(restored.today.lostByReason['Timed out']??0,0,reason)
    assert(validateGame(restored))
  }
})

test('a lone sale can represent a sit-in shop but cannot cover a rush after the sign changes',()=>{
  const g=createGame(56)
  g.brand.name='Monday 56'
  assert.equal(setHouse(g,{service:'here'}),null)
  workHour(g)
  assert.equal(g.today.featured!.taken,1)
  assert.equal(g.today.lostByReason['Dine-in only'],5)
  const unchanged=projection(g)
  assert(!unchanged.reasons.some(r=>r.reason==='Timed out'))
  assert.equal(setHouse(g,{service:'both'}),null)
  assert.equal(simulate(g),null)
  assert(g.today.served<=10)
  assert((g.today.lostByReason['Timed out']??0)>0)
  assert(validateGame(g))
})

test('a guest queued behind the last extraction gets a turn after the break and cannot depress the whole afternoon',()=>{
  const g=createGame(89)
  assert.equal(startShift(g),null)
  const end=g.today.featured!.end
  while(g.time<end){
    const first=g.orders.find(atRegister)
    if(first&&g.time<end-12)assert.equal(takeOrders(g,first.id),null)
    tick(g,.5/MINUTES_PER_SECOND)
  }
  const last=g.orders.find(atRegister)!
  assert(last&&g.time-last.arrivedAt>2)
  assert.equal(simulate(g),null)
  assert.equal(g.regulars[last.customer],1)
  assert.equal(g.today.lostByReason['Timed out']??0,0)
  assert(validateGame(g))
})

test('a change to real stock after preview invalidates the cached afternoon',()=>{
  const g=createGame(123)
  g.house={...defaultHouse,service:'takeaway'}
  workHour(g)
  const before=projection(g)
  const stock=g.inventory.cups
  stock.qty=0
  stock.lots=[]
  const after=projection(structuredClone(g))
  assert(before.sales>after.sales)
  assert.equal(simulate(g),null)
  assert.equal(g.today.sales,after.sales)
  assert.equal(g.today.lost,after.lost)
  assert(validateGame(g))
})

test('previewing a delivery at the break is free and the accepted receipt reproduces its forecast',()=>{
  const g=createGame(42)
  assert.equal(hire(g,'jo'),null)
  for(const c of campaigns)assert.equal(launchCampaign(g,c.id),null)
  workHour(g)
  const baseline=projection(g)
  const snapshot=structuredClone(g)
  assert.equal(withDelivery(g,'milk',0,'route'),undefined)
  assert.equal(withDelivery(g,'milk',4,'courier'),undefined)
  for(const method of ['route','courier'] as const){
    const tried=withDelivery(g,'milk',2,method)
    assert(tried&&!tried.error)
    assert.deepEqual(g,snapshot)
    const shop=structuredClone(g)
    assert.equal(buyStock(shop,'milk',2,method),null)
    assert.equal(shop.money,cents(g.money-7.6-(method==='courier'?4.6:0)))
    assert.equal(shop.inventory.milk.qty,g.inventory.milk.qty)
    assert(validateGame(shop))
    const saving=JSON.parse(JSON.stringify(shop))
    assert.deepEqual(projection(saving),tried)
    assert.equal(simulate(saving),null)
    assert.equal(saving.money,tried.cash)
    assert.equal(margin(saving.today),tried.profit)
    assert.equal(saving.today.sales,tried.sales)
    assert.equal(saving.today.served,tried.served)
    assert.equal(saving.today.lost-g.today.lost,tried.reasons.reduce((n,r)=>n+r.more,0))
    assert(validateGame(saving))
  }
  assert.equal(simulate(g),null)
  assert.equal(margin(g.today),baseline.profit)
  assert.equal(g.money,baseline.cash)
  assert.equal(withDelivery(g,'milk',1,'route'),undefined)
})

test('a supplier decision changes what can be sold without rolling a different afternoon',()=>{
  const shop=createGame(88)
  workHour(shop,.5)
  assert.equal(keepPlaying(shop),null)
  const opened=structuredClone(shop)
  assert(validateGame(opened))
  for(const bad of [{entered:-1,seed:1},{entered:.5,seed:1},{entered:0,seed:2**32}]){
    assert(!validateGame({...shop,afternoon:bad}))
  }
  const quiet=structuredClone(shop)
  // Close the menu just for the next walk-in. They still count toward
  // foot traffic and the next gap uses the same random factor at either shop.
  for(const p of quiet.products)p.enabled=false
  const before=shop.today.lost
  const interval=(shop.nextArrival-shop.time+.0001)/MINUTES_PER_SECOND
  assert(shop.nextArrival<shop.nextIncident)
  for(const g of [quiet,shop])tick(g,interval)
  assert.equal(quiet.today.lost,before+1)
  assert.equal(shop.today.lost,before)
  assert.equal(shop.afternoon?.entered,1)
  assert.equal(shop.seed,quiet.seed)
  assert.equal(shop.seed,opened.seed)
  const waiting=shop.orders.find(atRegister)!
  assert.equal(takeOrders(shop,waiting.id),null)
  const saved=JSON.parse(JSON.stringify(shop))
  assert(validateGame(saved))
  for(const g of [shop,saved])tick(g,6/MINUTES_PER_SECOND)
  assert.deepEqual(JSON.parse(JSON.stringify(shop)),JSON.parse(JSON.stringify(saved)))
  assert.equal(shop.seed,opened.seed)
  assert(shop.today.served>opened.today.served)
  assert.equal(closeDay(shop),null)
  tick(shop,5000)
  assert.equal(shop.phase,'report')
  assert(!shop.afternoon)
  assert(validateGame(shop))
  assert(!validateGame({...shop,afternoon:opened.afternoon}))
})
