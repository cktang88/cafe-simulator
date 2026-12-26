import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {breadDisplay} from './shelfBread'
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
