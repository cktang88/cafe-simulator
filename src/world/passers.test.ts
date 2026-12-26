import * as T from 'three'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,openDay} from '../sim'
import {passers} from './passers'

function scene(quality=true){
  const camera=new T.PerspectiveCamera(55,1.5,.014,70)
  camera.position.set(-2.54,1.62,-6.1)
  camera.lookAt(-2.6,1.45,-17)
  const actors=new T.Group()
  const g=createGame(47)
  let loads=0,releases=0,steps=0
  const outside=passers({camera,quality,actors,software:true},g,async(id,rain)=>{
    loads++
    const root=new T.Group()
    root.name=String(id);root.userData.rain=rain
    return {root,step(){steps++},dispose(){root.removeFromParent();releases++}}
  })
  return {g,outside,camera,actors,counts:()=>({loads,releases,steps})}
}

test('shop planning, back walls and reduced motion never schedule outside rigs',()=>{
  for(const quality of [false,true]){
    const {camera,g,outside,counts}=scene(quality)
    outside.animate(.2)
    openDay(g)
    if(quality)camera.lookAt(-2.54,1.6,0)
    for(let i=0;i<20;i++)outside.animate(.2)
    assert.deepEqual(counts(),{loads:0,releases:0,steps:0})
    outside.dispose()
  }
})

test('only visible rigs advance, including a late arrival during pause and a new day',async()=>{
  const {g,camera,actors,outside,counts}=scene()
  openDay(g)
  g.weather='Rain'
  assert.equal(outside.animate(.2),false)
  await Promise.resolve()
  assert.ok(outside.animate(.1,false))
  const root=actors.children[0]
  assert.equal(root.visible,true)
  assert.equal(root.userData.rain,true)
  const start=root.position.clone()
  for(let i=0;i<53;i++)assert.equal(outside.animate(.16,false),false)
  assert.deepEqual(counts(),{loads:1,releases:0,steps:1})
  assert.equal(root.position.distanceTo(start),0)
  assert.ok(outside.animate(.25))
  assert.ok(root.position.distanceTo(start)>.27)
  camera.lookAt(-2.54,1.6,0)
  assert.ok(outside.animate(0,false,1,true))
  assert.equal(root.visible,false)
  for(let i=0;i<25;i++)outside.animate(.19)
  assert.equal(counts().steps,2)
  camera.lookAt(-2.6,1.45,-17)
  assert.ok(outside.animate(0,false,1,true))
  assert.ok(root.position.distanceTo(start)>6)
  g.phase='report'
  assert.ok(outside.animate(.12))
  assert.equal(root.visible,false)
  g.day++
  outside.animate(0)
  assert.equal(counts().releases,1)
  outside.dispose()
})

test('disposing a room releases a pending pedestrian before they enter the new scene',async()=>{
  const {g,outside,counts,actors}=scene()
  openDay(g)
  outside.animate(.21)
  outside.dispose()
  await Promise.resolve()
  assert.equal(actors.children.length,0)
  assert.deepEqual(counts(),{loads:1,releases:1,steps:0})
})

test('pedestrians and vehicles use one outdoor clock and disappear at closing',async()=>{
  for(const quality of [false,true]){
    const {g,camera,actors,outside}=scene(quality)
    openDay(g)
    g.weather='Sunny'
    camera.position.set(4.31,1.56,-4.51)
    camera.lookAt(12.63,1.08,-5.81)
    for(let i=0;i<40;i++)outside.animate(.2)
    await Promise.resolve()
    outside.animate(0,false,1,true)
    const car=actors.getObjectByName('passing car')
    assert.equal(!!car?.visible,quality)
    if(car){
      const pose=car.position.clone()
      for(let i=0;i<20;i++)assert.equal(outside.animate(.25,false),false)
      assert.deepEqual(car.position,pose)
      g.phase='report'
      assert.ok(outside.animate(.12))
      assert.equal(car.visible,false)
      assert.ok(actors.children.every(o=>!o.visible))
    }
    outside.dispose()
    assert.equal(actors.children.length,0)
  }
})

