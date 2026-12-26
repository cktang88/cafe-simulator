import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as T from 'three'
import { createGame } from '../sim'
import { collections, oak } from '../sim/design'
import { makeKitchen, makeStock } from './back'
import { applyAOBytes } from './backAO'
import { backLamp, dressPendants } from './backPendant'
import { benchFinish } from './backDesign'

const mesh=(room:T.Group,kind:string)=>room.getObjectByName(room.name+' · '+kind) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>

for(const [room,build] of Object.entries({kitchen:makeKitchen,stock:makeStock})){
  test(room+' shares studio paint, fittings and foliage without breaking the lighting file',()=>{
    const game=createGame()
    const bytes=readFileSync(new URL('../../public/back/'+room+'.ao',import.meta.url))
    const base=build(game)
    const dark={...collections.archive.design,foliage:'none' as const,rug:'none' as const}
    game.decor.design=dark
    const second=build(game)
    assert.ok(applyAOBytes(second,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)))
    assert.deepEqual(base.userData.colliders,second.userData.colliders)
    const lamp=backLamp(room,dark)
    const settings=[...lamp.tint.clone().multiplyScalar(lamp.intensity).toArray(),lamp.centre,lamp.radius]
    for(const key of ['glass','glow','brass','chrome','steel']){
      assert.deepEqual(mesh(second,key).material.userData.fixture,settings)
    }
    const color=(group:T.Group,key:string)=>mesh(group,key).material.color.getHex()
    for(const key of ['wood','iron','brass'])assert.notEqual(color(base,key),color(second,key))
    for(const key of ['chrome','steel','glass','crumb','paper'])assert.equal(color(base,key),color(second,key))
    assert.ok(mesh(base,'leaf').geometry.index!.array.some(v=>v>0))
    const liveLeaves=(r:T.Group)=>{
      const indices=mesh(r,'leaf').geometry.index!.array
      let count=0
      for(let i=0;i<indices.length;i+=3)if(indices[i]!==indices[i+1])count++
      return count
    }
    if(room==='stock'){
      // Vegetables in refrigeration share the leaf material with potted plants.
      assert.ok(liveLeaves(second)>0&&liveLeaves(second)<liveLeaves(base))
      assert.ok(mesh(second,'rug').geometry.index!.array.every(v=>v===0))
    }else assert.equal(liveLeaves(second),0)
    assert.equal(second.userData.syncBack(),false)
    assert.deepEqual(game.decor.design,dark)
  })
}

test('an explicit copy of the standard design keeps the lease materials',()=>{
  const game=createGame()
  const base=makeStock(game)
  game.decor.design={...oak}
  const copy=makeStock(game)
  for(const key of ['wood','iron','brass','concrete','plaster','pottery']){
    assert.deepEqual(mesh(base,key).material.color,mesh(copy,key).material.color)
  }
})

test('custom counters carry their actual material through to the prep bench',()=>{
  assert.equal(benchFinish({...oak}),'marble')
  assert.equal(benchFinish({...oak,shade:'drum'}),'marble')
  assert.equal(benchFinish({...oak,counter:'#c69e73'}),'timber')
  assert.equal(benchFinish({...oak,worktop:'steel'}),'steel')
  for(const {design} of Object.values(collections)){
    if(design!==oak)assert.equal(benchFinish(design),design.worktop)
  }
})

test('a large shade over the work aisle clears a standing baker',async()=>{
  const {choices}=await import('../sim/design')
  for(const room of ['kitchen','stock'])for(const shade of choices.shade){
    const design={...oak,shade,drop:1520,diameter:460,bulb:4100,brightness:131}
    const root=new T.Group()
    dressPendants(root,room,design)
    const fit=backLamp(room,design)
    assert.equal(fit.intensity,1.31)
    const bounds=new T.Box3().setFromObject(root)
    assert.ok(bounds.min.y>2.06&&bounds.max.y<3.5,[room,shade,bounds.min.y,bounds.max.y].join())
    let draws=0
    root.traverse(o=>{
      if(o instanceof T.Mesh){draws++;assert.equal(o.userData.noBake,true)}
    })
    assert.ok(draws>=2&&draws<=4,[shade,draws].join())
  }
})
