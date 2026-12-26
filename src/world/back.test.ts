import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as T from 'three'
import { bake, buyStock, createGame, openDay, upgradeEquipment } from '../sim'
import { makeKitchen, makeStock } from './back'
import { applyAOBytes } from './backAO'

// Walk the same obstacle radius and room bounds as walk.ts. A path to the
// rear workspace must exist even when the view starts behind the main bench.
function accessible(colliders:T.Box3[],x:number,z:number) {
  const obstacles=colliders.map(b=>b.clone().expandByScalar(.154))
  const free=(x:number,z:number)=>x>=-2.21&&x<=2.21&&z>=-2.19&&z<=2.2
    && !obstacles.some(b=>x>=b.min.x&&x<=b.max.x&&z>=b.min.z&&z<=b.max.z)
  assert.ok(free(0,1.85),'starting camera is obstructed')
  const queue=[[0,37]]
  const seen=new Set<number>([37])
  for(let cursor=0;cursor<queue.length;cursor++) {
    const [i,j]=queue[cursor]
    if(Math.hypot(i*.05-x,j*.05-z)<.09) return true
    for(const [a,b] of [[i+1,j],[i-1,j],[i,j+1],[i,j-1]]) {
      const key=a*128+b
      if(!seen.has(key)&&free(a*.05,b*.05)) {
        seen.add(key)
        queue.push([a,b])
      }
    }
  }
  return false
}

for(const [name,make] of Object.entries({kitchen:makeKitchen,stock:makeStock})) {
  test(name+' has finite meshes, matching baked light and a navigable aisle',()=>{
    const game=createGame()
    game.time=837
    const root=make(game)
    const bytes=readFileSync(new URL('../../public/back/'+name+'.ao',import.meta.url))
    assert.ok(applyAOBytes(root,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)),
      'rebuild the static lighting with node --import tsx tools/bakeBack.mts '+name)
    let count=0, draws=0
    root.traverse(node=>{
      if(!(node instanceof T.Mesh)) return
      const g=node.geometry
      for(const a of Object.values(g.attributes) as T.BufferAttribute[]) {
        assert.ok(a.array.every(Number.isFinite),node.name)
      }
      count+=(g.index?.count??g.attributes.position.count)/3
      draws++
    })
    assert.ok(draws<100 && count<250000,draws+' draws and '+count+' triangles')
    assert.ok(accessible(root.userData.colliders,0,-1.425),'rear workstation is inaccessible')
    const sync:()=>boolean=root.userData.syncBack
    const attribute=(surface:string,key:string)=>{
      const mesh=root.getObjectByName(name+' · '+surface) as T.Mesh
      return mesh.geometry.attributes[key] as T.BufferAttribute
    }
    assert.equal(sync(),false)
    if(name==='stock'){
      const clock=attribute('rubber','position')
      const bins=attribute('crumb','position')
      game.time+=.5
      assert.equal(sync(),false)
      game.time+=.5
      assert.equal(sync(),true)
      assert.equal(clock.updateRanges.reduce((n,r)=>n+r.count,0),144)
      assert.equal(bins.version,0)
      const stocked=bins.array.slice()
      game.inventory.flour.qty=0
      game.inventory.flour.lots=[]
      assert.equal(sync(),true)
      assert.ok(bins.array.some((v,i)=>v<stocked[i]-.18))
      assert.equal(buyStock(game,'flour',2),null)
      assert.equal(sync(),true)
      assert.ok(bins.array.every((v,i)=>Math.abs(v-stocked[i])<1e-6))
    }else{
      const heat=attribute('heat','color')
      const initial=heat.array.slice()
      assert.equal(upgradeEquipment(game,'oven'),null)
      assert.equal(sync(),true)
      assert.ok(heat.array.some((v,i)=>v>initial[i]))
      assert.equal(openDay(game),null)
      assert.equal(bake(game,'cookie'),null)
      assert.equal(sync(),true)
      const light=root.children.find(o=>o instanceof T.PointLight && o.color.getHex()===0xff8226) as T.PointLight
      assert.equal(light.intensity,2.15)
      game.batches=[]
      assert.equal(sync(),true)
      assert.equal(light.intensity,1.45)
    }
    assert.equal(sync(),false)
  })
}
