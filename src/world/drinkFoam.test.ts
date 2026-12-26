import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import * as T from 'three'
import {createGame} from '../sim'
import {pours} from '../sim/pours'
import {dispose} from './build'
import {surfaceMap} from './drinkFoam'
import {drinkBlend} from './drinkLiquid'
import {tableDrink} from './tableware'
import {seating} from './seating'

test('each pour has its own mark, shared from counter to seated guest',()=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)}})
  try{
    const game=createGame()
    const seat=seating(game.decor.layout).find(f=>f.item==='bistro')!.seats[0]
    const product=game.products.find(p=>p.id==='latte-hot')!
    const masks=new Set<string>()
    for(const pour of pours){
      const p={...product,pour}
      const map=surfaceMap(p,drinkBlend(p),false,true)!
      const pixels=(tex:T.Texture)=>{
        const c=tex.image as HTMLCanvasElement
        return c.getContext('2d')!.getImageData(0,0,c.width,c.height).data
      }
      const counter=pixels(map)
      const table=tableDrink(game.decor,seat,p)
      const materials:T.MeshStandardMaterial[]=[]
      table.getObjectByName('vessel')!.traverse(o=>{
        if(o instanceof T.Mesh&&o.material.map)materials.push(o.material)
      })
      assert.equal(materials.length,1)
      assert.deepEqual(pixels(materials[0].map!),counter)
      // Distinct white silhouettes even after a coarse threshold.
      const mask=counter.filter((_,i)=>i%4===2).map(n=>+(n>166))
      const foam=mask.reduce((sum,b)=>sum+b,0)
      if(pour==='plain')assert(foam<200)
      else assert(foam>1900)
      masks.add(Buffer.from(mask).toString('base64'))
      dispose(table)
      map.dispose()
    }
    assert.equal(masks.size,pours.length)
  }finally{
    Reflect.deleteProperty(globalThis,'document')
  }
})
