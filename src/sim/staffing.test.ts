import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {
  bake, campaigns, chooseEvent, createGame, editProduct, hire, launchCampaign, margin,
  nextDay, openDay, orderMerch, schedule, setPar, setRefill, tick, validateGame,
} from './index'

function shift(seed:number, busy:boolean, help:boolean){
  const g=createGame(seed)
  if(busy){
    assert.equal(orderMerch(g,'mug',20),null)
    assert.equal(bake(g,'croissant',3),null)
    assert.equal(bake(g,'cookie',1),null)
    for(const id of ['mug','croissant'])assert.equal(editProduct(g,id,{special:true}),null)
    assert.equal(setPar(g,'milk',10000),null)
  }
  assert.equal(setRefill(g,'croissant',busy?4:1),null)
  assert.equal(setRefill(g,'cookie',busy?2:1),null)
  assert.equal(setRefill(g,'mug',busy?24:4),null)
  assert.equal(hire(g,'jo'),null)
  if(help){
    assert.equal(hire(g,'mei'),null)
    assert.equal(schedule(g,'mei',8,10,'cashier'),null)
  }
  let served=0,timeout=0,wages=0,earnings=0
  for(let i=0;i<3;i++){
    if(i)assert.equal(nextDay(g),null)
    if(busy)for(const ad of campaigns){
      if(!g.campaigns.some(c=>c.id===ad.id))assert.equal(launchCampaign(g,ad.id),null)
    }
    assert.equal(openDay(g),null)
    while(g.phase!=='report'){
      if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
      tick(g,1200)
    }
    served+=g.today.served
    timeout+=g.today.lostByReason['Timed out']??0
    wages+=g.today.wages
    earnings+=margin(g.today)
    assert(validateGame(g))
  }
  const cashier=g.staff.find(e=>e.id==='mei')!.served
  return {served,timeout,wages,earnings,cashier}
}

function compare(busy:boolean){
  let gain=0,extraSales=0,labor=0,saved=0,soloTimeout=0,cashier=0
  // Compare enough mornings to include both heavy office runs and
  // quieter, smaller orders. Small samples swing on one sold-out drink.
  const seeds=18, days=seeds*3
  for(let i=0;i<seeds;i++){
    const seed=121+i*673
    const solo=shift(seed,busy,false), team=shift(seed,busy,true)
    gain+=team.earnings-solo.earnings
    extraSales+=team.served-solo.served
    saved+=solo.timeout-team.timeout
    soloTimeout+=solo.timeout
    labor+=team.wages-solo.wages
    cashier+=team.cashier
  }
  return {gain:gain/days,extraSales:extraSales/days,saved:saved/days,
    soloTimeout:soloTimeout/days,labor:labor/days,cashier:cashier/days}
}

test('a two-hour morning cashier can pay for the shift when office demand is high',()=>{
  const busy=compare(true)
  // A second person should more than cover the cost of their shift.
  // Guests already checked out will wait for the solo barista too.
  assert(busy.gain>0&&busy.extraSales>5)
  assert(busy.saved>2&&busy.cashier>8)
  assert(busy.labor>=29&&busy.labor<36)
})

test('one staff member can manage ordinary trade without paying for extra coverage',()=>{
  const quiet=compare(false)
  assert(quiet.soloTimeout<1.5)
  assert(quiet.extraSales<3)
  assert(quiet.gain<0)
})
