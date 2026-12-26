import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decodeProbe} from './probe'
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
