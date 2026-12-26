import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bake, createGame, MINUTES_PER_SECOND, openDay, tick, validateGame } from './index'
import { loadOven, pullTray } from './oven'
import { unloadAt } from './products'

test('hand-loaded trays reserve oven capacity until pulled, with no double charges or duplicate stock', () => {
  const g = createGame()
  const cookie = g.products.find(p=>p.id === 'cookie')!
  const initial = cookie.stock
  assert.equal(openDay(g),null)
  assert.equal(loadOven(g,'cookie',2,0),null)
  assert.equal(loadOven(g,'cookie',1,0),null)
  assert.equal(bake(g,'cookie',1),null)
  const [a,b] = g.batches
  assert.ok(pullTray(g,a))
  tick(g,(a.readyAt-g.time+1)/MINUTES_PER_SECOND)
  assert.equal(cookie.stock,initial+6,'quick bake unloaded automatically')
  assert.equal(g.batches.length,2)
  assert.ok(loadOven(g,'cookie',2,0))
  assert.ok(validateGame(structuredClone(g)),'saves while the ready tray is waiting')
  const flour = g.inventory.flour.qty
  assert.equal(pullTray(g,a),null)
  assert.equal(cookie.stock,initial+18)
  assert.equal(g.inventory.flour.qty,flour)
  assert.ok(pullTray(g,a))
  assert.deepEqual(g.batches,[b])
  tick(g,(unloadAt(g,b)-g.time)/MINUTES_PER_SECOND)
  assert.equal(g.batches.length,0)
  assert.equal(cookie.stock,initial+24)
  assert.ok(pullTray(g,b))
  assert.ok(validateGame(g))
})

test('morning hand loads are immediate, invalid products and stale supply quotes change nothing', () => {
  const g = createGame()
  const before = structuredClone(g)
  assert.ok(loadOven(g,'mug',1,0))
  assert.ok(loadOven(g,'croissant',1,5))
  assert.deepEqual(g,before)
  assert.equal(loadOven(g,'croissant',1,0),null)
  assert.equal(g.products.find(p=>p.id === 'croissant')!.stock,12)
  assert.equal(g.batches.length,0)
  assert.ok(validateGame(g))
})

test('late loads transfer before close and invalid manual-bake times cannot enter a save', () => {
  const g = createGame()
  assert.equal(openDay(g),null)
  assert.equal(loadOven(g,'cookie',1,0),null)
  const batch = g.batches[0]
  batch.loadedAt = g.time+1
  assert.equal(validateGame(g),false)
  batch.loadedAt = g.time
  batch.readyAt = g.closeHour*60-1
  assert.equal(unloadAt(g,batch),g.closeHour*60)
  batch.readyAt = g.time
  assert.equal(validateGame(g),false)
})
