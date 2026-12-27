import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,dismissOrder,hire,margin,MINUTES_PER_SECOND,nextDay,schedule,takeOrders,tick,validateGame,type Game} from './index'
import {atBreak,keepPlaying,ownerCover,projection,setOwnerCover,simulate,startShift} from './featured'
import {atRegister} from './checkout'
import {orderSupplies,supplyQuote,withSupplies} from './supplyRun'

function morning(seed=1,end=9,extra?:[number,number]){
  const g=createGame(seed)
  for(const id of ['jo','mei']){
    assert.equal(hire(g,id),null)
    assert.equal(schedule(g,id,7,end,id==='mei'?'cashier':'barista'),null)
  }
  if(extra){
    assert.equal(hire(g,'theo'),null)
    assert.equal(schedule(g,'theo',...extra,'all-rounder'),null)
  }
  assert.equal(startShift(g),null)
  return g
}
function wait(g:Game){
  tick(g,120)
  assert(atBreak(g))
  assert(validateGame(g))
  return g
}
const restored=(g:Game):Game=>JSON.parse(JSON.stringify(g))

test('the owner who responds just behind a staffed register can serve through clock-out',()=>{
  for(const end of [8,9]){
    const g=morning(1,end)
    while(!atBreak(g)){
      const head=g.orders.find(atRegister)
      if(head&&g.time-head.arrivedAt>=.9)assert.equal(takeOrders(g,head.id),null)
      tick(g,.25/MINUTES_PER_SECOND)
    }
    const h=g.today.featured!
    assert.equal(h.owner,1)
    assert(h.taken>4)
    const estimate=projection(g)
    assert.deepEqual(estimate.solo,{from:end*60,until:900,continuous:true,taking:true})
    assert.equal(estimate.empty,undefined)
    assert(estimate.served>40)
    assert.equal(setOwnerCover(g,false),null)
    const off=projection(restored(g))
    assert.equal(off.empty,end*60)
    assert.equal(simulate(g),null) // The estimate from before the change must be discarded.
    assert.equal(g.today.served,off.served)
    if(end===8)assert.equal(g.today.served,h.taken)
    assert(g.today.served<estimate.served-15)
    assert((g.today.lostByReason['Timed out']??0)>10)
    assert(validateGame(g))
  }
})

test('a fully staffed hour leaves the till unattended later unless the player agrees to cover',()=>{
  const g=wait(morning())
  const off=projection(g)
  assert.equal(g.today.featured!.owner,0)
  assert.equal(off.empty,540)
  assert.equal(off.solo?.taking,false)
  assert.equal(setOwnerCover(g,true),null)
  const on=projection(g)
  assert.equal(on.empty,undefined)
  assert(on.served>off.served+20)
  assert.equal(on.solo?.taking,true)
  const cart={milk:1,cold:2}
  const {key}=supplyQuote(g,cart)
  const future=withSupplies(g,cart,key)!
  assert.equal(future.solo?.taking,true)
  assert.equal(orderSupplies(g,cart,key),null)
  const loaded=restored(g)
  assert(validateGame(loaded))
  assert.equal(simulate(loaded),null)
  assert.equal(loaded.today.served,future.served)
  assert.equal(loaded.today.sales,future.sales)
  assert.equal(loaded.money,future.cash)
  assert.equal(margin(loaded.today),future.profit)
  assert(loaded.today.wages>=62)
  assert(loaded.today.wages<65)
  assert.equal(loaded.today.lostByReason['Timed out'],undefined)
  assert(validateGame(loaded))
  assert.equal(nextDay(loaded),null)
  assert(validateGame(loaded))
  assert.equal(loaded.today.featured,undefined)
})

test('solo cover follows a later shift start, a second gap and the end of the rota',()=>{
  for(const shift of [[11,13],[12,15]] as [number,number][]){
    const g=wait(morning(12,9,shift))
    assert.equal(setOwnerCover(g,true),null)
    assert.deepEqual(ownerCover(g),{from:540,until:shift[1]===15?720:900,continuous:shift[1]===15,taking:true})
    const on=projection(g)
    assert.equal(simulate(g),null)
    assert.equal(g.today.served,on.served)
    assert((g.today.byEmployee?.theo??0)>3)
    assert((g.today.lostByReason['Timed out']??0)<2)
    assert(validateGame(g))
  }
})

test('a missing team, a deliberately declined order or full cover never unlocks extra work',()=>{
  const alone=createGame(5)
  assert.equal(startShift(alone),null)
  const ignored=morning()
  assert.equal(dismissOrder(ignored,ignored.orders[0].id),null)
  for(const g of [alone,ignored,morning(1,15)]){
    wait(g)
    assert.equal(ownerCover(g),undefined)
    assert(setOwnerCover(g,true))
    assert.equal(g.today.featured?.soloCover,undefined)
  }
  assert.equal(projection(alone).served,0)
})

test('the handover is a today-only simulation choice and disappears on resuming live service',()=>{
  const g=morning()
  assert(setOwnerCover(g,true))
  wait(g)
  assert.equal(setOwnerCover(g,true),null)
  const bad=restored(g)
  Object.assign(bad.today.featured!,{soloCover:'yes'})
  assert(!validateGame(bad))
  assert.equal(keepPlaying(g),null)
  assert.equal(g.today.featured!.soloCover,undefined)
  assert(setOwnerCover(g,true))
  assert(validateGame(g))
})
