import assert from 'node:assert/strict'
import {test} from 'node:test'
import {
  addAndPrepare,addProduct,bake,closeDay,createGame,dismissOrder,MINUTES_PER_SECOND,nextDay,openDay,prepareStock,
  productionQuote,setHours,setPar,setRefill,tick,upgradeEquipment,validateGame,type Game,
} from './index'
import {openingPlan} from './opening'
import {atBreak,projection,simulate,startShift} from './featured'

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

test('standing bakes stagger proofing, report late trays and recompute one-day holds without billing twice',()=>{
  const g=createGame()
  const names=['Honey croissant','Nougat croissant']
  for(const name of names)assert.equal(addProduct(g,{...pastry(g,'croissant'),name}),null)
  const [a,b]=g.products.slice(-2)
  for(const id of ['croissant',a.id,b.id])assert.equal(setRefill(g,id,4),null)
  assert.equal(setPar(g,'flour',5000),null)
  assert.equal(setPar(g,'butter',3000),null)
  assert.equal(openDay(g),null)
  for(const o of [...g.orders])assert.equal(dismissOrder(g,o.id),null)
  assert.equal(closeDay(g),null)
  const saved=structuredClone(g)
  const preview=openingPlan(g)
  assert.equal(preview.bench,52)
  const line=preview.lines.find(l=>l.id===a.id)!
  assert.equal(line.skipped,false)
  assert.deepEqual(line.bake,{pieces:24,readyAt:436})
  assert.equal(preview.lines.find(l=>l.id===b.id)?.skipped,true)
  assert.match(preview.issues.join(' '),/Nougat croissant/)
  const holds=new Set(['croissant'])
  const held=openingPlan(g,holds)
  assert.equal(held.lines.find(l=>l.id===a.id)!.bake?.readyAt,undefined)
  assert.equal(held.lines.find(l=>l.id===b.id)!.bake?.readyAt,436)
  assert.equal(held.issues.length,0)
  assert.deepEqual(g,saved)
  assert.equal(nextDay(g,holds),null)
  assert.equal(g.money,held.balance)
  assert.equal(g.today.supplies,held.total)
  assert.equal(a.stock,24)
  assert.equal(b.stock,0)
  assert.equal(pastry(g,'croissant').refill,4)
  assert.equal(g.batches[0].readyAt,436)
  assert.ok(validateGame(g))
})

test('automatic prep makes the smaller load that fits and remembers the full target',()=>{
  const g=createGame()
  for(const id of ['croissant','bun','bread']){
    const p=pastry(g,id)
    p.enabled=true
    assert.equal(setRefill(g,id,id==='bun'?2:4),null)
  }
  assert.equal(setPar(g,'breadMix',5000),null)
  assert.equal(setPar(g,'butter',3000),null)
  assert.equal(setPar(g,'flour',5000),null)
  assert.equal(openDay(g),null)
  for(const o of [...g.orders])assert.equal(dismissOrder(g,o.id),null)
  assert.equal(closeDay(g),null)
  const preview=openingPlan(g)
  assert.equal(nextDay(g),null)
  assert.equal(g.dawnBake?.bench,preview.bench)
  assert.equal(pastry(g,'bread').refill,4)
  assert.ok(validateGame(g))
  assert.match(preview.issues.join(' '),/Only 2 of 4/)
  assert.deepEqual(preview.lines.find(l=>l.id==='bread')!.bake,{pieces:12,readyAt:444})
  assert.equal(g.batches.find(b=>b.productId==='bread')?.qty,12)
})

test('early closing wastes only started trays and prepaid flour reaches tomorrow’s bench once',()=>{
  const g=createGame()
  const p=pastry(g,'muffin')
  g.inventory.flour={qty:0,par:0,lots:[]}
  assert.equal(openDay(g),null)
  const before=g.money
  const quote=prepare(g,p.id,2)
  assert.equal(quote.supplierAt,450)
  assert.equal(g.money,before-1.8)
  for(const o of [...g.orders])assert.equal(dismissOrder(g,o.id),null)
  const unsold=g.products.filter(item=>item.category==='bakery').reduce((sum,item)=>sum+item.cost*item.stock,0)
  assert.equal(closeDay(g),null)
  assert.equal(g.today.wasteAtClose?.bakery,Math.round(unsold*100)/100)
  assert.equal(g.deliveries?.[0].due,null)
  const money=g.money
  const plan=openingPlan(g)
  assert.equal(nextDay(g),null)
  assert.equal(g.money,plan.balance)
  assert.equal(g.money,money)
  assert.equal(g.inventory.flour.qty,1000)
  assert.equal(g.equipment.oven.condition,100)
  assert.equal(g.batches.length,0)
  assert.ok(validateGame(g))
})

test('the live-hour forecast and simulated shift honor a prepaid bake due after the break',()=>{
  const g=createGame(3)
  g.inventory.flour={qty:0,par:0,lots:[]}
  assert.equal(startShift(g),null)
  tick(g,56/MINUTES_PER_SECOND)
  const quote=prepare(g,'muffin',2)
  assert.equal(quote.supplierAt,510)
  assert.equal(quote.readyAt,532)
  tick(g,4/MINUTES_PER_SECOND)
  assert.ok(atBreak(g))
  const saved=structuredClone(g)
  const forecast=projection(g)
  assert.equal(forecast.error,null)
  assert.deepEqual(g,saved)
  assert.equal(simulate(g),null)
  assert.equal(g.today.sales,forecast.sales)
  assert.equal(g.today.served,forecast.served)
  assert.equal(g.batches.length,0)
  assert.equal(g.inventory.flour.qty,1000-12*42)
  assert.equal(g.equipment.oven.condition,95)
  assert.equal(g.today.supplies,quote.charge)
  assert.ok(validateGame(g))
})
