import {createCanvas,Path2D} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {oak} from '../sim/design'
import {artAtlas} from './artPrints'

test('six different prints share one inset, nonoverlapping atlas for each art style',()=>{
  Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
  try{
    for(const art of ['abstract','botanical','type'] as const){
      const atlas=artAtlas({...oak,art},{name:'Sunday roast',logo:'sun',color:'#624017'},6)
      const image=atlas.material.map!.image as HTMLCanvasElement
      assert.equal(image.width,1536)
      assert.equal(image.height,1376)
      const c=image.getContext('2d')!
      const tones=new Set<number>()
      for(let i=0;i<6;i++){
        const plane=new T.Mesh(new T.PlaneGeometry(),atlas.material)
        atlas.crop(plane,i)
        const uv=plane.geometry.getAttribute('uv')
        for(let j=0;j<uv.count;j++){
          assert.equal(Math.floor(uv.getX(j)*3),i%3)
          assert.equal(Math.floor(uv.getY(j)*2),1-Math.floor(i/3))
        }
        const pixels=c.getImageData(i%3*512,Math.floor(i/3)*688,512,688).data
        let sum=0
        for(let j=0;j<pixels.length;j+=92)sum+=pixels[j]+pixels[j+1]+pixels[j+2]
        tones.add(sum)
        plane.geometry.dispose()
      }
      assert.equal(tones.size,6)
      atlas.material.map!.dispose()
      atlas.material.dispose()
    }
  }finally{
    Reflect.deleteProperty(globalThis,'document')
    Reflect.deleteProperty(globalThis,'Path2D')
  }
})
