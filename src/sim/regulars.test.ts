import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {createGame,finishOrder,openDay,serveOrder,startOrder,validateGame} from './index'

test('guest book keeps the latest order while accepting older product-only saves',()=>{
  const g=createGame(813)
  assert.equal(openDay(g),null)
  const o=g.orders[0]
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,1),null)
  assert.equal(serveOrder(g,o.id),null)
  const record=g.visits[o.customer]
  assert.equal(record.itemName,o.items[0].name)
  assert.equal(record.modifier,o.modifier)
  assert.equal(record.persona,o.persona)
  assert.equal(record.takeaway,o.takeaway)
  assert(validateGame(g))
  for(const invalid of [{temp:'iced'},{oat:1},{party:7},{modifier:'Decaf'},{persona:'invented'}]){
    const copy=structuredClone(g)
    Object.assign(copy.visits[o.customer],invalid)
    assert(!validateGame(copy))
  }
  const {day,favorite,rating}=record
  g.visits[o.customer]={day,favorite,rating}
  assert(validateGame(g))
})
