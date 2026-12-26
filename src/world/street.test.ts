import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {dispose, mat} from './build'
import {StreetMesh} from './streetMesh'

test('façade frames turn around the corner and retain exterior normals',()=>{
  const b = new StreetMesh(2), g = new T.Group()
  b.frame(16,-5,-Math.PI/2)
  b.face(0xfff2cb,0,2,0,6.4,4)
  const mesh = b.draw(g,'wall',mat(0xffffff))
  const box = new T.Box3().setFromObject(mesh,true)
  assert.ok(Math.abs(box.min.z+8.2)<1e-5)
  assert.ok(Math.abs(box.max.x-16)<1e-5)
  assert.equal(mesh.geometry.getAttribute('normal').getX(0),-1)
  assert.equal(mesh.geometry.getAttribute('uv').getY(2),2)
  assert.equal(mesh.castShadow,false)
  assert.equal(mesh.userData.noBake,true)
  dispose(g)
})
