import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,dismissOrder,openDay,startOrder,finishOrder,serveOrder,validateGame} from './index'
import {arrive} from './customers'
import {cupProblem} from './cupCheck'
import {makeRight} from './remake'
import {prompts,respond} from './dialogue'
import {ingredientCost} from './inventory'
import {cents} from './common'
import type {Game} from './types'

function office(){
  const g=createGame(1)
  openDay(g)
  for(const p of g.products){
    p.enabled=['latte-hot','matcha-iced'].includes(p.id)
    p.special=false
  }
  g.orders=[]
  g.approaching='Ivy'
  g.regulars.Ivy=2
  g.visits.Ivy={party:3,day:1,rating:5,favorite:'latte-hot',persona:'Office run',temp:'hot',base:'latte',
    itemName:'Latte',modifier:'Extra shot',decaf:false,oat:false,takeaway:true,round:[
      {favorite:'matcha-iced',itemName:'Iced matcha latte',base:'matcha',temp:'iced',modifier:'Oat milk'},
      {favorite:'latte-hot',itemName:'Latte',base:'latte',temp:'hot',modifier:'Decaf'},
    ]}
  return g
}
function reload(g:Game){
  const data=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(data))
  return data
}

test('an office round can take the last matcha, a decaf and an extra shot on one check',()=>{
  const g=office()
  g.inventory.matcha.qty=g.inventory.matcha.lots[0].qty=3
  arrive(g)
  const o=g.orders[0]
  assert.equal(o.quote,'The usual, please!')
  assert.deepEqual(o.ingredients,{milk:420,cups:3,matcha:3,oat:152,decaf:18,beans:27})
  assert.equal(o.total,17)
  assert.equal(o.duration,6.9)
  assert.match(prompts(g,o).confirm,/Latte with an extra shot.*matcha latte with oat milk.*decaf Latte/)
  assert.equal(respond(g,o.id,'confirm'),null)
  const before=reload(g)
  assert.equal(startOrder(g,o.id),null)
  for(const [id,qty] of Object.entries(o.ingredients))assert.equal(g.inventory[id].qty,before.inventory[id].qty-qty)
  for(const id of ['espresso','prep'] as const)assert.ok(g.equipment[id].condition<before.equipment[id].condition)
  const playing=reload(g)
  assert.equal(finishOrder(playing,o.id,.97),null)
  assert.equal(serveOrder(playing,o.id),null)
  assert.equal(playing.today.sales,17)
  assert.equal(playing.today.served,1)
  assert.equal(playing.today.dining?.cups,3)
  assert.equal(playing.today.byProduct['latte-hot'],2)
  assert.equal(playing.today.byProduct['matcha-iced'],1)
  assert.deepEqual(playing.visits.Ivy.round,before.visits.Ivy.round)
  assert.ok(!playing.visits.Ivy.decaf&&!playing.visits.Ivy.oat)
  reload(playing)
  const lost=reload(g)
  assert.equal(dismissOrder(lost,o.id),null)
  assert.equal(lost.today.waste,cents(ingredientCost(o.ingredients)))
  assert.equal(lost.today.sales,0)
  reload(lost)
})

test('a damaged mixed round cannot lose a modifier, a cup or its guest when reloaded',()=>{
  const g=office()
  arrive(g)
  const a=reload(g),b=reload(g),c=reload(g),d=reload(g)
  delete a.orders[0].items[1].modifier
  b.orders[0].ingredients.cups--
  c.visits.Ivy.round!.pop()
  d.orders[0].items[2].modifier='Extra shot'
  for(const invalid of [a,b,c,d])assert.ok(!validateGame(invalid))
})

test('a family orders a non-coffee drink and can split a single pastry',()=>{
  const g=createGame(410)
  openDay(g)
  for(let i=0;i<1300;i++){
    g.orders=[]
    arrive(g)
    const o=g.orders[0]
    if(o?.persona!=='Family'||o.party<2||o.takeaway||!o.items.some(i=>i.productId.includes('-')))continue
    assert.ok(o.items.some(i=>i.productId==='lemonade-iced'))
    if(!o.items.some(i=>i.qty===1&&['croissant','cookie'].includes(i.productId)))continue
    assert.match(prompts(g,o).confirm,/to share/)
    assert.equal(startOrder(g,o.id),null)
    assert.equal(finishOrder(g,o.id,.94),null)
    assert.equal(serveOrder(g,o.id),null)
    assert.equal(g.guests[0].portions,1)
    assert.equal(g.today.dining?.ceramics,o.party)
    reload(g)
    return
  }
  assert.fail('no shared family pastry')
})

test('the first drink cools while the rest of the tray is made, even across a reload',()=>{
  const g=office()
  arrive(g)
  const o=g.orders[0]
  assert.equal(startOrder(g,o.id),null)
  const hot=o.bar!.find(j=>!j.cup&&j.tool==='finish')!.to
  assert(hot<o.readyAt-1)
  assert(!validateGame({...g,orders:[{...o,cupAt:hot}]}))
  assert.equal(finishOrder(g,o.id,1),null)
  assert.equal(o.cupAt,hot)
  assert.equal(o.status,'ready')
  const copy=reload(g)
  const [tray]=copy.orders
  assert.equal(cupProblem(copy,tray,false),undefined)
  for(const cupAt of [null,'early',o.readyAt,o.startedAt-.01,o.readyAt+1])
    assert(!validateGame({...copy,orders:[{...tray,cupAt}]}))
  const legacy=reload(g)
  delete legacy.orders[0].cupAt
  reload(legacy)
  // Compare the complaint threshold with the same guest and weather.
  let at=o.readyAt
  while(at<o.readyAt+18&&!cupProblem({...legacy,time:at},legacy.orders[0],false))at+=.1
  assert(at<o.readyAt+18)
  copy.time=at-1
  assert.equal(cupProblem(copy,tray,false),'cool')
  assert.equal(cupProblem(copy,{...tray,cupAt:undefined},false),undefined)
  copy.time=at+1
  assert.equal(makeRight(copy,o.id,'remake'),null)
  assert.equal(tray.cupAt,undefined)
  assert.equal(tray.status,'making')
  assert(tray.bar!.every(j=>j.cup===0))
})


test('a mixed round is staged together before the first grind without mixing up the tickets',()=>{
  const g=office()
  arrive(g)
  const [o]=g.orders
  assert.equal(startOrder(g,o.id),null)
  const jobs=o.bar!
  const stage=jobs.filter(j=>j.tool==='stage')
  assert.deepEqual(stage.map(j=>j.cup),[0,1,2])
  const first=jobs.find(j=>j.tool==='grind')!
  assert(stage.every(j=>j.to<=first.from))
  const shots=jobs.filter(j=>j.tool==='group')
  assert.deepEqual(shots.map(j=>j.cup),[0,0,2])
  for(const j of shots)assert(Math.abs((j.to-j.from)*60-28)<1e-8)
  const finished=jobs.filter(j=>j.tool==='finish').map(j=>j.to)
  assert.equal(finished.length,3)
  assert(o.readyAt-Math.min(...finished)<2.5,'first drink left on the pass')
  g.time=stage[2].from
  assert.deepEqual(reload(g).orders[0].bar,jobs)
})
