import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createCanvas} from '@napi-rs/canvas'
import * as T from 'three'
import {meanReflectance,scannedAlbedo} from './bakeReflectance'

test('average scan radiance after sRGB decoding, preserving nonuniform pixels',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'reflectance-'))
  t.after(()=>rmSync(dir,{force:true,recursive:true}))
  const p=join(dir,'test.png')
  const img=createCanvas(2,1)
  const c=img.getContext('2d')
  c.fillStyle='#ff8000'
  c.fillRect(0,0,1,1)
  c.fillStyle='#0080ff'
  c.fillRect(1,0,1,1)
  writeFileSync(p,img.toBuffer('image/png'))
  const mean=await meanReflectance(p)
  assert.equal(mean.r,.5)
  assert.equal(mean.b,.5)
  assert(Math.abs(mean.g-.21586)<.00001)
})

test('a warm floor and its tinted variation both bounce the colour of the scan',async()=>{
  const floor=new T.MeshStandardMaterial({map:new T.Texture()})
  floor.map!.name='floor-d'
  const mesh=new T.Mesh(new T.PlaneGeometry(),floor)
  const white=new T.Color(1,1,1)
  const reflect=await scannedAlbedo(mesh,()=>white)
  const initial=reflect(floor)
  assert(initial.r>initial.g && initial.g>initial.b)
  assert(floor.color.equals(white))
  floor.color.multiplyScalar(.25)
  assert(reflect(floor).equals(initial.clone().multiplyScalar(.25)))
  assert.equal(reflect(new T.MeshStandardMaterial()),white)
})
