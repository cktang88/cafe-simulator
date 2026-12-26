import test from 'node:test'
import assert from 'node:assert/strict'
import {DepthTexture,WebGLRenderTarget} from 'three'
import {roomFrames,type Surface} from './roomFrames'

function visit(capacity=3){
  const cache=roomFrames(24*480*300*capacity)
  const released=new Set<WebGLRenderTarget>()
  let created=0
  function make(){
    const raw=new WebGLRenderTarget(480,300,{depthTexture:new DepthTexture(480,300)})
    const cached=new WebGLRenderTarget(480,300)
    for(const target of [raw,cached])target.addEventListener('dispose',()=>{
      assert.ok(!released.has(target),'unreferenced exactly once')
      released.add(target)
    })
    created++
    return {raw,cached}
  }
  let pair:Surface=make()
  return {cache,get created(){return created},released,
    use(key:string,room='front'){
      const next=cache.select(pair,room,key,make)
      assert.ok(!released.has(next.raw)&&!released.has(next.cached))
      pair={raw:next.raw,cached:next.cached}
      return next
    },
    finish(){
      cache.clear()
      pair.raw.dispose();pair.cached.dispose()
      assert.equal(released.size,created*2,'all targets released')
    },
  }
}
test('camera stays paired with its own linear color and depth across rooms',()=>{
  const v=visit()
  const counter=v.use('till')
  const bar=v.use('espresso')
  assert.notEqual(counter.raw.depthTexture,bar.raw.depthTexture)
  assert.equal(counter.hit,false)
  assert.equal(v.use('espresso').hit,true)
  assert.equal(v.use('','kitchen').hit,false)
  assert.equal(v.use('','stock').hit,false)
  const back=v.use('till')
  assert.equal(back.hit,true)
  assert.equal(back.raw.depthTexture,counter.raw.depthTexture)
  assert.equal(back.cached,counter.cached)
  assert.equal(v.use('espresso').cached,bar.cached)
  assert.equal(v.released.size,2)
  v.finish()
})
test('edits invalidate only their own venue and returning from untracked shots never reuses them',()=>{
  const v=visit()
  v.use('bar')
  v.use('floor')
  v.use('tea')
  v.cache.invalidate('stock')
  assert.equal(v.use('floor').hit,true)
  v.cache.invalidate('front')
  assert.equal(v.use('floor').hit,false)
  assert.equal(v.use('bar').hit,false)
  assert.equal(v.use('tea').hit,false)
  assert.equal(v.use('').hit,false)
  assert.equal(v.use('').hit,false)
  assert.equal(v.use('bar').hit,true)
  v.finish()
})
test('the idle view budget recycles the least recently used pair',()=>{
  const v=visit(2)
  v.use('bar')
  v.use('floor')
  v.use('tea')
  v.use('floor')
  assert.equal(v.use('order').hit,false)
  assert.equal(v.use('tea').hit,true)
  assert.equal(v.use('floor').hit,true)
  assert.equal(v.use('bar').hit,false)
  for(let i=0;i<120;i++){
    v.use('camera-'+i)
    assert.equal(v.cache.size,2)
  }
  assert.equal(v.created,3)
  v.finish()
  const low=visit(0)
  for(let i=0;i<4;i++)assert.equal(low.use('counter').hit,false)
  assert.equal(low.created,1)
  low.finish()
})
test('Three render target clones get independent depth attachments',()=>{
  const v=visit()
  const {raw}=v.use('floor')
  const copy=raw.clone()
  assert.notEqual(copy.depthTexture,raw.depthTexture)
  assert.equal(copy.depthTexture?.renderTarget,copy)
  copy.dispose()
  v.finish()
})
