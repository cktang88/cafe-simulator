import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {Lens} from './lens'
import {visit} from './walkRender/visit'
import {frameSize} from './walkRender/view'

const next=()=>new Promise(resolve=>setImmediate(resolve))
function mock(software=true){
  const l={software} as Lens
  let created=0,passes=0,visible=true,closed=0
  const renderer={
    ready:true,active:true,busy:false,showing:false,stats:{heap:120000000,ms:65,frames:0},
    hide(){this.showing=false},
    stop(){this.hide();this.active=false;closed++},
    request(){passes++;return true},
    relight(){},
  }
  const view=visit(l,()=>{},()=>visible,async()=>()=>{
    created++
    return renderer
  })
  return {
    renderer,view,
    block(){visible=false},
    summary:()=>[created,passes,closed],
  }
}

test('hardware, late imports and visits cancelled while entering allocate no canvas',async()=>{
  for(const mode of ['hardware','leave','talk']){
    const f=mock(mode!=='hardware')
    f.view.enter()
    if(mode==='leave')f.view.leave()
    if(mode==='talk')f.block()
    await next()
    assert.deepEqual(f.summary(),[0,0,0])
    assert.equal(f.view.step(300,200),false)
  }
})

test('in-flight frames coalesce, overlay withdrawal is safe and a failed visit never loops',async()=>{
  const f=mock()
  f.view.enter()
  f.view.enter()
  await next()
  assert.ok(f.view.ready&&f.view.step(100,150))
  f.renderer.busy=true
  assert.ok(f.view.step(100,150))
  assert.deepEqual(f.summary(),[1,1,0])
  f.renderer.showing=true
  f.view.hide()
  assert.ok(!f.view.showing)
  f.renderer.active=false
  f.view.enter()
  f.view.enter()
  await next()
  assert.deepEqual(f.summary(),[1,1,1])
  assert.equal(f.view.step(200,300),false)
  f.view.leave()
  assert.deepEqual(f.summary(),[1,1,1])
})

test('long visits clear stale rigs and screen budgets survive rotation and zero size',async()=>{
  const f=mock()
  f.view.enter()
  await next()
  f.renderer.stats.heap=200*1024*1024
  assert.equal(f.view.step(300,200),false)
  assert.deepEqual(f.summary(),[1,0,1])
  const [x,y]=frameSize(2560,1440,145000)
  assert.ok(x*y<=145000)
  assert.deepEqual(frameSize(1440,2560,145000),[y,x])
  assert.deepEqual(frameSize(0,0,145000),[1,1])
})
