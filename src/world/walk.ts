import {MathUtils,Vector3,type Box3,type PerspectiveCamera} from 'three'

const controls=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
export function walk(canvas:HTMLCanvasElement,camera:PerspectiveCamera,room:string,colliders:Box3[],active:()=>boolean){
 const keys=new Set<string>()
 const touches=new Set<string>()
 let changed=false,press:number|undefined,x=0,y=0
 const key=(e:KeyboardEvent)=>{
   if(!active()||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.target instanceof HTMLInputElement)return
   if(controls.includes(e.code)){
     e.preventDefault()
     keys.add(e.code)
   }
 }
 const up=(e:KeyboardEvent)=>keys.delete(e.code)
 const blur=()=>{keys.clear();touches.clear();press=undefined}
 const down=(e:PointerEvent)=>{
   if(!active()||press!==undefined||e.button!==0)return
   press=e.pointerId;x=e.clientX;y=e.clientY
   canvas.setPointerCapture(e.pointerId)
 }
 const end=(e:PointerEvent)=>{if(e.pointerId===press)press=undefined}
 const turn=(dx:number,dy:number)=>{
   camera.rotation.y+=dx
   camera.rotation.x=MathUtils.clamp(camera.rotation.x+dy,-1.29,1.16)
   changed=true
 }
 const drag=(e:PointerEvent)=>{
   if(!active()||e.pointerId!==press)return
   const sensitivity=e.pointerType==='touch'?.0062:.004
   turn((x-e.clientX)*sensitivity,(y-e.clientY)*sensitivity)
   x=e.clientX;y=e.clientY
 }
 const dir=new Vector3(),left=new Vector3(),pos=new Vector3()
 const back=room==='kitchen'||room==='stock'
 const blocks=colliders.map(box=>box.clone().expandByScalar(.154))
 const held=(code:string)=>Number(keys.has(code)||touches.has(code))
 function step(dt:number){
   if(!active()){blur();changed=false;return false}
   // Subdivide slower frames to preserve normal gait and avoid clipping
   // through corners, even while a software renderer is catching up.
   const elapsed=Math.min(dt,.25)
   const yaw=held('ArrowLeft')-held('ArrowRight')
   const pitch=held('ArrowUp')-held('ArrowDown')
   if(yaw||pitch)turn(yaw*elapsed*1.89,pitch*elapsed*1.42)
   const w=held('KeyW')-held('KeyS'),a=held('KeyA')-held('KeyD')
   if(a||w){
     camera.getWorldDirection(dir)
     dir.y=0;dir.normalize()
     left.set(dir.z,0,-dir.x)
     const steps=Math.max(1,Math.ceil(elapsed*1.87/.09))
     dir.multiplyScalar(w).addScaledVector(left,a).normalize().multiplyScalar(elapsed*1.87/steps)
     const p=camera.position
     for(let i=0;i<steps;i++)for(const k of ['x','z'] as const){
       if(!dir[k])continue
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
   if(held&&active())touches.add(key);else touches.delete(key)
 }
 window.addEventListener('keydown',key)
 window.addEventListener('keyup',up)
 window.addEventListener('blur',blur)
 window.addEventListener('walk-key',custom)
 canvas.addEventListener('pointerdown',down)
 canvas.addEventListener('pointermove',drag)
 canvas.addEventListener('lostpointercapture',end)
 return {step,dispose:()=>{
   window.removeEventListener('keydown',key)
   window.removeEventListener('keyup',up)
   window.removeEventListener('blur',blur)
   window.removeEventListener('walk-key',custom)
   canvas.removeEventListener('pointerdown',down)
   canvas.removeEventListener('pointermove',drag)
   canvas.removeEventListener('lostpointercapture',end)
 }}
}
