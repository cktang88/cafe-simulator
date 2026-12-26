import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { createGame } from '../sim'
import { ovenGoods } from './backGoods'

test('parchment, crumbs and uneven browning stay with their slots as a tray slides and sells down',()=>{
  const product=createGame().products.find(p=>p.id==='cookie')!
  const root=new T.Group()
  const rack=ovenGoods(root)
  const draw=(id:string)=>root.getObjectByName('back · '+id) as T.InstancedMesh
  const show=(count:number,z:number)=>rack.update(()=>{
    if(count)rack.paper([0,0,z],0,4,1,true)
    for(let j=0;j<count;j++)rack.place(product,[(j-1)*.19,0,z],0,1,1,true,j+8)
  })
  show(3,0)
  assert.equal(draw('liner').count,1)
  assert.equal(draw('crumbs').count,3)
  const cookies=draw('cookie')
  const tints=()=>Array.from(cookies.instanceColor!.array.slice(0,cookies.count*3))
  const before=tints()
  assert.notDeepEqual(before.slice(0,3),before.slice(3,6))
  show(2,.155)
  assert.deepEqual(tints(),before.slice(0,6))
  assert.equal(draw('crumbs').count,2)
  for(const id of ['crumbs','liner','cookie']) {
    const pose=new T.Matrix4()
    draw(id).getMatrixAt(0,pose)
    assert.ok(Math.abs(pose.elements[14]-.155)<.00001)
  }
  show(0,0)
  for(const m of root.children)assert.equal(m.visible,false)
})
