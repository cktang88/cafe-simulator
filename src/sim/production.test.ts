import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  addAndPrepare, bake, createGame, openDay, prepareStock, productionQuote,
  tick, freeQty, upgradeEquipment, validateGame, type Game,
} from './index'

function item(g:Game, id:string) {
  return g.products.find(p=>p.id===id)!
}

test('a quoted oven refill buys only missing full packs, then consumes the batch ingredients once', () => {
  const g = createGame()
  const pastry = item(g,'croissant')
  for (const id of ['flour','butter']) Object.assign(g.inventory[id],{qty:0,lots:[]})
  const quote = productionQuote(g,pastry,4)
  assert.deepEqual(quote.packs,[
    {id:'flour',name:'Pastry flour',packs:2,cost:3.6},
    {id:'butter',name:'Butter',packs:2,cost:11},
  ])
  assert.equal(quote.charge,14.6)
  assert.equal(quote.units,24)
  assert.equal(quote.readyAt,null)
  assert.equal(prepareStock(g,pastry.id,4,quote.charge),null)
  assert.equal(pastry.stock,30)
  assert.equal(g.inventory.flour.qty,920)
  assert.equal(g.inventory.butter.qty,400)
  assert.equal(g.today.supplies,14.6)
  assert.equal(g.money,1135.4)
  assert.ok(validateGame(g))
})

test('the last milk for a waiting latte stays reserved while preparing pastries', () => {
  const g = createGame()
  assert.equal(openDay(g),null)
  const milk = g.inventory.milk
  const reserved = g.orders[0].ingredients.milk
  assert.ok(reserved > 0)
  const muffins = item(g,'muffin')
  milk.qty = milk.lots[0].qty = reserved + 6 * muffins.ingredients.milk - 1
  const quote = productionQuote(g,muffins)
  assert.equal(quote.charge,3.8)
  assert.equal(quote.packs[0].id,'milk')
  assert.equal(prepareStock(g,muffins.id,1,3.8),null)
  assert.equal(quote.supplierAt,450)
  assert.equal(milk.qty,reserved + 6 * muffins.ingredients.milk - 1)
  assert.equal(freeQty(g,'milk'),6 * muffins.ingredients.milk - 1)
  assert.equal(g.batches[0].supplierAt,450)
  assert.ok(validateGame(g))
  const edited=structuredClone(g)
  edited.batches[0].supplierAt=451
  assert.ok(!validateGame(edited))
  tick(g,20)
  assert.equal(milk.qty,reserved + 1999)
  assert.equal(g.batches[0].supplierAt,undefined)
  assert.equal(g.batches[0].readyAt,quote.readyAt)
  assert.equal(muffins.stock,0)
  assert.ok(validateGame(g))
})

test('a new special, first shirt order and first batch are immediately available before opening', () => {
  const g = createGame()
  const tee = {...item(g,'shirt'),name:'Tea house tee'}
  assert.equal(addAndPrepare(g,tee,true,11.5),null)
  assert.equal(g.products.at(-1)?.name,tee.name)
  assert.equal(g.products.at(-1)?.stock,1)
  assert.equal(g.products.at(-1)?.special,true)
  assert.equal(g.products.at(-1)?.enabled,true)
  assert.equal(g.money,1138.5)
  const pastry = {...item(g,'croissant'),name:'Petite croissant'}
  assert.equal(addAndPrepare(g,pastry,false,0),null)
  assert.equal(g.products.at(-1)?.stock,6)
  assert.equal(g.today.supplies,11.5)
  assert.equal(g.sequence,2)
  assert.ok(validateGame(g))
})

test('stale or unaffordable quotes and duplicate listings never make partial purchases', () => {
  const g = createGame()
  const pastry = {...item(g,'croissant'),name:'Morning croissant'}
  for (const id of ['flour','butter']) Object.assign(g.inventory[id],{qty:0,lots:[]})
  const initial = structuredClone(g)
  assert.match(addAndPrepare(g,pastry,false,0)!,/quote changed/)
  assert.match(prepareStock(g,'croissant',1,0)!,/quote changed/)
  assert.match(addAndPrepare(g,item(g,'mug'),false,7)!,/already in use/)
  assert.deepEqual(g,initial)
  g.money = 5
  const lowCash = structuredClone(g)
  assert.match(addAndPrepare(g,pastry,false,7.3)!,/need/)
  assert.match(prepareStock(g,'croissant',1,7.3)!,/need/)
  assert.match(addAndPrepare(g,{...item(g,'shirt'),name:'Tea house tee'},true,11.5)!,/need/)
  assert.deepEqual(g,lowCash)
})

test('oven quotes respect free trays, equipment speed, the four-tray action limit and last call', () => {
  const g = createGame()
  assert.equal(upgradeEquipment(g,'oven'),null)
  assert.equal(openDay(g),null)
  const pastry = item(g,'croissant')
  assert.equal(productionQuote(g,pastry).limit,4)
  assert.equal(bake(g,pastry.id,4),null)
  const next = productionQuote(g,pastry,2)
  assert.equal(next.limit,2)
  assert.equal(next.readyAt,g.time + 24 * .85)
  assert.ok(productionQuote(g,pastry,3).blocked)
  assert.equal(prepareStock(g,pastry.id,2,next.charge),null)
  assert.equal(productionQuote(g,pastry).limit,0)
  assert.match(productionQuote(g,pastry).blocked!,/tray/)
  const late = createGame()
  assert.equal(openDay(late),null)
  late.time = late.closeHour * 60 - 24
  const before = structuredClone(late)
  assert.match(productionQuote(late,pastry).blocked!,/closing/)
  assert.match(addAndPrepare(late,{...pastry,name:'Evening croissant'},false,0)!,/closing/)
  assert.deepEqual(late,before)
})
