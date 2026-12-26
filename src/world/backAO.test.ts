import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {AO_MAGIC,RGB_MAGIC,applyAOBytes,staticMeshes} from './backAO'

test('baked AO preserves vertex colors and separates repeated geometry', () => {
  const group=new T.Group()
  const plane=new T.PlaneGeometry()
  plane.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(12).fill(.75),3))
  const a=new T.Mesh(plane,new T.MeshStandardMaterial())
  a.material.onBeforeCompile=shader=>{shader.fragmentShader+='\n// custom metal'}
  a.material.customProgramCacheKey=()=> 'counter metal'
  const b=a.clone()
  group.add(a,b,new T.Mesh(plane,new T.MeshStandardMaterial({transparent:true})))
  const sign=new T.Mesh(plane,new T.MeshBasicMaterial())
  const moving=a.clone()
  moving.userData.noBake=true
  group.add(sign,moving)
  assert.deepEqual(staticMeshes(group),[a,b])

  const sample=new ArrayBuffer(4*4+8)
  const meta=new Uint32Array(sample,0,4)
  meta.set([AO_MAGIC,2,3,4])
  assert.equal(applyAOBytes(group,sample),false)
  assert.equal(applyAOBytes(group,sample.slice(0,4)),false)
  meta[2]=4
  new Uint8Array(sample,16).set([255,255,255,255,85,85,85,85])
  assert.equal(applyAOBytes(group,sample),true)
  assert.equal(a.material.vertexColors,true)
  assert.equal(a.material,b.material)
  assert.equal(moving.material.vertexColors,false)
  assert.equal(a.material.onBeforeCompile,moving.material.onBeforeCompile)
  assert.equal(a.material.customProgramCacheKey(),'counter metal')
  assert.notEqual(a.geometry,b.geometry)
  assert.notEqual(a.geometry,moving.geometry)
  assert.equal(a.geometry.attributes.color.getX(0),.75)
  assert.equal(b.geometry.attributes.color.getX(0),.25)
  assert.equal(applyAOBytes(group,sample),true)
  assert.equal(b.geometry.attributes.color.getX(0),.25)
})

test('a late bake still reaches pre-existing instances of colored station templates',()=>{
  const template=new T.Mesh(new T.PlaneGeometry(),new T.MeshStandardMaterial({vertexColors:true}))
  const copy=template.clone()
  const sample=new ArrayBuffer(16)
  new Uint32Array(sample,0,3).set([AO_MAGIC,1,4])
  new Uint8Array(sample,12).fill(85)
  assert.ok(applyAOBytes(template,sample))
  assert.equal(copy.material,template.material)
  assert.equal(copy.geometry,template.geometry)
  assert.ok(Math.abs(copy.geometry.getAttribute('color').getX(0)-1/3)<1e-5)
})

test('RGB bakes can warm and brighten, truncated payloads leave geometry untouched',()=>{
  const panel=new T.Mesh(new T.PlaneGeometry(),new T.MeshStandardMaterial())
  const sample=new ArrayBuffer(12+12)
  new Uint32Array(sample,0,3).set([RGB_MAGIC,1,4])
  new Uint8Array(sample,12).set([192,128,64,128,128,128,128,128,128,128,128,128])
  assert.equal(applyAOBytes(panel,sample.slice(0,-1)),false)
  assert.equal(panel.geometry.hasAttribute('color'),false)
  assert.equal(applyAOBytes(panel,sample),true)
  const tint=panel.geometry.attributes.color
  assert.deepEqual([tint.getX(0),tint.getY(0),tint.getZ(0)],[1.5,1,.5])
  assert.equal(tint.getY(1),1)
})
