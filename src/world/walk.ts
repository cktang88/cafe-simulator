import * as T from 'three'
import {vec} from './build'
import {backroom} from './room'

export function walk(canvas:HTMLCanvasElement,camera:T.PerspectiveCamera,room:string,colliders:T.Box3[],active:()=>boolean){
 const keys=new Set<string>()
 let changed=false,press=false,x=0,y=0
 const key=(e:KeyboardEvent)=>{
 if(!active()||e.target instanceof HTMLInputElement)return
 if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
   e.preventDefault()
   keys.add(e.code)
 }
 }
 const up=(e:KeyboardEvent)=>keys.delete(e.code)
 const blur=()=>{keys.clear();press=false}
 const down=(e:PointerEvent)=>{
   if(!active())return
   press=true;x=e.clientX;y=e.clientY
   canvas.setPointerCapture(e.pointerId)
 }
 const drag=(e:PointerEvent)=>{
   if(!active()||!press)return
   camera.rotation.y-=(e.clientX-x)*.004
   camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-(e.clientY-y)*.004,-1.29,1.16)
   x=e.clientX;y=e.clientY;changed=true
 }
 const dir=vec(0,0,0)
 const left=vec(0,0,0)
 const pos=vec(0,0,0)
 const back=backroom(room)
 const blocks=colliders.map(box=>box.clone().expandByScalar(.154))
 function step(dt:number){
   if(!active()){blur();return false}
   const w=+(keys.has('KeyW')||keys.has('ArrowUp'))- +(keys.has('KeyS')||keys.has('ArrowDown'))
   const a=+(keys.has('KeyA')||keys.has('ArrowLeft'))- +(keys.has('KeyD')||keys.has('ArrowRight'))
   if(a||w){
     camera.getWorldDirection(dir)
     dir.y=0;dir.normalize()
     left.set(dir.z,0,-dir.x)
     dir.multiplyScalar(w).addScaledVector(left,a).normalize().multiplyScalar(Math.min(.11,dt*1.87))
     const p=camera.position
     for(const k of ['x','z'] as const){
       pos.copy(p);pos[k]+=dir[k]
       if(Math.abs(pos.x)>(back?2.21:4.65)||pos.z<(back?-2.19:-7.61)||pos.z>(back?2.2:4.02))continue
       if(blocks.some(b=>pos.x>=b.min.x&&pos.x<=b.max.x&&pos.z>=b.min.z&&pos.z<=b.max.z))continue
       p[k]=pos[k];changed=true
     }
   }
   const update=changed;changed=false;return update
 }
 const custom=(e:Event)=>{
   const {key,held}=(e as CustomEvent).detail
   if(held)keys.add(key);else keys.delete(key)
 }
 window.addEventListener('keydown',key)
 window.addEventListener('keyup',up)
 window.addEventListener('blur',blur)
 window.addEventListener('walk-key',custom)
 canvas.addEventListener('pointerdown',down)
 canvas.addEventListener('pointermove',drag)
 canvas.addEventListener('lostpointercapture',blur)
 return {step,dispose:()=>{
   window.removeEventListener('keydown',key)
   window.removeEventListener('keyup',up)
   window.removeEventListener('blur',blur)
   window.removeEventListener('walk-key',custom)
   canvas.removeEventListener('pointerdown',down)
   canvas.removeEventListener('pointermove',drag)
   canvas.removeEventListener('lostpointercapture',blur)
 }}
}
