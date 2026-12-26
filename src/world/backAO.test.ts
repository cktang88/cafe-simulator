import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {AO_MAGIC,applyAOBytes,staticMeshes} from './backAO'

test('baked AO preserves vertex colors and separates repeated geometry', () => {
  const group=new T.Group()
  const plane=new T.PlaneGeometry()
  plane.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(12).fill(.75),3))
  const a=new T.Mesh(plane,new T.MeshStandardMaterial())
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
  assert.notEqual(a.geometry,b.geometry)
  assert.notEqual(a.geometry,moving.geometry)
  assert.equal(a.geometry.attributes.color.getX(0),.75)
  assert.equal(b.geometry.attributes.color.getX(0),.25)
  assert.equal(applyAOBytes(group,sample),true)
  assert.equal(b.geometry.attributes.color.getX(0),.25)
})
