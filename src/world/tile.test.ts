import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import {oak} from '../sim/design'
import {patternMatrix,tilework} from './tile'

test('tile rotation preserves physical size even on a long counter face',()=>{
  for(const angle of [0,25,45,90]){
    const map=patternMatrix(new T.Texture(),7.2,.95,.6,.6,angle)
    const a=new T.Vector2(.6/7.2,0).applyMatrix3(map.matrix)
    const b=new T.Vector2(0,.6/.95).applyMatrix3(map.matrix)
    assert.ok(Math.abs(a.length()-1)<.00001 && Math.abs(b.length()-1)<.00001)
    assert.ok(Math.abs(a.dot(b))<.00001)
  }
})
test('ceramic tiles have recessed joints independent of glaze color',()=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(8,8)}})
  try {
    for(const pattern of ['hexagon','checker','diamond','fishscale','petal','subway','fluted'] as const){
      const m=tilework(oak,pattern,2,2)
      const bump=m.bumpMap!
      assert.equal(bump.colorSpace,T.NoColorSpace)
      assert.ok(bump.matrix.equals(m.map!.matrix))
      const image=bump.image as HTMLCanvasElement
      const {width,height}=image
      const pixels=image.getContext('2d')!.getImageData(0,0,width,height).data as Uint8ClampedArray
      assert.ok(pixels.some((v,i)=>!(i%4)&&v<110),pattern)
      assert.ok(pixels.some((v,i)=>!(i%4)&&v>200),pattern)
    }
  } finally{
    Reflect.deleteProperty(globalThis,'document')
  }
})

import {flooring,plaster} from './finishes'
test('floor scans rotate color, relief and surface grain as one',()=>{
  const load=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  try{
    for(const floor of ['parquet','planks','concrete'] as const){
      const m=flooring({...oak,floor,tileAngle:65})
      assert.ok(m.normalMap!.matrix.equals(m.map!.matrix))
      assert.ok(m.roughnessMap!.matrix.equals(m.map!.matrix))
      assert.equal(m.map!.name,(floor==='parquet'?'floor':floor)+'-d')
      assert.ok(m.map!.matrix.elements[1]>1)
    }
    const wall=plaster({...oak,walls:'board'})
    assert.equal(wall.map!.name,'lining-d')
  }finally{T.TextureLoader.prototype.load=load}
})
