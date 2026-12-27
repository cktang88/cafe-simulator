import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,openDay,setHours,validateGame} from './index'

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
