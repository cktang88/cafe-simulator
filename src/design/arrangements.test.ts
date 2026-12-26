import test from 'node:test'
import assert from 'node:assert/strict'
import {assignSeats,floorNotes} from '../sim/tables'
import {currentPlan,renovationQuote,renovate,validPlan} from '../sim/renovation'
import {createGame,seats,validateGame} from '../sim'
import {benchSpan,seating} from '../world/seating'
import {FloorRoutes,distance,entry,exit,lane} from '../world/castPath'
import {book,detail,history} from './history'
import {arrangeRoom,arrangements,follows} from './arrangements'

test('complete plans have usable outlets, service lanes, chair approaches and matching estimates',()=>{
  const expected={
    aisle:[14,6,0],windows:[16,2,230],reading:[15,10,252.5],family:[18,8,360],
  }
  for(const name of Object.keys(arrangements) as (keyof typeof expected)[]){
    const g=createGame()
    const floor=arrangements[name]
    const p=arrangeRoom(currentPlan(g.decor),floor)
    const [capacity,powered,price]=expected[name]
    assert.ok(validPlan(p)&&follows(p,floor))
    assert.deepEqual(arrangeRoom(p,floor),p)
    const start=g.money
    assert.equal(renovationQuote(g,p).total,price)
    assert.equal(renovate(g,p),null)
    assert.equal(g.money,start-price)
    assert.ok(validateGame(g))
    assert.equal(seats(g),capacity)
    assert.equal(floorNotes(g.decor).powered,powered)
    assert.equal(p.layout[10],null)
    const fixtures=seating(p.layout,p.pieces)
    const room=new FloorRoutes(p.layout,p.pieces)
    assert.equal(fixtures.flatMap(f=>f.seats).length,capacity)
    for(let i=0;i<8;i++)assert.ok(room.clear(lane(i)))
    for(const seat of fixtures.flatMap(f=>f.seats)){
      const beside=room.beside(seat)
      assert.ok(distance(seat,beside)<.96&&room.clear(beside))
      for(const from of [entry,lane(0)])assert.deepEqual(room.route(from,beside).at(-1),beside)
      assert.deepEqual(room.route(beside,exit).at(-1),exit)
    }
    if(name==='windows'){
      const middle=fixtures.find(f=>f.slot===7)!
      assert.ok(benchSpan(middle,fixtures).width>2.1)
    }
    if(name==='family'){
      const ids=assignSeats(g,4,'chat','groupTable')
      assert.equal(ids.length,4)
      assert.equal(new Set(ids.map(id=>id.split('-')[0])).size,1)
    }
  }
})

test('a plan retains each available bespoke piece only once, keeps room finishes and undoes as one edit',()=>{
  const g=createGame()
  g.day=3
  const p=currentPlan(g.decor)
  p.design.tile='#88aacc'
  const a=detail(p,6,{turns:3,corner:99,trim:'#acbbda'})
  const b=detail(a,9,{turns:2,bend:15})
  assert.equal(renovate(g,b),null)
  const installed=currentPlan(g.decor)
  const draft=arrangeRoom(installed,arrangements.windows)
  assert.equal(draft.design.tile,'#88aacc')
  assert.deepEqual(draft.pieces[9],{turns:1,bend:15})
  assert.deepEqual(draft.pieces[0],{turns:0,corner:99,trim:'#acbbda'})
  assert.equal(draft.pieces.filter(p=>p?.corner===99).length,1)
  assert.equal(renovationQuote(g,draft).total,230)
  const state=history(book(installed),{edit:draft,time:81})
  assert.deepEqual(history(state,'undo').present,installed)
  assert.deepEqual(history(history(state,'undo'),'redo').present,draft)
  assert.deepEqual(currentPlan(g.decor),installed)
  assert.deepEqual(arrangeRoom(draft,arrangements.windows),draft)
})
