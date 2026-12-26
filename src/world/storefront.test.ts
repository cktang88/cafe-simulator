import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,money} from '../sim'
import {boardCopy,readable} from './storefrontSigns'

test('A-board uses active specials, custom prices, and scheduled hours',()=>{
  const g=createGame()
  const first=g.products.find(p=>p.special)!
  first.name='Apricot iced matcha'
  first.price=6.35
  g.openHour=6
  g.closeHour=17
  assert.deepEqual(boardCopy(g),{heading:'Today’s special',hours:'6 AM  –  5 PM',
    lines:[{name:first.name,price:money(6.35)}]})
  const other=g.products.find(p=>p.enabled && p!==first)!
  other.special=true
  assert.equal(boardCopy(g).lines.length,2)
  other.enabled=false
  assert.equal(boardCopy(g).lines.length,1)
  first.special=false
  assert.equal(boardCopy(g).heading,'Menu')
  g.products.forEach(p=>p.enabled=false)
  assert.equal(boardCopy(g).heading,'Hours')
  assert.deepEqual(boardCopy(g).lines,[])
})

test('painted signs retain contrast with custom pigments',()=>{
  assert.equal(readable('#101010','#fffefe'),'#fffefe')
  assert.equal(readable('#101010','#000000'),'#fff4d7')
  assert.equal(readable('#ffeeec','#ffeeec'),'#161814')
})
