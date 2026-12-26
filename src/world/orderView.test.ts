import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {pickupMark,pickupSide} from './orderView'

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
