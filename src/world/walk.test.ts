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
 let enabled=true
 const input=walk(canvas as unknown as HTMLCanvasElement,c,'floor',[bar],()=>enabled)
 const press=(code:string,up=false)=>events.dispatchEvent(Object.assign(new Event(up?'keyup':'keydown'),{code}))
 const touch=(key:string,held:boolean)=>events.dispatchEvent(new CustomEvent('walk-key',{detail:{key,held}}))
 try {
   press('KeyW')
   assert(input.step(.19))
   assert(Math.abs(c.position.z-(1.35-1.87*.19))<1e-6)
   for(let i=0;i<12;i++)input.step(.25)
   assert(c.position.z>=.694&&c.position.z<.79)
   press('KeyW',true)
   press('ArrowRight')
   assert(input.step(.12))
   assert(c.rotation.y<-.15)
   events.dispatchEvent(new Event('blur'))
   assert(!input.step(.19))
   touch('KeyD',true)
   const move=(type:string,id:number,x:number)=>canvas.dispatchEvent(Object.assign(new Event(type),{pointerId:id,button:0,pointerType:'touch',clientX:x,clientY:10}))
   move('pointerdown',7,53)
   move('pointermove',5,313)
   assert(c.rotation.y>-.26)
   move('pointermove',7,221)
   assert(c.rotation.y< -1)
   move('lostpointercapture',7,221)
   assert(input.step(.12))
   assert(c.position.x>.01)
   assert(input.step(.12))
   enabled=false
   assert(!input.step(.12))
   enabled=true
   assert(!input.step(.12))
   input.dispose()
   press('KeyD')
   assert(!input.step(.12))
 } finally {
   input.dispose()
   Reflect.deleteProperty(globalThis,'window')
   Reflect.deleteProperty(globalThis,'HTMLInputElement')
 }
})
