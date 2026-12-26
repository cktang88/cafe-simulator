import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {createGame} from '../sim'
import {surfaces} from './interior'
import {goods,shelfGoods} from './shelfGoods'

test('every tray of goods fits the supports and the next shelf above it',()=>{
  const load=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)},Path2D})
  try {
    const paint=shelfGoods(surfaces('mill'),createGame().brand)
    for(const id of goods)for(const seed of [9,15,23,74,103]){
      const group=new T.Group()
      paint(group,id,0,0,0,seed)
      if(id==='empty'){
        assert.equal(group.children.length,0)
        continue
      }
      const bounds=new T.Box3().setFromObject(group,true)
      assert.ok(bounds.min.y>=-.002&&bounds.min.y<.01&&bounds.max.y<.386,id+' height '+bounds.min.y+' to '+bounds.max.y)
      assert.ok(Math.max(bounds.max.x,-bounds.min.x)<.36,id+' width '+bounds.min.x+' to '+bounds.max.x)
      assert.ok(Math.max(bounds.max.z,-bounds.min.z)<.165,id+' depth '+bounds.min.z+' to '+bounds.max.z)
    }
  }finally{
    T.TextureLoader.prototype.load=load
    Reflect.deleteProperty(globalThis,'Path2D')
    Reflect.deleteProperty(globalThis,'document')
  }
})
