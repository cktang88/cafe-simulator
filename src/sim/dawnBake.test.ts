import assert from 'node:assert/strict'
import {test} from 'node:test'
import {
  addAndPrepare,bake,createGame,MINUTES_PER_SECOND,openDay,prepareStock,
  productionQuote,setHours,tick,upgradeEquipment,validateGame,type Game,
} from './index'

test('dawn timers survive a change of hours, move into service and guard against damaged saves',()=>{
  const g=createGame()
  g.dawnBake={bench:92,loads:[{from:98,until:122,trays:2}]}
  g.batches.push({productId:'croissant',qty:12,startedAt:g.time-22,readyAt:g.time+2})
  assert.ok(validateGame(g))
  assert.equal(setHours(g,5,6),null)
  assert.equal(g.batches[0].readyAt,302)
  assert.equal(g.batches[0].startedAt,278)
  assert.ok(validateGame(g))
  assert.equal(validateGame({...g,batches:[]}),false)
  assert.equal(validateGame({...g,dawnBake:undefined}),false)
  assert.equal(validateGame({...g,dawnBake:{...g.dawnBake,bench:121}}),false)
  assert.equal(validateGame({...g,dawnBake:{bench:92,loads:[{from:80,until:106,trays:4},...g.dawnBake.loads]}}),false)
  assert.equal(openDay(g),null)
  assert.equal(g.dawnBake,undefined)
  assert.ok(validateGame(g))
})

const pastry=(g:Game,id:string)=>g.products.find(p=>p.id===id)!
function prepare(g:Game,id:string,count:number){
  const quote=productionQuote(g,pastry(g,id),count)
  assert.equal(quote.blocked,null)
  assert.equal(prepareStock(g,id,count,quote.charge),null)
  assert.ok(validateGame(JSON.parse(JSON.stringify(g))))
  return quote
}

test('fifty repeated four-tray requests yield one counter load and one in service',()=>{
  const g=createGame()
  const p=pastry(g,'croissant')
  const first=prepare(g,p.id,4)
  assert.equal(first.readyAt,null)
  assert.equal(p.stock,30)
  const next=prepare(g,p.id,4)
  assert.equal(next.readyAt,436)
  assert.equal(g.batches[0].startedAt,412)
  assert.equal(p.stock,30)
  assert.equal(g.money,1142.7)
  assert.equal(g.dawnBake?.bench,52)
  const saved=structuredClone(g)
  for(let i=2;i<50;i++){
    const quote=productionQuote(g,p,4)
    assert.equal(quote.limit,0)
    assert.match(quote.blocked!,/rest/)
    assert.ok(prepareStock(g,p.id,4,quote.charge))
  }
  assert.ok(addAndPrepare(g,{...p,name:'New croissant'},false,0))
  assert.deepEqual(g,saved,'no designs, charges, equipment wear, logs or stock on refusal')
  assert.equal(openDay(g),null)
  assert.equal(productionQuote(g,p).limit,0)
  tick(g,15/MINUTES_PER_SECOND)
  assert.equal(p.stock,30)
  tick(g,1/MINUTES_PER_SECOND)
  assert.equal(p.stock,54)
  assert.equal(g.batches.length,0)
  assert.equal(productionQuote(g,p).limit,4)
  assert.equal(g.money,saved.money)
  assert.equal(g.equipment.oven.condition,80)
  assert.ok(validateGame(g))
})

test('oven books idle time under a proofing load, even when all four rails are hot at opening',()=>{
  const g=createGame()
  prepare(g,'croissant',4)
  prepare(g,'croissant',4)
  const p=pastry(g,'muffin')
  assert.equal(productionQuote(g,p).limit,1,'two sheets would collide with the proofing croissants')
  const early=prepare(g,p.id,1)
  assert.deepEqual(early.dawn?.load,{from:63,until:85,trays:1})
  assert.equal(early.readyAt,null)
  assert.equal(p.stock,6)
  assert.equal(g.batches.length,1)
  assert.ok(productionQuote(g,p).blocked)
})

test('larger ovens admit parallel bakes, worn ovens require care and prep time is finite',()=>{
  const start=createGame(),larger=createGame()
  assert.equal(upgradeEquipment(larger,'oven'),null)
  for(const g of [start,larger]){
    for(let i=0;i<3;i++)prepare(g,'cake',4)
  }
  assert.equal(productionQuote(start,pastry(start,'cake')).limit,0)
  assert.ok(productionQuote(larger,pastry(larger,'cake')).limit>0)
  larger.equipment.oven.condition=0
  const saved=structuredClone(larger)
  assert.match(bake(larger,'cake')!,/Service/)
  assert.deepEqual(larger,saved)
})
