import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,ingredients,openDay,restockQuote,setPar} from '../sim'
import {inventoryLines,shelfGroups,supplyAlert} from './shelves'
import {cents} from '../sim/common'

test('flag low and perishable goods first while listing every stock item once',()=>{
  const g=createGame(30)
  g.inventory.egg={qty:1,par:12,lots:[{qty:1,expires:3}]}
  g.inventory.milk={qty:0,par:2000,lots:[]}
  g.inventory.berries.lots[0].expires=2
  g.inventory.beans.par=2000
  const lines=inventoryLines(g)
  const groups=shelfGroups(lines,'all','')
  assert.equal(groups[0].label,'Check first')
  assert.deepEqual(groups[0].items.map(i=>i.item.id),['milk','egg','berries'])
  assert.deepEqual(groups.flatMap(c=>c.items.map(i=>i.item.id)).sort(),ingredients.map(i=>i.id).sort())
  assert.equal(supplyAlert(groups[0].items[1],1),'Low · Use tomorrow')
  assert.equal(supplyAlert(groups[0].items[2],1),'Use today')
  assert.equal(shelfGroups(lines,'soon','berry').length,0)
  assert.equal(shelfGroups(lines,'soon','berr')[0].items[0].item.id,'berries')
  assert.equal(shelfGroups(lines,'low','Baking').length,0)
  assert.equal(shelfGroups(lines,'short',' coffee ')[0].items[0].item.id,'beans')
  assert.equal(cents(lines.reduce((sum,i)=>sum+i.short*i.item.cost,0)),restockQuote(g))
})

test('the held amount is not available to new guests or an accidental extra case order',()=>{
  const g=createGame(753)
  assert.equal(openDay(g),null)
  const beans=g.orders[0].ingredients.beans
  g.inventory.beans={qty:beans,par:beans,lots:[{qty:beans,expires:10}]}
  const item=()=>inventoryLines(g).find(i=>i.item.id==='beans')!
  assert.equal(item().held,beans)
  assert.equal(item().free,0)
  assert.equal(item().short,0)
  assert.equal(supplyAlert(item(),1),'Reserved')
  assert.equal(setPar(g,'beans',0),null)
  assert.equal(item().low,true)
  assert.equal(item().short,0)
})
