import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3} from 'three'
import {automaticDoor} from './doorMotion'

test('both leaves open away from the window seats, clear a group and wait to close',()=>{
  for(const side of [-1,1]){
    const leaf=new Group(),door=automaticDoor(leaf,side)
    const tick=(approach:boolean,occupied:boolean)=>door.advance(.05,approach,occupied)
    assert(!tick(false,true),'a bystander on the far side opened the door')
    let last=0
    for(let i=0;i<17;i++){
      tick(true,false)
      const leading=new Vector3(-side*.906,0,0).applyEuler(leaf.rotation)
      assert(leading.z<last)
      last=leading.z
    }
    assert(last<-.905)
    const open=leaf.rotation.y
    for(let i=0;i<70;i++)assert(!tick(false,true))
    for(let i=0;i<15;i++)assert(!tick(false,false))
    assert.equal(leaf.rotation.y,open)
    for(let i=0;i<15;i++)tick(false,false)
    assert(Math.abs(leaf.rotation.y)<Math.abs(open)&&Math.abs(leaf.rotation.y)>0)
    const closing=leaf.rotation.y
    tick(false,true)
    assert(Math.abs(leaf.rotation.y)>Math.abs(closing),'obstruction must reverse the closer')
    for(let i=0;i<54;i++)tick(false,false)
    assert.equal(leaf.rotation.y,0)
  }
})
