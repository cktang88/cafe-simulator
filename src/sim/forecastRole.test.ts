import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,editProduct,hire,MINUTES_PER_SECOND,ownerUntil,passToTeam,
  serveOrder,setOwnerFocus,startOrder,tick,validateGame,type Game} from './index'
import {chooseEvent} from './events'
import {atBreak,keepPlaying,projection,simulate,startShift} from './featured'
import {nextChange} from './game'

function opening(role:'specials'|'requests'){
  const g=createGame(1)
  assert.equal(hire(g,'jo'),null)
  assert.equal(setOwnerFocus(g,role),null)
  if(role==='specials')for(const id of ['latte-hot','latte-iced']){
    assert.equal(editProduct(g,id,{special:true}),null)
  }
  assert.equal(startShift(g),null)
  return g
}

function play(g:Game,pass=false){
  while(!atBreak(g)&&g.phase!=='report'){
    if(g.event){
      assert.equal(chooseEvent(g,g.event.options.findLastIndex(o=>!o.cost)),null)
      continue
    }
    for(const o of [...g.orders])if(o.status==='ready'&&o.assigned==='player')serveOrder(g,o.id)
    const offered=g.orders.find(o=>ownerUntil(g,o))
    let due=g.closeHour*60+100
    if(offered){
      if(pass)assert.equal(passToTeam(g,offered.id),null)
      else if(g.time>=offered.arrivedAt+1.2)assert.equal(startOrder(g,offered.id),null)
      else due=offered.arrivedAt+1.2
    }
    tick(g,Math.max(1e-6,nextChange(g,due)-g.time)/MINUTES_PER_SECOND)
  }
  assert(validateGame(g))
}

for(const role of ['specials','requests'] as const){
  test(role+' stay with the owner and routine orders go to the teammate after reloading the break',()=>{
    const g=opening(role)
    play(g)
    const h=g.today.featured!
    assert.equal(h.focus?.role,role)
    assert(h.owner>0&&h.owner<h.taken)
    assert.equal(h.focus?.owner,h.owner)
    const copy:Game=JSON.parse(JSON.stringify(g))
    const estimate=projection(copy)
    assert.equal(simulate(copy),null)
    assert.equal(copy.today.sales,estimate.sales)
    assert(validateGame(copy))
    const owner=Object.values(copy.visits).filter(v=>!v.hosts?.jo)
    assert(owner.length>10)
    for(const sale of owner){
      const cups=[sale,...(sale.round??[])]
      assert(cups.some(c=>role==='requests'?c.modifier:copy.products.find(p=>p.id===c.favorite)?.special))
    }
  })

  test('passing '+role+' to the team repeats the handover without waiting out the hold',()=>{
    const g=opening(role)
    play(g,true)
    const h=g.today.featured!
    assert.equal(h.owner,0)
    assert((h.focus?.passed??0)>0)
    const simulated=structuredClone(g)
    assert.equal(simulate(simulated),null)
    assert.equal(keepPlaying(g),null)
    play(g,true)
    assert.equal(simulated.today.byEmployee?.jo,simulated.today.served)
    assert.equal(simulated.today.served,g.today.served)
    assert.equal(simulated.today.sales,g.today.sales)
    assert.deepEqual(simulated.today.ratings,g.today.ratings)
    assert(validateGame(simulated))
  })
}

test('the only employee on a hands-off afternoon can take preferred tickets without holding for the owner',()=>{
  const g=opening('specials')
  tick(g,60/MINUTES_PER_SECOND)
  assert(atBreak(g))
  assert.equal(g.today.featured?.owner,0)
  const shared=structuredClone(g)
  assert.equal(setOwnerFocus(shared,'shared'),null)
  assert.equal(simulate(g),null)
  assert.equal(simulate(shared),null)
  assert.equal(g.today.byEmployee?.jo,g.today.served)
  assert.equal(g.today.sales,shared.today.sales)
  assert.deepEqual(g.today.ratings,shared.today.ratings)
})

test('role observations stay bounded, and saves from before the observation still load',()=>{
  const g=opening('specials')
  play(g,true)
  for(const field of ['taken','owner','passed','passWait','role']){
    const bad=structuredClone(g)
    Object.assign(bad.today.featured!.focus!,{[field]:-1})
    assert(!validateGame(bad))
  }
  const bad=structuredClone(g)
  bad.today.featured!.focus!.passed=1000
  assert(!validateGame(bad))
  delete g.today.featured!.focus
  assert(validateGame(g))
  assert.equal(simulate(g),null)
  assert(validateGame(g))
})
