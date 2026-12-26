import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {createGame,hire,openDay,setOwnerFocus,validateGame, type OwnerFocus} from './index'

test('the owner can choose a role alongside hired staff and change it mid-shift',()=>{
  const g=createGame()
  assert.equal(g.ownerFocus,undefined)
  assert(validateGame(JSON.parse(JSON.stringify(g))))
  assert(setOwnerFocus(g,'requests'))
  assert.equal(hire(g,'jo'),null)
  assert.equal(setOwnerFocus(g,'requests'),null)
  assert.equal(openDay(g),null)
  assert.equal(setOwnerFocus(g,'specials'),null)
  assert.equal(g.ownerFocus,'specials')
  assert(setOwnerFocus(g,'coffee' as OwnerFocus))
  assert.equal(g.ownerFocus,'specials')
  assert(validateGame(JSON.parse(JSON.stringify(g))))
  assert(!validateGame({...g,ownerFocus:'coffee'}))
  assert(!validateGame({...g,ownerFocus:null}))
  assert(!validateGame({...g,orders:[{...g.orders[0],passed:1}]}))
  assert.equal(setOwnerFocus(g,'shared'),null)
  assert(validateGame(g))
})
