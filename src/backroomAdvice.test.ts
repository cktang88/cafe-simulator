import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGame, addProduct, openDay, type Game } from './sim'
import { loadOven } from './sim/oven'
import { pantryTray } from './backroomAdvice'

function testKitchen(){
  const g=createGame()
  const croissant=g.products.find(p=>p.id==='croissant')!
  croissant.stock=0
  const butter=g.inventory.butter
  butter.lots=[{qty:150,expires:g.day+1},{qty:butter.qty-150,expires:g.day+5}]
  return {g,croissant,butter}
}

test('one suggested tray uses the expiring lot without ordering packs',()=>{
  const {g,croissant,butter}=testKitchen()
  const before=JSON.stringify(g)
  assert.deepEqual(pantryTray(g,'butter'),{recipe:croissant,amount:150})
  assert.equal(JSON.stringify(g),before)
  assert.equal(loadOven(g,croissant.id,1,0),null)
  assert.equal(croissant.stock,6)
  assert.deepEqual(butter.lots,[{qty:850,expires:g.day+5}])
  assert.equal(pantryTray(g,'butter'),undefined)
})

test('perishable remainder excludes reserved portions and unaffected lots',()=>{
  const {g,butter}=testKitchen()
  const ticket={status:'waiting',items:[],ingredients:{butter:1}} as unknown as Game['orders'][number]
  g.orders.push(ticket)
  assert.equal(pantryTray(g,'butter'),undefined)
  ticket.status='making'
  assert.ok(pantryTray(g,'butter'))
  butter.lots[0].expires++
  assert.equal(pantryTray(g,'butter'),undefined)
  assert.equal(pantryTray(g,'flour'),undefined)
})

test('advice prioritizes yield from stock, including original recipes',()=>{
  const {g,croissant}=testKitchen()
  const cookie=g.products.find(p=>p.id==='cookie')!
  cookie.stock=0
  assert.equal(pantryTray(g,'butter')?.recipe.id,croissant.id)
  croissant.enabled=false
  assert.equal(pantryTray(g,'butter')?.recipe.id,cookie.id)
  assert.equal(addProduct(g,{...croissant,name:'Dark and stormy',price:7.5,flavor:'chocolate'}),null)
  assert.equal(pantryTray(g,'butter')?.recipe.name,'Dark and stormy')
  g.inventory.flour={qty:0,lots:[],par:1000}
  assert.equal(pantryTray(g,'butter'),undefined)
})

test('no new trays on a full rack or with poor sales prospects',()=>{
  const {g,croissant}=testKitchen()
  croissant.stock=3
  assert.equal(pantryTray(g,'butter'),undefined)
  croissant.stock=0
  croissant.price=croissant.cost
  assert.equal(pantryTray(g,'butter'),undefined)
  croissant.price=4.25
  assert.equal(openDay(g),null)
  assert.ok(pantryTray(g,'butter'))
  g.time=g.closeHour*60-72
  assert.equal(pantryTray(g,'butter'),undefined)
  g.time-=100
  g.inventory.butter.lots=[{qty:1000,expires:g.day+1}]
  assert.equal(loadOven(g,croissant.id,1,0),null)
  assert.equal(pantryTray(g,'butter'),undefined)
})
