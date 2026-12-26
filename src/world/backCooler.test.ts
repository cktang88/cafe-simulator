import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { buyStock, createGame } from '../sim'
import { coldRoom } from './backCooler'
import { Shop } from './backKit'

test('the selected refrigerator door opens and emptied containers replenish without a rebuild',()=>{
  const b=new Shop('stock')
  const g=createGame()
  coldRoom(b,g)
  const root=b.finish()
  const mesh=(name:string)=>root.getObjectByName('stock · '+name) as T.Mesh
  const glass=mesh('glass').geometry.attributes.position
  const closed=glass.array.slice()
  const bottles=mesh('milk').geometry.index!
  const pictured=bottles.array.slice()
  const eggs=mesh('eggs') as T.InstancedMesh
  const butter=mesh('butter') as T.InstancedMesh
  assert.equal(eggs.count,12)
  assert.equal(butter.count,4)
  assert.equal(root.userData.syncBack(),false)
  root.userData.backFocus={bay:'dairy',item:'milk'}
  assert.ok(root.userData.syncBack())
  const left=glass.array.slice()
  assert.ok(left.some((v,i)=>v<closed[i]-.65))
  root.userData.backFocus={bay:'produce',item:'berries'}
  assert.ok(root.userData.syncBack())
  assert.notDeepEqual(glass.array,left)
  root.userData.backFocus=null
  for(const id of ['milk','egg','butter','berries','lemon'])Object.assign(g.inventory[id],{qty:0,lots:[]})
  assert.ok(root.userData.syncBack())
  assert.deepEqual(glass.array,closed)
  assert.notDeepEqual(bottles.array,pictured)
  assert.equal(eggs.visible,false)
  assert.equal(butter.visible,false)
  assert.equal(buyStock(g,'egg',2),null)
  assert.equal(buyStock(g,'butter',1),null)
  assert.equal(buyStock(g,'milk',3),null)
  assert.ok(root.userData.syncBack())
  assert.equal(eggs.count,24)
  assert.equal(butter.count,2)
  assert.deepEqual(bottles.array,pictured)
  assert.equal(root.userData.syncBack(),false)
})
