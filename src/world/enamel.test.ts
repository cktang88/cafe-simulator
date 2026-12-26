import * as T from 'three'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {enamel} from './enamel'
import {copper} from './barGeometry'
import {oak} from '../sim/design'
import {dispose} from './build'

test('each coffee machine keeps its own paint while sharing reflections and vertex lighting',()=>{
  const m=new T.MeshStandardMaterial({vertexColors:true})
  m.onBeforeCompile=()=>{}
  const g=new T.Group()
  const mesh=new T.Mesh(new T.BoxGeometry(),m)
  mesh.name='Espresso bar / copper'
  mesh.userData.shared=true
  g.add(mesh)
  enamel(g,oak)
  assert.notEqual(mesh.material,m)
  assert.equal(mesh.material.onBeforeCompile,m.onBeforeCompile)
  assert.equal(m.color.getHex(),0xffffff)
  const material=mesh.material
  enamel(g,{...oak,enamel:'#d8c9ad'})
  assert.equal(material,mesh.material)
  assert.equal(material.color.clone().multiply(new T.Color(copper)).getHex(),0xd8c9ad)
  let freed=false
  material.addEventListener('dispose',()=>freed=true)
  dispose(g)
  assert.equal(freed,true)
})
