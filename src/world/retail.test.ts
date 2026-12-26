import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from 'three'
import {createGame,editProduct} from '../sim'
import {oak} from '../sim/design'
import {dispose,mat} from './build'
import type {Palette} from './interior'
import {retail} from './retail'

function materials(){
  return {
    brass:mat(oak.metal),wood:mat(oak.wood),trim:mat(oak.trim),panels:mat(oak.panels),
    iron:mat(oak.iron),ceramic:mat(oak.ceramic),leaf:mat(0x466631),design:{...oak},
  } as Palette
}
function instances(root:T.Group,id:string){
  const g=root.getObjectByName('retail-item:'+id)
  if(!g)return 0
  const meshes=g.children as T.InstancedMesh[]
  const total=meshes[0].count
  assert.ok(meshes.every(m=>m.count===total))
  assert.equal(g.visible,total>0)
  return total
}

test('the case updates all pastry material layers together and only redraws when visible stock changes',async t=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)},Path2D})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document');Reflect.deleteProperty(globalThis,'Path2D')})
  const g=createGame()
  const p=g.products.find(o=>o.id==='cookie')!
  const m=materials()
  m.design.retail='none'
  const {root,sync}=await retail(m,g)
  t.after(()=>dispose(root))
  assert.equal(instances(root,'cookie'),6)
  assert.equal(instances(root,'croissant'),6)
  assert.equal(sync(),false)
  p.stock=1
  assert.equal(sync(),true)
  assert.equal(instances(root,'cookie'),1)
  assert.equal(sync(),false)
  p.stock=0
  assert.equal(sync(),true)
  assert.equal(instances(root,'cookie'),0)
  p.stock=2
  assert.equal(sync(),true)
  assert.equal(instances(root,'cookie'),2)
  assert.equal(editProduct(g,p.id,{enabled:false}),null)
  assert.equal(sync(),true)
  assert.equal(instances(root,'cookie'),0)
  assert.equal(instances(root,'mug'),0)
})
