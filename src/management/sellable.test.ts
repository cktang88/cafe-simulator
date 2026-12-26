import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,openDay,setHouse,startOrder} from '../sim'
import {listedPortions} from './sellable'

test('menu counts cup reservations once when takeaway is mandatory',()=>{
  const g=createGame(71)
  const latte=g.products.find(p=>p.id==='latte-hot')!
  const croissant=g.products.find(p=>p.id==='croissant')!
  g.inventory.cups={lots:[{expires:0,qty:1}],qty:1,par:0}
  assert.ok(listedPortions(g,latte)>1)
  setHouse(g,{service:'takeaway'})
  assert.equal(listedPortions(g,latte),1)
  assert.equal(openDay(g),null)
  assert.equal(listedPortions(g,latte),0)
  assert.equal(listedPortions(g,croissant),6)
  assert.equal(startOrder(g,g.orders[0].id),null)
  assert.equal(listedPortions(g,latte),0)
  setHouse(g,{service:'both'})
  assert.ok(listedPortions(g,latte)>0)
  g.decor.layout.fill(null)
  assert.equal(listedPortions(g,latte),0)
  setHouse(g,{service:'here'})
  assert.equal(listedPortions(g,latte),0)
})
