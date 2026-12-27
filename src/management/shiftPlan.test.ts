import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {campaigns,createGame,extendShift,extensionQuote,fire,forecast,hire,launchCampaign,openDay,projectedWages,RENT,schedule,setDaysOff,setHours,TRAIN_COST,train,validateGame} from '../sim'
import {tradingTarget} from '../sim/business'
import {budgetLeft,overBudget,campaignEstimate,extraItems,hoursForecast,nextHandoff,rushShift,hiringPlan,hireForShift} from './shiftPlan'

const office=campaigns.find(c=>c.id==='office')!
test('office demand follows time of day and existing ads without touching the save',()=>{
  const g=createGame()
  assert.equal(launchCampaign(g,'social'),null)
  for(const [early,late] of [[7,10],[14,21],[5,23]]){
    assert.equal(setHours(g,early,late),null)
    const before=structuredClone(g),withOffice=structuredClone(g)
    assert.equal(launchCampaign(withOffice,'office'),null)
    const estimate=campaignEstimate(g,office)
    const change=hoursForecast(withOffice).total-hoursForecast(g).total
    assert.ok(Math.abs(estimate.extra-change)<1e-8)
    assert.equal(estimate.active,false)
    assert.equal(estimate.remaining,budgetLeft(withOffice))
    assert.deepEqual(g,before)
    assert.deepEqual(campaignEstimate(withOffice,office),{...estimate,active:true})
  }
})

test('midday launch excludes elapsed time and callers already on the way',()=>{
  const g=createGame()
  assert.equal(openDay(g),null)
  g.time=12*60+12
  g.nextArrival=12*60+36
  const changed=structuredClone(g)
  launchCampaign(changed,'office')
  const extra=(hour:number)=>forecast(changed,hour)-forecast(g,hour)
  const difference=extra(12)*.4+extra(13)+extra(14)
  assert.ok(Math.abs(campaignEstimate(g,office).extra-difference)<1e-7)
  g.nextArrival=g.closeHour*60+1
  assert.equal(campaignEstimate(g,office).extra,0)
  g.phase='closing'
  assert.equal(campaignEstimate(g,office).extra,0)
})

test('coverage, wages and training match the staffed hours within a shortened day',()=>{
  const g=createGame()
  hire(g,'jo')
  train(g,'jo')
  schedule(g,'jo',10,14,'barista')
  setHours(g,11,19)
  const {values,peak,busiest}=hoursForecast(g)
  assert.equal(peak.hour,8)
  assert.equal(busiest.hour,12)
  assert.deepEqual(values.filter(v=>v.staff.length).map(v=>v.hour),[11,12,13])
  assert.equal(budgetLeft(g),g.budget-RENT-TRAIN_COST-3*g.staff[0].wage)
  const avg=tradingTarget(g).average
  assert.equal(extraItems(g,office.cost),Math.ceil(office.cost/avg))
  g.phase='report'
  assert.equal(budgetLeft(g),g.budget-TRAIN_COST)
  g.budget=0
  assert.equal(budgetLeft(g),null)
  g.products.forEach(p=>p.enabled=false)
  assert.equal(campaignEstimate(g,office).items,Infinity)
})

test('rush cover favors understaffed hours and stays inside the opening window',()=>{
  const g=createGame()
  hire(g,'jo')
  hire(g,'mei')
  schedule(g,'mei',7,10,'cashier')
  assert.deepEqual(rushShift(g,'mei'),{start:7,end:10})
  assert.deepEqual(rushShift(g,'jo'),{start:12,end:15})
  setHours(g,21,23)
  assert.deepEqual(rushShift(g,'jo'),{start:21,end:23})
})

test('compare shifts before hiring and owe the quoted wage once at close',()=>{
  const g=createGame(42)
  g.budget=RENT+50
  const before=structuredClone(g)
  const [standard,rush]=hiringPlan(g)!.offers.get('jo')!
  assert.deepEqual(g,before)
  assert.equal(standard.wages,128)
  assert.equal(standard.over,78)
  assert.equal(standard.items,Math.ceil(128/tradingTarget(g).average))
  assert.equal(rush.items,Math.ceil(48/tradingTarget(g).average))
  assert.equal(rush.wages,48)
  assert.equal(rush.over,0)
  assert.equal(rush.breakEven,Math.ceil((RENT+48)/tradingTarget(g).average))
  assert.equal(hireForShift(g,rush),null)
  assert.equal(rush.breakEven,tradingTarget(g).items)
  assert.equal(g.staff[0].startHour,rush.start)
  assert.equal(g.staff[0].endHour,rush.end)
  assert.equal(projectedWages(g),rush.wages)
  assert.equal(budgetLeft(g),2)
  assert.equal(g.money,before.money)
  assert.deepEqual(g.today,before.today)
  const plan=hiringPlan(g)!
  assert(!plan.offers.has('jo'))
  const next=plan.offers.get('mei')![1]
  assert.equal(next.start,12)
  assert.equal(next.over,43)
  assert.equal(hireForShift(g,next),null)
  assert.equal(projectedWages(g),93)
  assert.equal(budgetLeft(g),-43)
  assert(validateGame(g))
})

