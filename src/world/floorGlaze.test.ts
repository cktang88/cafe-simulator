import * as T from 'three'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {oak,type InteriorDesign} from '../sim/design'
import {floorGlaze} from './floorGlaze'
import {luminousCenters} from './pendantPlan'
import {applyAOBytes,AO_MAGIC} from './backAO'

function parameters(m:T.MeshStandardMaterial){
  const shader={uniforms:{} as Record<string,{value:any}>,fragmentShader:'#include <opaque_fragment>'}
  m.onBeforeCompile(shader as unknown as Parameters<typeof m.onBeforeCompile>[0],{} as T.WebGLRenderer)
  assert.ok(shader.fragmentShader.includes('float floorDaylight(')&&shader.fragmentShader.includes('floorDaylight(floorAt'))
  return shader.uniforms
}
test('a baked floor and a revarnished top share the actual window and ceiling plan',()=>{
  const house:InteriorDesign={...oak,shade:'cone',drop:1140,brightness:63,dressing:'linen',privacy:730,mullions:'grid'}
  const floor=floorGlaze(new T.MeshStandardMaterial(),house)
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),floor)
  const buffer=new ArrayBuffer(16)
  new Uint32Array(buffer).set([AO_MAGIC,1,4,0xffffffff])
  assert.ok(applyAOBytes(mesh,buffer))
  assert.notEqual(mesh.material,floor)
  const table=floorGlaze(new T.MeshStandardMaterial(),house,{...oak,shade:'globe',bulb:4800})
  const a=parameters(mesh.material),b=parameters(table)
  const plan=luminousCenters(house).map(({x,y,z,radius})=>new T.Vector4(x,y,z,radius))
  assert.deepEqual(a.uOpal.value,plan)
  assert.deepEqual(b.uOpal.value,plan)
  assert.deepEqual(a.uBulb.value,b.uBulb.value)
  assert.ok(a.uFloorGlaze.value>b.uFloorGlaze.value&&b.uFloorGlaze.value>0)
  assert.deepEqual(a.uFloorWindow.value.toArray(),[house.windowArc/100,7,.57,.73])
  for(const m of [mesh.material,table]){
    const u=parameters(m)
    assert.deepEqual(m.userData.wax,[...u.uFloorWindow.value.toArray(),u.uFloorGlaze.value])
  }
})
test('wood, tile and concrete reflect more light as the owner increases the polish',()=>{
  for(const floor of ['planks','parquet','checker','concrete'] as const){
    const levels=(['matte','satin','polished'] as const).map(sheen=>{
      const m=floorGlaze(new T.MeshStandardMaterial(),{...oak,floor,sheen})
      return parameters(m).uFloorGlaze.value
    })
    assert.ok(levels[0]<levels[1]&&levels[1]<levels[2])
  }
})

