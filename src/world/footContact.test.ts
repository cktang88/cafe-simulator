import * as T from 'three'
import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {dispose} from './build'
import {footContact} from './footContact'

test('the body and both soles share one draw above the mat, boards and pavement',()=>{
  const root=new T.Group()
  root.position.set(2,.018,-4)
  root.rotation.y=1.25
  for(const side of ['L','R']){
    const ankle=new T.Bone(),toe=new T.Bone()
    ankle.name=side+'Foot'
    toe.name=side+'Toe0'
    ankle.position.set(side==='L'?.09:-.09,.10,.07)
    toe.position.set(0,-.1,.13)
    ankle.add(toe)
    root.add(ankle)
  }
  const place=footContact(root)!
  const mesh=root.getObjectByName('shoe contact') as T.Mesh
  assert.equal(mesh.geometry.index!.count,30)
  assert.equal(root.children.length,3)
  const pos=mesh.geometry.getAttribute('position'),profile=mesh.geometry.getAttribute('profile')
  for(const [ground,y,seated] of [[0,0,0],[-.015,-.015,0],[0,.276,1]]){
    root.position.y=y
    place(ground,seated)
    const gap=mesh.getWorldPosition(new T.Vector3()).y-ground
    assert(gap>.003 && gap<.005)
    assert(Math.abs((pos.getX(8)+pos.getX(10))*.5-.09)<1e-6)
    assert(Math.abs((pos.getZ(8)+pos.getZ(10))*.5-.20)<1e-6)
    if(!seated)assert(profile.getZ(8)>.68)
    if(seated)assert.equal(profile.getZ(8),0)
  }
  root.position.y=0
  root.getObjectByName('LFoot')!.position.y+=.16
  place(0,0)
  assert.equal(profile.getZ(4),0)
  assert.equal(profile.getZ(8),0)
  assert(profile.getZ(12)>.68 && profile.getZ(16)>.68)
  assert(profile.getZ(0)>.2)
  dispose(root)
})