test('the whole shop target includes running costs and excludes payments on new stock',()=>{
  const g=createGame(42)
  for(const promo of campaigns)assert.equal(launchCampaign(g,promo.id),null)
  hire(g,'jo')
  g.today.supplies=180
  const book=hiringPlan(g)!
  const [regular,short]=book.offers.get('mei')!
  const margin=book.average
  assert.equal(book.items,Math.ceil((RENT+128+g.today.advertising)/margin))
  assert.equal(regular.breakEven,Math.ceil((RENT+128+g.today.advertising+120)/margin))
  assert.equal(short.breakEven,Math.ceil((RENT+128+g.today.advertising+45)/margin))
  assert.equal(regular.over,RENT+128+g.today.advertising+120+180-g.budget)
  assert.equal(hireForShift(g,short),null)
  assert.equal(tradingTarget(g).items,short.breakEven)
})

test('a previous shift, a rest day and short opening hours change the offer',()=>{
  const g=createGame(42)
  hire(g,'jo')
  schedule(g,'jo',7,10,'cashier')
  setDaysOff(g,'jo',[0])
  const [standard,rush]=hiringPlan(g)!.offers.get('mei')!
  assert.equal(rush.start,7)
  assert.equal(hireForShift(g,standard),null)
  assert.equal(projectedWages(g),120)
  assert.equal(fire(g,'jo'),null)
  const offers=hiringPlan(g)!.offers.get('jo')!
  assert.equal(offers.length,1)
  assert.equal(offers[0].role,'cashier')
  assert.equal(offers[0].wages,48)
  assert.equal(setHours(g,21,23),null)
  const short=hiringPlan(g)!.offers.get('jo')!
  assert.equal(short.length,1)
  assert.equal(short[0].wages,32)
  assert.equal(hireForShift(g,short[0]),null)
  assert(validateGame(g))
})

test('expired quotes cannot hire someone, move the rota or duplicate wages',()=>{
  const g=createGame(42)
  const offer=hiringPlan(g)!.offers.get('jo')![1]
  for(const spoiled of [{start:4},{end:23},{wages:0},{items:1},{breakEven:1},{over:9999},{id:'unknown'}]){
    const before=structuredClone(g)
    assert(hireForShift(g,{...offer,...spoiled}))
    assert.deepEqual(g,before)
  }
  setHours(g,6,8)
  const revised=structuredClone(g)
  assert(hireForShift(g,offer))
  assert.deepEqual(g,revised)
  const latest=hiringPlan(g)!.offers.get('jo')![0]
  assert.equal(hireForShift(g,latest),null)
  const hired=structuredClone(g)
  assert(hireForShift(g,latest))
  assert.deepEqual(g,hired)
  hire(g,'ria')
  hire(g,'sam')
  assert.equal(hiringPlan(g),undefined)
  fire(g,'ria')
  openDay(g)
  assert.equal(hiringPlan(g),undefined)
})

test('an empty or loss-making menu never promises that sales can fund wages',()=>{
  const g=createGame()
  g.budget=0
  for(const p of g.products){p.enabled=false;p.special=false}
  assert(validateGame(g))
  const empty=hiringPlan(g)!
  assert(!empty.available)
  assert.equal(empty.offers.get('jo')![0].items,Infinity)
  const latte=g.products.find(p=>p.id==='latte-hot')!
  latte.enabled=true
  latte.price=.5
  assert(validateGame(g))
  const loss=hiringPlan(g)!
  assert(loss.available&&loss.average<0)
  const [standard,rush]=loss.offers.get('jo')!
  assert.equal(standard.items,Infinity)
  assert.equal(rush.items,Infinity)
  assert.equal(standard.over,0)
})

test('a new order includes closing costs once and honors the budget switch',()=>{
  const g=createGame()
  hire(g,'jo')
  g.loan=700
  g.today.supplies=19.33
  const bills=RENT+8*g.staff[0].wage+1.05
  g.budget=bills+19.33+1
  assert.equal(overBudget(g,7),6)
  assert.equal(overBudget(g,1),0)
  g.phase='report'
  assert.equal(overBudget(g,7),0)
  g.today.wages=8*g.staff[0].wage
  g.today.rent=RENT
  g.today.other=1.05
  assert.equal(overBudget(g,7),6)
  g.budget=1
  assert.equal(overBudget(g,0),0)
  assert.equal(overBudget(g,-35),0)
  g.budget=0
  assert.equal(overBudget(g,2000),0)
})

