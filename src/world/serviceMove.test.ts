import assert from 'node:assert/strict'
import {test} from 'node:test'
import {PerspectiveCamera,Vector3} from 'three'
import type {Lens} from './lens'
import {serviceMove} from './serviceMove'
import {watchService,type ServiceView} from './serviceView'

function fixture(w=1280,h=760){
  const camera=new PerspectiveCamera(54,w/h,.014,70)
  const rig={camera,config:{focus:{value:1},aperture:{value:1}}} as Lens
  const motion=serviceMove(rig)
  function set(view:ServiceView,time:number,move=true){
    motion.change(view,time,move,()=>watchService(rig,view,w,h))
    return {camera:camera.clone(),focus:rig.config.focus.value}
  }
  return {camera,rig,motion,set}
}

test('a small step between pastry trays keeps the same sight line and lands exactly on its work mark',()=>{
  for(const [w,h] of [[1280,760],[390,844],[667,375]]){
    const {camera,motion,rig,set}=fixture(w,h)
    const a=set('case',0)
    assert(!motion.advance(0,true))
    const b=set('far',100)
    let x=a.camera.position.x
    for(const ms of [100,125,150,175,200,225,260]){
      assert(motion.advance(ms,true))
      assert(camera.position.x>=x)
      assert(camera.position.x<=b.camera.position.x)
      assert(camera.position.y>=a.camera.position.y)
      assert(camera.position.y<=a.camera.position.y+.012)
      if(ms===100)assert.deepEqual(camera.position,a.camera.position)
      if(ms===150)assert(camera.position.x>x&&camera.position.x<b.camera.position.x)
      x=camera.position.x
    }
    assert(!motion.moving)
    assert(!motion.advance(310,true))
    assert.equal(rig.config.focus.value,b.focus)
    assert.deepEqual(camera.position,b.camera.position)
    assert(camera.quaternion.equals(b.camera.quaternion))
    assert.deepEqual(camera.projectionMatrix,b.camera.projectionMatrix)
  }
})

test('a turn across the aisle never swings through the register, even on an interrupted step',()=>{
  const {camera,motion,set}=fixture()
  set('payment',0)
  for(const [i,name] of (['case','middle','bench','groups','motor','espresso','groups'] as const).entries()){
    const t=(i+1)*100
    const goal=set(name,t)
    for(const phase of [0,24,52,80]){
      assert(motion.advance(t+phase,true))
      const distance=camera.position.distanceTo(goal.camera.position)
      if(i>=2)assert(distance<.09,'camera crossed the aisle '+name+' '+distance)
      assert(camera.quaternion.angleTo(goal.camera.quaternion)<.44)
      assert(camera.projectionMatrix.elements.every(Number.isFinite))
      const forward=new Vector3(0,0,-1).applyQuaternion(camera.quaternion)
      assert(Math.abs(forward.y)<.75)
    }
  }
  assert(motion.advance(1100,true))
  assert(!motion.moving)
})

test('only moving operator shots interpolate and a pause or resize restores the exact camera',()=>{
  const {camera,motion,set,rig}=fixture()
  set('till',0)
  set('espresso',110)
  assert(!motion.moving)
  set('groups',220,false)
  assert(!motion.moving)
  const paused=set('bench',330)
  assert(motion.advance(351,true))
  assert.notDeepEqual(camera.position,paused.camera.position)
  assert(motion.advance(366,false))
  assert.deepEqual(camera.position,paused.camera.position)
  assert.deepEqual(camera.view,paused.camera.view)
  assert.deepEqual(camera.projectionMatrix,paused.camera.projectionMatrix)
  assert.equal(rig.config.focus.value,paused.focus)
  set('groups',440)
  assert(motion.advance(447,true))
  motion.reset()
  const resized=set('groups',450)
  assert(!motion.advance(455,true))
  assert.deepEqual(camera.position,resized.camera.position)
  set('motor',660)
  assert(motion.moving)
  motion.change('',671,false,()=>camera.position.set(1,2,3))
  assert(!motion.advance(700,true))
  assert.deepEqual(camera.position.toArray(),[1,2,3])
})
