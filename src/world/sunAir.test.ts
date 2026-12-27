import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {sunlightInAir} from './sunAir'

test('scattered sunlight can only use a current comparison map in a lit room',()=>{
  const air=sunlightInAir()
  const sun=new T.DirectionalLight(0xffdfa0,12.7)
  sun.position.set(0,4,-4)
  sun.target.position.set(0,1,0)
  assert.equal(air.update(952,680),false)
  assert.equal(air.update(952,680,sun),false)
  const depth=new T.DepthTexture(3,3)
  sun.shadow.map=new T.WebGLRenderTarget(3,3,{depthTexture:depth})
  assert.equal(air.update(952,680,sun),false)
  depth.compareFunction=T.LessEqualCompare
  assert.equal(air.update(952,680,sun),true)
  assert.equal(air.uniforms.airShadows.value,depth)
  assert(air.uniforms.sunRay.value.distanceTo(new T.Vector3(0,.6,-.8))<1e-5)
  const light=air.uniforms.sunScatter.value
  assert(light.r>light.g && light.g>light.b)
  assert.equal(air.target.width,238)
  assert.equal(air.target.height,170)
  assert.equal(air.update(1133,723,sun),true)
  assert.equal(air.target.width,284)
  assert.equal(air.target.height,181)
  sun.intensity=0
  assert.equal(air.update(1133,723,sun),false)
  assert.equal(air.uniforms.airShadows.value,null)
  assert.equal(light.r,0)
  sun.shadow.map.dispose()
  air.target.dispose()
})