test('the rest of the shift skips elapsed peaks and catches headcount-neutral handoffs',()=>{
  const g=createGame()
  hire(g,'jo')
  hire(g,'mei')
  schedule(g,'jo',7,10,'barista')
  schedule(g,'mei',10,13,'cashier')
  launchCampaign(g,'office')
  openDay(g)
  g.time=9*60+6
  g.nextArrival=g.time+2
  const before=structuredClone(g)
  const hours=hoursForecast(g,true)
  assert.deepEqual(hours.values.map(v=>v.hour),[9,10,11,12,13,14])
  assert.equal(hours.busiest.hour,12)
  assert.ok(hours.total<hoursForecast(g).total)
  const next=nextHandoff(hours)!
  assert.equal(next.hour,10)
  assert.deepEqual(next.joining.map(p=>p.id),['mei'])
  assert.deepEqual(next.leaving.map(p=>p.id),['jo'])
  assert.deepEqual(g,before)
  const quote=extensionQuote(g,'jo')!
  assert.equal(extendShift(g,'jo',quote.confirmation),null)
  const extended=nextHandoff(hoursForecast(g,true))!
  assert.equal(extended.leaving.length,0)
  assert.deepEqual(extended.staff.map(p=>p.id),['jo','mei'])
  g.time=12*60+45
  g.nextArrival=13*60+2
  const afternoon=hoursForecast(g,true)
  assert.equal(afternoon.values[0].expected,0)
  assert.equal(nextHandoff(afternoon)!.staff.length,0)
  g.time=14*60+59
  g.nextArrival=g.closeHour*60+1
  const last=hoursForecast(g,true)
  assert.equal(last.values.length,1)
  assert.equal(last.total,0)
  assert.equal(nextHandoff(last),undefined)
})

test('The next handoff can be a relief worker arriving between normal hour ticks',()=>{
  const g=createGame()
  hire(g,'jo')
  openDay(g)
  g.day=10
  g.time=575
  g.today.sick={id:'jo',at:574.5,until:900,relief:{id:'sam',start:590,paid:92}}
  const plan=hoursForecast(g,true)
  assert.deepEqual(plan.values[0].staff,[])
  const change=nextHandoff(plan)!
  assert.equal(change.hour,590/60)
  assert.equal(change.joining[0].id,'sam')
  g.time=590
  assert.equal(hoursForecast(g,true).values[0].staff[0].id,'sam')
  assert.equal(nextHandoff(hoursForecast(g,true)),undefined)
})

test('a representative hour preserves the posted daily total at dawn, rush and closing',async()=>{
  const {startShift,hourPlan}=await import('../sim/featured')
  for(const [start,end] of [[5,10],[8,12],[7,15],[9,11],[18,23]]){
    const g=createGame(4)
    setHours(g,start,end)
    launchCampaign(g,'office')
    const book=hoursForecast(g)
    const raw=hoursForecast({...g,pace:'day'})
    const plan=hourPlan(g)
    assert(Math.abs(book.total-raw.total)<1e-7)
    assert.equal(book.values.find(v=>v.hour===start)!.expected,plan.expected)
    assert.equal(startShift(g),null)
    assert.equal(g.today.featured!.expected,plan.expected)
    for(const value of book.values.filter(v=>v.open)){
      assert(Math.abs(forecast(g,value.hour)-value.expected)<1e-7)
    }
  }
})

test('a campaign launched while open adds only the quoted uncommitted walk-ins',async()=>{
  const {startShift,minutesPerSecond}=await import('../sim/featured')
  const {tick,validateGame}=await import('../sim')
  const g=createGame(14)
  setHours(g,8,9)
  g.pace='day'
  assert.equal(startShift(g),null)
  assert.equal(minutesPerSecond(g),.5)
  g.nextIncident=1441
  tick(g,.5)
  const booked=structuredClone([g.nextArrival,g.approaching,g.walkIns])
  let expected=hoursForecast(g,true).total+1
  assert.equal(expected,13)
  for(const offer of campaigns){
    expected+=campaignEstimate(g,offer).extra
    assert.equal(launchCampaign(g,offer.id),null)
    assert.deepEqual([g.nextArrival,g.approaching,g.walkIns],booked)
    assert.equal(hoursForecast(g,true).total,expected-1)
    assert(validateGame(g))
  }
  assert(expected>=20)
  tick(g,150)
  assert.equal(g.today.served+g.today.lost,expected)
  assert.equal(g.phase,'report')
  assert(validateGame(g))
})
