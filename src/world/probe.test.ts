import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decodeProbe} from './probe'
import {packProbe,unpackProbe} from './probePack'
import * as T from 'three'

test('offline room radiance has six faces, roughness mips and unclipped HDR detail',()=>{
  const bytes=gunzipSync(readFileSync('public/mat/cafe.pmrem'))
  const map=decodeProbe(bytes)
  assert.equal(map.isPMREMTexture,true)
  assert.equal(map.format,T.RGBAFormat)
  assert.equal(map.type,T.HalfFloatType)
  assert.equal(map.image.length,6)
  let high=0
  for(const face of map.image as (T.CompressedTextureImageData&{mipmaps:T.CompressedTextureMipmap[]})[]){
    assert.deepEqual(face.mipmaps.map(m=>m.width),[256,128,64,32,16,8])
    for(const level of face.mipmaps){
      let sum=0
      for(let i=0;i<level.data.length;i+=4){
        const r=T.DataUtils.fromHalfFloat(level.data[i])
        high=Math.max(high,r);sum+=r
      }
      assert(Number.isFinite(sum)&&sum>0)
    }
  }
  assert(high>1)
  assert.throws(()=>decodeProbe(bytes.subarray(0,400)))
})

test('cold downloads and cached RGBE files decode to identical half-float reflection mips',()=>{
  const packed=gunzipSync(readFileSync('public/mat/cafe.pmrem'))
  const raw=unpackProbe(packed,2096640)
  assert.deepEqual(packProbe(raw),Uint8Array.from(packed))
  const map=decodeProbe(packed)
  let index=0
  for(const face of map.image as (T.CompressedTextureImageData&{mipmaps:T.CompressedTextureMipmap[]})[]){
    for(const {data} of face.mipmaps){
      for(let i=0;i<data.length;i+=4,index+=4){
        const scale=2**(raw[index+3]-127)/255
        for(let c=0;c<3;c++){
          if(data[i+c]!==T.DataUtils.toHalfFloat(raw[index+c]*scale))assert.fail('Color mismatch at '+index)
        }
        if(data[i+3]!==0x3c00)assert.fail('Alpha mismatch at '+index)
      }
    }
  }
  assert.equal(index,raw.length)
  assert.equal(unpackProbe(raw,raw.length),raw)
  const invalid=Uint8Array.from(packed)
  invalid[0]^=1
  assert.throws(()=>decodeProbe(invalid),/Incomplete/)
  assert.throws(()=>decodeProbe(packed.subarray(0,-4)),/Incomplete/)
})

test('delta packing preserves exact channel differences across zero and plane boundaries',()=>{
  const raw=new Uint8Array([0,255,1,129,255,0,254,119,1,2,3,127,0,0,0,0])
  const packed=packProbe(raw)
  const before=packed.slice()
  assert.deepEqual(unpackProbe(packed,raw.length),raw)
  assert.deepEqual(packed,before)
  assert.throws(()=>packProbe(raw.subarray(1)),/Incomplete/)
})
