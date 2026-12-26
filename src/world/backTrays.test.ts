import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { createGame, openDay } from '../sim'
import { loadOven, pullTray } from '../sim/oven'
import { bakeryRack, ovens } from './backAppliances'
import { Shop } from './backKit'
import { trayMotion } from './backTrays'

test('door opens, sheet extends, dough rises and the sold pieces disappear individually from the rack',()=>{
  const g=createGame()
  const b=new Shop('kitchen')
  const trays=trayMotion(b,g)
  bakeryRack(b,trays)
  ovens(b,g,trays)
  const root=b.finish()
  const chamber=(root.getObjectByName('kitchen · smoke') as T.Mesh).geometry.attributes.position
  const closed=chamber.array.slice()
  const pastry=root.getObjectByName('back · muffin') as T.InstancedMesh
  const quantity=()=>pastry.count
  const pose=()=>{
    const transform=new T.Matrix4()
    pastry.getMatrixAt(0,transform)
    return {x:transform.elements[12],height:transform.elements[5]}
  }
  assert.equal(openDay(g),null)
  assert.equal(quantity(),0)
  root.userData.backFocus={bay:'oven',item:'muffin',load:1}
  assert.ok(root.userData.syncBack())
  assert.notDeepEqual(chamber.array,closed)
  assert.equal(quantity(),6)
  const staged=pose()
  root.userData.backFocus.drag=.5
  assert.ok(root.userData.syncBack())
  assert.ok(Math.abs(pose().x-staged.x-.389/2)<.00001)
  assert.equal(g.batches.length,0)
  assert.equal(loadOven(g,'muffin',1,0),null)
  const batch=g.batches[0]
  root.userData.backFocus={bay:'oven'}
  assert.ok(root.userData.syncBack())
  assert.deepEqual(chamber.array,closed)
  assert.ok(pose().x > staged.x+.38)
  assert.equal(root.userData.syncBack(),false)
  g.time=batch.readyAt
  root.userData.backFocus={bay:'oven',pull:batch}
  assert.ok(root.userData.syncBack())
  assert.ok(pose().height>staged.height)
  assert.equal(pose().x,staged.x)
  assert.equal(pullTray(g,batch),null)
  root.userData.backFocus={bay:'rack',item:'muffin'}
  assert.ok(root.userData.syncBack())
  assert.equal(quantity(),6)
  assert.ok(pose().x < -1.45)
  const product=g.products.find(p=>p.id==='muffin')!
  product.stock--
  assert.ok(root.userData.syncBack())
  assert.equal(quantity(),5)
  product.stock=0
  assert.ok(root.userData.syncBack())
  assert.equal(quantity(),0)
  assert.equal(pastry.visible,false)
})
