import assert from 'node:assert/strict'
import {test} from 'node:test'
import {cupProblem,quickConcern,taste} from './cupCheck'
import {finishOrder,startOrder,createGame,openDay,validateGame} from './index'
import {preparation,techniqueScore} from './preparation'

test('a crooked leaf on a latte leaves its taste unchanged',()=>{
  const g=createGame(40)
  openDay(g)
  const o=g.orders[0],p=g.products.find(p=>p.id===o.items[0].productId)!
  const steps=preparation(p,o)
  assert.equal(p.id,'latte-hot')
  const target=steps.map(s=>s.target)
  const check=(i:number,n:number,exacting=false)=>taste(p,o,target.with(i,n),exacting)
  assert.equal(taste(p,o,target,true),undefined)
  assert.equal(check(0,3),'weak')
  assert.equal(check(0,26),'strong')
  assert.equal(check(1,8),'sour')
  assert.equal(check(1,44),'bitter')
  assert.equal(check(2,31),'cool')
  assert.equal(check(2,84),'hot')
  assert.equal(check(3,0,true),undefined)
  assert.equal(check(2,45),undefined)
  assert.equal(check(2,45,true),'cool')
  assert.equal(check(2,Infinity,true),undefined)
  assert.equal(taste(p,o,[1],true),undefined)
  assert.equal(startOrder(g,o.id),null)
  const readings=target.with(2,32)
  const score=readings.reduce((sum,v,i)=>sum+techniqueScore(steps[i],v),0)/steps.length
  assert.equal(finishOrder(g,o.id,score,readings),null)
  assert.equal(o.concern,'cool')
  assert(validateGame(JSON.parse(JSON.stringify(g))))
  for(const invalid of [{concern:'bad'},{concern:null},{concern:'melted'},{concern:'lumpy'},{concern:'chunky'},
    {remedy:'give away'},{concern:undefined,remedy:'credit'}])
    assert(!validateGame({...g,orders:[{...o,...invalid}]}))
})

test('iced, blended and whisked orders each have their own faults',()=>{
  const g=createGame(40)
  openDay(g)
  const o=g.orders[0]
  for(const [id,action,expected] of [
    ['latte-iced','finish','icy'],['matcha-iced','whisk','lumpy'],['matcha-tonic-iced','pour','weak'],
    ['smoothie-iced','blend','chunky'],['americano-hot','pour','short'],['green-tea-hot','brew','weak'],
  ] as const){
    const p=g.products.find(p=>p.id===id)!
    const steps=preparation(p,o)
    const values=steps.map(s=>s.action===action?(expected==='icy'?s.max:s.min):s.target)
    assert.equal(taste(p,o,values,false),expected,id)
  }
})

test('holding a drink for pickup matters in the weather, including after reload',()=>{
  const g=createGame(40)
  openDay(g)
  const o=g.orders[0]
  for(const [id,weather,concern] of [['latte-hot','Cold','cool'],['latte-iced','Heat','melted']] as const){
    o.items[0].productId=id
    g.weather=weather
    o.readyAt=g.time=420
    o.status='ready'
    assert.equal(cupProblem(g,o,true),undefined)
    let start=0
    for(let n=0;n<160;n++){
      g.time=420+n/10
      if(cupProblem(g,o,true)){start=g.time;break}
    }
    assert(start>=427&&start<432)
    assert.equal(cupProblem(g,o,false),undefined)
    assert.equal(cupProblem(g,o,true),concern)
    g.weather='Overcast'
    assert.equal(cupProblem(g,o,true),undefined)
    g.time+=5
    const copy=structuredClone(g)
    assert.equal(cupProblem(copy,copy.orders[0],false),concern)
    assert.deepEqual(g,copy)
  }
})

test('rushes and a worn bar affect quick prep, with protection from rehearsal and readback',()=>{
  const g=createGame(40)
  openDay(g)
  const o=g.orders[0], p=g.products.find(p=>p.id===o.items[0].productId)!
  assert.equal(p.id,'latte-hot')
  const failures=()=>{
    let n=0
    for(let i=1;i<=3000;i++){
      o.id='order-'+i
      if(quickConcern(g,o,p,true))n++
    }
    return n
  }
  assert.equal(failures(),0)
  o.patience=30
  const quiet=failures()
  assert(quiet>0&&quiet<40)
  g.orders.push(...Array.from({length:5},()=>({...o})))
  const busy=failures()
  assert(busy>quiet*3)
  g.equipment.espresso.condition=15
  const worn=failures()
  assert(worn>busy&&worn<400)
  g.today.tasting={espresso:p.id,cups:1,cost:.68}
  const rehearsed=failures()
  assert(rehearsed<worn&&rehearsed>0)
  o.reply='confirm'
  assert(failures()<rehearsed)
  o.precision=.8
  assert.equal(failures(),0)
})
