import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {lookAlongPass,pickupMark,pickupSide} from './orderView'

test('the pickup camera follows the selected person and waits for them to actually step aside',()=>{
  const actors=new T.Group()
  const person=(customer:string,member=0)=>{
    const actor=new T.Group()
    actor.userData={customer,member}
    actor.position.set(pickupMark.x,0,pickupMark.z)
    actors.add(actor)
    return actor
  }
  person('Cleo')
  person('Dana',1)
  assert(!pickupSide(actors,'Dana'))
  assert(pickupSide(actors,'Cleo'))
  const guest=person('Dana')
  guest.position.set(0,0,-.88)
  assert(!pickupSide(actors,'Dana'))
  guest.position.x=pickupMark.x*.25
  assert(!pickupSide(actors,'Dana'))
  guest.position.x=pickupMark.x*.75
  assert(pickupSide(actors,'Dana'))
  guest.position.x=pickupMark.x
  assert(pickupSide(actors,'Dana'))
  guest.position.z=-1.8
  assert(!pickupSide(actors,'Dana'))
})

test('look down the pickup queue for paid guests before and after the call',()=>{
  const actors=new T.Group(),p=new T.Group()
  actors.add(p)
  const order={customer:'Marco',status:'ready',paid:4.25} as const
  const making={...order,status:'making'} as const
  Object.assign(p.userData,{customer:'Marco',member:0,ready:true,activity:'waiting'})
  p.position.set(1.14,0,-2.113)
  assert.deepEqual(lookAlongPass(actors,order),{x:1.14,z:-2.113})
  assert.equal(lookAlongPass(actors,{...order,customer:'Andy'}),undefined)
  p.userData.ready=false
  assert.equal(lookAlongPass(actors,order),undefined)
  assert.deepEqual(lookAlongPass(actors,making),{x:1.14,z:-2.113})
  assert.equal(lookAlongPass(actors,{...making,paid:undefined}),undefined)
  p.userData.ready=true
  p.userData.activity='moving'
  assert.equal(lookAlongPass(actors,order),undefined)
  assert.equal(lookAlongPass(actors,making),undefined)
  p.userData.activity='waiting'
  p.position.set(.624,0,-.91)
  assert.equal(lookAlongPass(actors,order),undefined)
  assert.equal(lookAlongPass(actors,making),undefined)
})
