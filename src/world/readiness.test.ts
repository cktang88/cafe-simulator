import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {ready,scan} from './readiness'

function pending(){
  const loader=new T.TextureLoader()
  let calls=0,done=()=>{},fail=()=>{}
  loader.load=(_url,onLoad,_progress,onError)=>{
    calls++
    const map=new T.Texture<HTMLImageElement>()
    done=()=>{
      map.image={width:64,height:64} as HTMLImageElement
      map.needsUpdate=true
      onLoad?.(map)
    }
    fail=()=>onError?.(new Error('Missing scan'))
    return map
  }
  return {loader,calls:()=>calls,finish:()=>done(),reject:()=>fail()}
}

test('repeated scans and early clones share one image and keep independent transforms',async()=>{
  const first=pending(),second=pending()
  const a=scan(first.loader,'mat/oak.webp')
  const b=scan(second.loader,'mat/oak.webp')
  const c=a.clone()
  assert.equal(first.calls(),1)
  assert.equal(second.calls(),0)
  assert.notEqual(a,b)
  assert.equal(a.source,b.source)
  assert.equal(a.source,c.source)
  a.repeat.set(3,4)
  b.colorSpace=T.SRGBColorSpace
  assert.equal(a.colorSpace,T.NoColorSpace)
  assert.equal(b.repeat.x,1)
  assert.equal(a.version,0)
  first.finish()
  await ready()
  assert.equal(a.image,b.image)
  assert.equal(a.image,c.image)
  assert.equal(a.version,1)
  assert.equal(b.version,1)
  assert.equal(c.version,1)
  a.dispose()
  const d=scan(second.loader,'mat/oak.webp')
  assert.equal(d.source,b.source)
  assert.ok(d.image)
  assert.equal(d.version,1)
  assert.equal(second.calls(),0)
})

test('failed scans release pending work and can be tried again',async()=>{
  const l=pending()
  const bad=scan(l.loader,'mat/wall.webp')
  l.reject()
  await ready()
  const good=scan(l.loader,'mat/wall.webp')
  l.finish()
  await ready()
  assert.equal(l.calls(),2)
  assert.equal(bad.image,null)
  assert.ok(good.image)
  assert.notEqual(bad.source,good.source)
  const other=pending()
  other.loader.setPath('/another/')
  const different=scan(other.loader,'mat/wall.webp')
  assert.notEqual(different.source,good.source)
  other.finish()
  await ready()
})

test('a worker scan decodes once with the same orientation for GL and walk-mode copies',async t=>{
  const restore=['OffscreenCanvas','createImageBitmap'].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)] as const)
  t.after(()=>{
    for(const [name,original] of restore){
      if(original)Object.defineProperty(globalThis,name,original)
      else Reflect.deleteProperty(globalThis,name)
    }
  })
  let decodes=0,options:ImageBitmapOptions|undefined
  const bitmap={width:36,height:24}
  Object.assign(globalThis,{
    OffscreenCanvas:class{constructor(){throw Error('Unexpected canvas copy')}},
    createImageBitmap:async (_blob:Blob,o:ImageBitmapOptions)=>{
      options=o
      decodes++
      return bitmap
    },
  })
  t.mock.method(globalThis,'fetch',async()=>new Response('ok'))
  const loader=new T.TextureLoader()
  const a=scan(loader,'mat/worker.webp'),b=a.clone()
  const c=scan(loader,'mat/worker.webp')
  await ready()
  assert.equal(decodes,1)
  assert.deepEqual(options,{colorSpaceConversion:'none',premultiplyAlpha:'none',imageOrientation:'flipY'})
  for(const map of [a,b,c]){
    assert.equal(map.image,bitmap)
    assert.equal(map.flipY,false)
    assert.equal(map.version,1)
  }
})
