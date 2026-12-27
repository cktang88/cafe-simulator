import assert from 'node:assert/strict'
import {test} from 'node:test'
import {addAndPrepare, createGame, editProduct, orderMerch, type Game} from '../sim'
import {planDisplay, visibleStock, type DisplayPlan} from './retailPlan'

function count(plan:DisplayPlan, id:string) {
  return [...plan.trays,...plan.shelves,plan.shirt,plan.tote]
    .reduce((total,s)=>s?.product.id===id ? total+s.count : total,0)
}
function item(g:Game,id:string) { return g.products.find(p=>p.id===id)! }

test('the six pastry trays divide stock without inventing portions or exposing unlisted products', ()=>{
  const game=createGame()
  const plan=()=>planDisplay(game,'pegboard')
  assert.equal(plan().trays.filter(Boolean).length,6)
  assert.equal(count(plan(),'croissant'),6)
  assert.equal(count(plan(),'cookie'),6)
  for(let n=6;n>=0;n--){
    item(game,'cookie').stock=n
    assert.equal(count(plan(),'cookie'),n)
  }
  assert.equal(editProduct(game,'croissant',{enabled:false}),null)
  assert.equal(count(plan(),'croissant'),0)
  assert.equal(plan().trays.find(x=>x?.product.id==='cookie')?.count,0)
  for(const p of game.products.filter(p=>p.category==='bakery')){
    p.enabled=true
    p.stock=24
  }
  const custom={...item(game,'muffin'),name:'Cloud cake'}
  assert.equal(addAndPrepare(game,custom,true,0),null)
  assert.ok(count(plan(),game.products.at(-1)!.id)>0)
  assert.ok(plan().trays.every(s=>s && s.count<=4))
})

test('new merchandise and low stock change the display, excess back stock does not', ()=>{
  const game=createGame()
  const plan=()=>planDisplay(game,'shelves')
  const initial=visibleStock(plan())
  assert.equal(count(plan(),'mug'),4)
  assert.equal(orderMerch(game,'mug',15),null)
  assert.equal(visibleStock(plan()),initial)
  item(game,'mug').stock=1
  assert.equal(count(plan(),'mug'),1)
  assert.notEqual(visibleStock(plan()),initial)
  item(game,'mug').stock=0
  assert.equal(count(plan(),'mug'),0)
  for(const p of game.products.filter(p=>p.category==='merch')){
    p.enabled=true
    p.stock=3
  }
  for(const key of ['hat','bottle','cup','mug','shirt','tote'])assert.ok(count(plan(),key)>0,key)
  assert.equal(count(planDisplay(game,'none'),'mug'),0)
  assert.equal(count(planDisplay(game,'none'),'shirt'),0)
  assert.equal(count(planDisplay(game,'none'),'cookie'),6)
})

test('even a single print change invalidates the visible rack, while a change off display does not',()=>{
  const g=createGame(375)
  const seen=()=>visibleStock(planDisplay(g,'pegboard'))
  const mug=item(g,'mug')
  mug.printed={...g.brand}
  const first=seen()
  item(g,'hat').printed={...g.brand,name:'Print in progress'}
  assert.equal(seen(),first)
  mug.printed={...g.brand,name:'Older mark'}
  assert.notEqual(seen(),first)
})
