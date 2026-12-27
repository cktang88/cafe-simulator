import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {createGame} from '../sim'
import {serviceEquipment} from '../sim/equipment'
import {makeBar,makeTea} from './bar'
import {barWear,serviceBand} from './barWear'
import {barLayout} from './barLayout'

function paint(station:T.Group,key:string){
  return (station.getObjectByName(station.name+' / '+key) as T.Mesh).material as T.Material
}
function compile(paint:T.Material){
  const {vertexShader,fragmentShader}=T.ShaderLib.standard
  const shader={uniforms:{} as Record<string,T.IUniform>,vertexShader,fragmentShader}
  Reflect.apply(paint.onBeforeCompile,paint,[shader,{}])
  assert.match(shader.vertexShader,/vEquipmentPoint=position/)
  assert.match(shader.fragmentShader,/serviceState.x/)
  return shader.uniforms
}

test('service threshold and overnight warning follow actual condition',()=>{
  assert.deepEqual([100,92,91.9,75,74.9,50,49.99,35.1,35,0].map(serviceBand),[0,0,1,1,2,2,3,3,4,4])
})

test('service clears deposits and lamp in place without touching another station or its shared template',()=>{
  const g=createGame()
  for(const level of [0,1,2])for(const id of ['espresso','prep'] as const){
    const tea=id==='prep'
    const template=(tea?makeTea:makeBar)(level)
    const here=template.clone(),other=template.clone()
    const equipment=g.equipment[id]
    equipment.condition=74.6
    const update=barWear(here,equipment.condition)
    assert.notEqual(paint(here,'steel'),paint(template,'steel'))
    assert.equal(paint(other,'steel'),paint(template,'steel'))
    const steel=compile(paint(here,'steel'))
    const lamp=compile(paint(here,'light'))
    assert.equal(steel.serviceState.value,lamp.serviceState.value)
    const {offset,groups}=barLayout(level)
    assert.deepEqual(steel.serviceState.value.toArray(),[.5,offset*.001,-groups[0]*.001,+tea])
    const marks=steel.servicePattern.value as T.DataTexture
    assert(marks.image.data!.some(p=>p>0&&p<255))
    assert(!update(50))
    equipment.condition=43
    assert(update(equipment.condition))
    assert.equal(lamp.serviceState.value.x,.75)
    assert.equal(serviceEquipment(g,id),null)
    assert(update(equipment.condition))
    assert.equal(lamp.serviceState.value.x,0)
    assert(!update(100))
  }
})
