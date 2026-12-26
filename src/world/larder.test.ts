import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from 'three'
import {collections,choices} from '../sim/design'
import {createGame} from '../sim'
import {surfaces} from './interior'
import {larder} from './larder'
import {applyAOBytes,staticMeshes} from './backAO'

test('the light file for each shelf layout matches its geometry after a material change',()=>{
 const load=T.TextureLoader.prototype.load
 T.TextureLoader.prototype.load=()=>new T.Texture() as any
 Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(8,8)}})
 try{
  for(const [i,shelving] of choices.shelving.entries()){
    const design={...Object.values(collections)[(i+2)%7].design,shelving,taskLight:83}
    const root=larder(surfaces('oak',design),createGame().brand)
    const bytes=Uint8Array.from(readFileSync('public/mat/shelves-'+shelving+'.ao'))
    assert.equal(staticMeshes(root).length<32,true)
    assert.ok(bytes.byteLength<195000)
    assert.ok(applyAOBytes(root,bytes.buffer),shelving+' needs rebaking')
  }
 } finally{
  T.TextureLoader.prototype.load=load
  Reflect.deleteProperty(globalThis,'document')
  Reflect.deleteProperty(globalThis,'Path2D')
 }
})
