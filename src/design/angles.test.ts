import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,validateGame} from '../sim'
import {currentPlan,renovate,renovationQuote,validPlan} from '../sim/renovation'
import {hasFinish} from '../sim/design'
import {seating,symbolAngle,fineAngle,fixtureYaw} from '../world/seating'
import {FloorRoutes,entry,exit,lane,distance} from '../world/castPath'
import {arrange,detail,finishFor,repeatFinish,replaceScheme} from './history'
import {arrangeRoom,arrangements,follows} from './arrangements'
import {readDrawing,writeDrawing} from './patternBook'
import {fresh,decodeSave} from '../state'

test('fine rotation is free, saved, and independent from buying or copying finishes',()=>{
  const save=fresh(572)
  const g=save.game
  const p=currentPlan(g.decor)
  const prior=createGame(572).decor.layout
  assert.deepEqual([...p.layout].sort(),[...prior].sort())
  assert.equal(p.pieces[6]?.turns,1)
  const adjusted=detail(detail(p,6,{angle:0}),7,{turns:1,angle:-23})
  assert.equal(renovationQuote(g,adjusted).total,0)
  assert.ok(!hasFinish(adjusted.pieces[6])&&!hasFinish(adjusted.pieces[7]))
  assert.equal(repeatFinish(adjusted,7).count,0)
  assert.equal(renovate(g,adjusted),null)
  assert.equal(validateGame(g),true)
  assert.deepEqual(decodeSave(JSON.stringify(save)),save)
  assert.deepEqual(readDrawing(writeDrawing({title:'Corner room',plan:adjusted}))?.plan,adjusted)
  assert.deepEqual(arrange(adjusted,7,0).pieces[0],{turns:1,angle:-23})
  const custom=detail(adjusted,7,{trim:'#dd7722'})
  assert.ok(hasFinish(custom.pieces[7]))
  assert.deepEqual(finishFor(custom,7),{...p.design,trim:'#dd7722'})
  const copies=repeatFinish(custom,7)
  assert.equal(copies.count,3)
  assert.equal(copies.plan.pieces[6]?.angle,0)
  assert.equal(copies.plan.pieces[9]?.angle,p.pieces[9]?.angle)
  assert.equal(renovationQuote({...g,day:3},copies.plan).total,32)
  assert.deepEqual(detail(custom,7,'reset'),adjusted)
  assert.deepEqual(replaceScheme(copies.plan,adjusted.design,true),adjusted)
  const preset=arrangeRoom(copies.plan,arrangements.windows)
  assert.equal(follows(preset,arrangements.windows),true)
  assert.equal(follows(detail(preset,9,{angle:17}),arrangements.windows),false)
  assert.equal(preset.pieces[9]?.angle,undefined)
  assert.equal(finishFor(preset,9).trim,'#dd7722')
  assert.equal(validPlan(detail(p,3,{angle:9})),false)
  const communal=arrange(p,7,'communal')
  assert.equal(validPlan(detail(communal,7,{angle:15})),true)
  assert.equal(validPlan(detail(communal,7,{angle:16})),false)
  for(const angle of [-46,45.5,46,Number.NaN,Infinity,'5',null]){
    assert.equal(validPlan(detail(p,7,{angle:angle as number})),false)
  }
})

test('old drawings keep exact headings, new drawings can square any table to the room',()=>{
  const p=currentPlan(createGame().decor)
  for(const slot of [6,7]){
    const initial=slot===6?-.24:.18
    const angle=fineAngle('bistro',slot)
    assert.equal(fixtureYaw('bistro',slot),initial)
    assert.equal(angle,Math.round(-initial*180/Math.PI))
    const plan=detail(p,slot,{angle:0})
    assert.equal(seating(plan.layout,plan.pieces).find(f=>f.slot===slot)?.yaw,0)
    assert.deepEqual(detail(plan,slot,{angle:undefined}),p)
  }
})

test('fine angles keep the queue, door and seats accessible in fully occupied layouts',()=>{
  for(const item of ['bistro','stool','communal']){
    const layout=Array(12).fill(item)
    const angles=item==='communal'?[-15,-10,-5,0,5,10,15]:[-45,-30,-15,0,15,30,45]
    for(const angle of angles)for(let rotation=0;rotation<4;rotation++){
      const pieces=layout.map((_,i)=>({angle:i%3?angle:-angle,turns:(rotation+i)%4}))
      const room=new FloorRoutes(layout,pieces)
      const context=item+' '+angle+' '+rotation
      for(let i=0;i<8;i++)assert.ok(room.clear(lane(i)),context+' lane '+i)
      for(const f of seating(layout,pieces)){
        const {turns,angle:deg}=pieces[f.slot]
        if(item!=='stool'){
          const radians=symbolAngle(item,f.slot,turns,deg)*Math.PI/180
          const [a,b]=f.seats
          assert.ok(Math.abs(Math.cos(radians)*(b.z-a.z)-Math.sin(radians)*(b.x-a.x))<1e-5)
        }
        for(const s of f.seats){
          const side=room.beside(s)
          assert.ok(distance(s,side)<.96&&room.clear(side),context+' seat '+s.id)
          assert.deepEqual(room.route(entry,side).at(-1),side,context+' approach '+s.id)
          assert.deepEqual(room.route(side,exit).at(-1),exit,context+' exit '+s.id)
        }
      }
    }
  }
})

