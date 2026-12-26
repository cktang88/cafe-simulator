import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,PerspectiveCamera,Vector3} from 'three'
import {walk} from './walk'

test('walking, looking, pausing, collisions and touch release are separate',()=>{
 const events=new EventTarget(),canvas=Object.assign(new EventTarget(),{setPointerCapture:()=>{}})
 Object.assign(globalThis,{window:events,HTMLInputElement:class {}})
 const c=new PerspectiveCamera()
 c.rotation.order='YXZ'
 c.position.set(0,1.595,1.35)
 const bar=new Box3(new Vector3(-5,0,-.55),new Vector3(2.46,1.595,.54))
 let enabled=true,now=1000
 const input=walk(canvas as unknown as HTMLCanvasElement,c,'floor',[bar],()=>enabled,()=>now)
 const step=(dt:number)=>{now+=dt*1000;return input.step()}
 const press=(code:string,up=false)=>events.dispatchEvent(Object.assign(new Event(up?'keyup':'keydown'),{code}))
 const touch=(key:string,held:boolean)=>events.dispatchEvent(new CustomEvent('walk-key',{detail:{key,held}}))
 try {
   press('KeyW')
   assert(step(.19))
   assert(Math.abs(c.position.z-(1.35-1.87*.19))<1e-6)
   for(let i=0;i<12;i++)step(.25)
   assert(c.position.z>=.694&&c.position.z<.79)
   press('KeyW',true)
   press('ArrowRight')
   assert(step(.12))
   assert(c.rotation.y<-.15)
   events.dispatchEvent(new Event('blur'))
   assert(!step(.19))
   touch('KeyD',true)
   const move=(type:string,id:number,x:number)=>canvas.dispatchEvent(Object.assign(new Event(type),{pointerId:id,button:0,pointerType:'touch',clientX:x,clientY:10}))
   move('pointerdown',7,53)
   move('pointermove',5,313)
   assert(c.rotation.y>-.26)
   move('pointermove',7,221)
   assert(c.rotation.y>-.26) // drag is pending until the new view is applied
   move('lostpointercapture',7,221)
   assert(step(.12))
   assert(c.rotation.y< -1)
   assert(c.position.x>.01)
   assert(step(.12))
   enabled=false
   assert(!step(.12))
   enabled=true
   assert(!step(.12))
   input.dispose()
   press('KeyD')
   assert(!step(.12))
 } finally {
   input.dispose()
   Reflect.deleteProperty(globalThis,'window')
   Reflect.deleteProperty(globalThis,'HTMLInputElement')
 }
})

test('moving and turning between presentations follows real time, including quick key and touch taps',()=>{
 const events=new EventTarget(),canvas=Object.assign(new EventTarget(),{setPointerCapture:()=>{}})
 Object.assign(globalThis,{window:events,HTMLInputElement:class {}})
 function path(frames:number[]){
   let now=0
   const c=new PerspectiveCamera()
   c.rotation.order='YXZ'
   c.position.set(0,1.615,1)
   const input=walk(canvas as unknown as HTMLCanvasElement,c,'floor',[],()=>true,()=>now)
   const press=(code:string,up=false)=>events.dispatchEvent(Object.assign(new Event(up?'keyup':'keydown'),{code}))
   const touch=(held:boolean)=>events.dispatchEvent(new CustomEvent('walk-key',{detail:{key:'KeyD',held}}))
   for(let i=0;i<=1000;i++){
     now=i
     if(i===111)press('KeyW')
     if(i===139)press('KeyW',true)
     if(i===151)touch(true)
     if(i===235)touch(false)
     if(i===330)press('ArrowRight')
     if(i===365)press('KeyW')
     if(i===415)press('KeyW') // repeat
     if(i===552)press('ArrowRight',true)
     if(i===631)press('KeyW',true)
     if(frames.includes(i))input.step()
   }
   input.step()
   assert(!input.step())
   input.dispose()
   return c
 }
 try{
   const quick=path(Array.from({length:61},(_,i)=>Math.round(1000*i/60)))
   for(const frames of [[],[200,400,600],[399,412,723,901]]){
     const slow=path(frames)
     assert(Math.abs(slow.rotation.y+.222*1.89)<.000001)
     assert(slow.position.distanceTo(quick.position)<.004)
     assert(slow.position.x>.012&&slow.position.z<.49)
   }
 }finally{
   Reflect.deleteProperty(globalThis,'window')
   Reflect.deleteProperty(globalThis,'HTMLInputElement')
 }
})
