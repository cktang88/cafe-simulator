import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {breadDisplay} from './shelfBread'
import {canopy,cupRail} from './shelfCanopy'
import {collections} from '../sim/design'
import type {Palette} from './interior'

const finish=new T.MeshStandardMaterial()
const m={wood:finish,trim:finish,brass:finish} as Palette

test('loaf stacks contact the deck, the crust beneath them or the tall backstop',()=>{
  const display=breadDisplay(m)
  for(const seed of [38,45,46,105,106,108,115]){
    const g=new T.Group(),standing=seed%2===0
    display(g,standing,seed)
    let previous=0
    const loaves=g.children.filter(x=>x.name==='Scored loaf')
    assert.equal(loaves.length,5)
    for(const [i,loaf] of loaves.entries()){
      const {min,max}=new T.Box3().setFromObject(loaf,true)
      const support=standing||i===0||i===3?.019:previous
      assert.ok(Math.abs(min.y-support)<.00001)
      assert.ok(max.y<.386&&max.z<.112&&min.z>-.113)
      if(standing)assert.ok(Math.abs(min.z+.109)<.00001)
      previous=max.y
    }
  }
})

test('the rail hangs from the middle shelf and leaves workspace below',()=>{
  const g=new T.Group()
  const palette={...m,iron:finish,ceramic:finish,accent:finish,panels:finish}
  cupRail(g,palette,0)
  const {min,max}=new T.Box3().setFromObject(g,true)
  assert.ok(min.x>-.37&&max.x<.37)
  assert.ok(min.z>.14&&max.z<.335)
  assert.ok(min.y>1.76&&Math.abs(max.y-2.044)<.001)
})

test('changing foliage adds one or three supported pots without blocking the lower shelves',()=>{
  for(const foliage of ['none','spare','garden'] as const){
    const g=new T.Group()
    canopy(g,{...m,design:{...collections.canopy.design,foliage}})
    if(foliage==='none'){
      assert.equal(g.children.length,0)
      continue
    }
    assert.equal(g.children.length,1)
    const {position}=(g.children[0] as T.Mesh).geometry.attributes
    const centers=new Set<number>()
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
      if(Math.abs(y-2.58)<.0001)centers.add(Math.round(x/.741))
      if(y<2.579)assert.ok(z>.404,'trailing stem intersects shelf at '+z)
      assert.ok(y>1.8&&y<3.5&&z>.032&&z<.66)
    }
    assert.equal(centers.size,foliage==='garden'?3:1)
  }
})
