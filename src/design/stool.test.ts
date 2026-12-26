import test from 'node:test'
import assert from 'node:assert/strict'
import {decodeSave,fresh} from '../state'
import {createGame,placeFurniture,swapFurniture,validateGame} from '../sim'
import {currentPlan} from '../sim/renovation'
import {seating} from '../world/seating'
import {FloorRoutes,entry,exit,lane} from '../world/castPath'
import {arrange,detail} from './history'

test('new stools face a window, with existing placements and old shops left as saved',()=>{
  const opening=fresh()
  const g=opening.game
  assert.equal(g.decor.pieces?.[1]?.turns,3)
  assert.deepEqual(decodeSave(JSON.stringify(opening)),opening)
  const legacy={game:createGame(90),stage:'menu'}
  const oldShop=decodeSave(JSON.stringify(legacy))!
  assert.deepEqual(oldShop,legacy)
  const p=currentPlan(oldShop.game.decor)
  assert.equal(p.pieces[1],null)
  const right=arrange(p,7,'stool')
  assert.equal(right.pieces[7]?.turns,2)
  const old=oldShop.game
  assert.equal(placeFurniture(old,7,'stool'),null)
  assert.deepEqual(currentPlan(old.decor),right)
  assert.equal(swapFurniture(old,7,2),null)
  assert.deepEqual(old.decor.pieces?.[2],{turns:2})
  assert.equal(placeFurniture(old,2,'stool'),null)
  assert.deepEqual(old.decor.pieces?.[2],{turns:2})
  const through=detail(right,7,{turns:1})
  assert.equal(arrange(through,7,2).pieces[2]?.turns,1)
  assert.ok(validateGame(old))
})

test('new front and side stool rows keep both the queue and chair approaches open',()=>{
  const g=createGame()
  for(let i=0;i<12;i++)if(g.decor.layout[i])assert.equal(placeFurniture(g,i,null),null)
  for(let i=0;i<12;i++)assert.equal(placeFurniture(g,i,'stool'),null)
  const {layout,pieces}=g.decor
  const room=new FloorRoutes(layout,pieces)
  for(let i=0;i<8;i++)assert.ok(room.clear(lane(i)))
  for(const f of seating(layout,pieces)){
    if(f.slot<4)assert.ok(Math.cos(f.yaw)<-.999)
    else if(f.slot%4===3)assert.ok(Math.sin(f.yaw)>.999)
    const side=room.beside(f.seats[0])
    assert.ok(room.clear(side))
    assert.deepEqual(room.route(entry,side).at(-1),side)
    assert.deepEqual(room.route(side,exit).at(-1),exit)
  }
})
