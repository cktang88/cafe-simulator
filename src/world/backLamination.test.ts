import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGame } from '../sim'
import { lamination } from './backLamination'
import { Dough } from './pastryKit'

for(const base of ['croissant','bun']){
  test(base+' curls from the wide end and returns exactly to its cut shape',()=>{
    const recipe=createGame().products.find(p=>p.id===base)!
    const k=new Dough(recipe,false,true)
    const {roll,tracks}=lamination(k,base==='bun')
    const face=tracks[0].geometry
    const resting=face.attributes.position.array.slice()
    const height=()=>{
      face.computeBoundingBox()
      return face.boundingBox!.max.y
    }
    assert.ok(height()<6.9)
    roll(.44)
    assert.ok(height()>20)
    assert.ok(face.attributes.position.getY(7)>7)
    assert.ok(face.attributes.position.getY(face.attributes.position.count-1)<7)
    roll(1)
    assert.ok(height()>30)
    for(const {geometry:g} of tracks) {
      assert.ok(g.attributes.normal.array.every(Number.isFinite))
      g.computeBoundingBox()
      assert.ok(g.boundingBox!.min.y>=0)
      assert.ok(g.boundingBox!.max.z-g.boundingBox!.min.z<(base==='bun'?66:49))
    }
    if(base==='bun'){
      const cut=tracks[4].geometry
      const across=cut.boundingBox!.max.x-cut.boundingBox!.min.x
      const depth=cut.boundingBox!.max.y-cut.boundingBox!.min.y
      assert.ok(across>49&&depth<11,'a cinnamon spiral faces the baker')
    }
    roll(0)
    assert.deepEqual(face.attributes.position.array,resting)
  })
}
