import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {dispose} from './build'
import {ready} from './readiness'
import {serviceTray} from './serviceTray'

test('a cold first serve keeps satin wood until all three veneer scans are available',async t=>{
  const reads:Array<()=>void>=[]
  t.mock.method(T.TextureLoader.prototype,'load',(_url:string,done:(map:T.Texture)=>void)=>{
    const map=new T.Texture()
    reads.push(()=>{map.image={width:1,height:1};done(map)})
    return map
  })
  Object.assign(globalThis,{window:{}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'window')})
  const group=new T.Group()
  t.after(()=>dispose(group))
  const load=()=>serviceTray(group,.029,{wood:'#a25f32',timber:'oak'}).material as T.MeshStandardMaterial
  for(let n=0;n<3;n++){
    const finish=load()
    assert.equal(finish.map,null)
    assert.equal(finish.normalMap,null)
    assert.equal(finish.roughnessMap,null)
    assert(finish.roughness>.4&&finish.roughness<.6)
    reads[n]()
  }
  await ready()
  const finish=load()
  assert.equal(finish.map?.name,'oak-d')
  assert.equal(finish.normalMap?.name,'oak-n')
  assert.equal(finish.roughnessMap?.name,'oak-r')
  assert.equal(reads.length,3)
})
