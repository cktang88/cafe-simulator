import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {offerRenderer,borrowRenderer} from './rendererLease'
import type {Lens} from './lens'

function owner() {
  const home={insertBefore(){canvas.parentNode=home}}
  const canvas={parentNode:home as object,width:1080,height:590,nextSibling:null}
  const host={appendChild(){canvas.parentNode=host}} as unknown as HTMLElement
  const renderer={
    domElement:canvas,shadowMap:{enabled:true},autoClear:true,
    getContext:()=>({isContextLost:()=>false}),setRenderTarget(){},setPixelRatio(){},setScissorTest(){},
    setSize(width:number,height:number){Object.assign(canvas,{width,height})},
  }
  let redraws=0
  const register=()=>offerRenderer({renderer} as unknown as Lens,()=>redraws++)
  return {canvas,host,home,renderer,register,redraws:()=>redraws}
}

test('only one overlay may borrow the shop renderer and stale release calls cannot steal it',()=>{
  assert.equal(borrowRenderer(),null)
  const f=owner(),offer=f.register()
  const a=borrowRenderer(f.host)!
  assert.equal(offer.borrowed,true)
  assert.equal(f.canvas.parentNode,f.host)
  assert.equal(borrowRenderer(),null)
  f.renderer.autoClear=false
  f.renderer.shadowMap.enabled=false
  f.renderer.setSize(300,200)
  a.release()
  assert.equal(f.canvas.parentNode,f.home)
  assert.equal(f.canvas.width,1080)
  assert(f.renderer.autoClear&&f.renderer.shadowMap.enabled)
  assert.equal(f.redraws(),1)
  const b=borrowRenderer(f.host)!
  a.release()
  assert(offer.borrowed&&b.active)
  b.release()
  assert.equal(f.redraws(),2)
  offer.withdraw()
  assert.equal(borrowRenderer(),null)
})

test('replacing or unmounting the world aborts and detaches an active overlay immediately',()=>{
  const first=owner(),offer=first.register()
  const a=borrowRenderer(first.host)!
  let stopped=0
  a.signal.addEventListener('abort',()=>{stopped++;a.release()})
  const second=owner(),next=second.register()
  assert.equal(stopped,1)
  assert.equal(a.active,false)
  assert.equal(first.canvas.parentNode,first.home)
  assert.equal(first.redraws(),0)
  offer.withdraw()
  const b=borrowRenderer(second.host)!
  assert.equal(b.renderer,second.renderer)
  next.withdraw()
  assert(b.signal.aborted)
  assert.equal(second.canvas.parentNode,second.home)
  assert.equal(second.redraws(),0)
  assert.equal(borrowRenderer(),null)
})

test('a context lost in a borrowed preview returns its canvas without drawing to the lost context',()=>{
  const f=owner(),offer=f.register()
  const lease=borrowRenderer(f.host)!
  f.renderer.getContext=()=>({isContextLost:()=>true})
  lease.release()
  assert.equal(f.redraws(),0)
  assert.equal(offer.borrowed,false)
  assert.equal(f.canvas.parentNode,f.home)
  assert.equal(borrowRenderer(),null)
  offer.withdraw()
})
