import {MathUtils,Vector3,type Box3,type PerspectiveCamera} from 'three'

const controls=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
export type Action={dt:number;forward:number;strafe:number;yaw:number;pitch:number}

export function walk(canvas:HTMLCanvasElement,camera:PerspectiveCamera,room:string,colliders:Box3[],active:()=>boolean,clock=()=>performance.now()){
 const input=walkInput(canvas,active,clock)
 const move=walker(camera,room,colliders)
 return {step:()=>move(input.take()),dispose:input.dispose}
}

// Sample in the browser on each transition. The renderer can be busy
// for several frames without losing a complete press and release.
export function walkInput(canvas:HTMLCanvasElement,active:()=>boolean,clock=()=>performance.now()){
 const keys=new Set<string>(),touches=new Set<string>()
 const path:Action[]=[]
 let press:number|undefined,x=0,y=0
 const held=(code:string)=>Number(keys.has(code)||touches.has(code))
 let last=clock()
 // Sample before any key or pointer transition. A complete step may fit
 // between two rendered frames. Defer camera changes until the room has
 // applied its new view and restored any previous conversation.
 function sample(){
   const now=clock(),dt=Math.max(0,(now-last)/1000)
   last=now
   if(!dt||!keys.size&&!touches.size)return
   const forward=held('KeyW')-held('KeyS'),strafe=held('KeyA')-held('KeyD')
   const yaw=held('ArrowLeft')-held('ArrowRight'),pitch=held('ArrowUp')-held('ArrowDown')
   if(forward||strafe||yaw||pitch)path.push({dt,forward,strafe,yaw,pitch})
 }
 function reset(){
   keys.clear();touches.clear();press=undefined
   path.length=0;last=clock()
 }
 const key=(e:KeyboardEvent)=>{
   if(!active()||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.target instanceof HTMLInputElement)return
   if(!controls.includes(e.code))return
   e.preventDefault()
   if(keys.has(e.code))return
   sample()
   keys.add(e.code)
 }
 const up=(e:KeyboardEvent)=>{
   if(!keys.has(e.code))return
   sample()
   keys.delete(e.code)
 }
 const custom=(e:Event)=>{
   const {key,held}=(e as CustomEvent).detail
   if(!active()){reset();return}
   sample()
   if(held)touches.add(key);else touches.delete(key)
 }
 const down=(e:PointerEvent)=>{
   if(!active()||press!==undefined||e.button!==0)return
   press=e.pointerId;x=e.clientX;y=e.clientY
   canvas.setPointerCapture(e.pointerId)
 }
 const end=(e:PointerEvent)=>{if(e.pointerId===press)press=undefined}
 const drag=(e:PointerEvent)=>{
   if(!active()||e.pointerId!==press)return
   sample()
   const scale=e.pointerType==='touch'?.0062:.004
   path.push({dt:0,forward:0,strafe:0,yaw:(x-e.clientX)*scale,pitch:(y-e.clientY)*scale})
   x=e.clientX;y=e.clientY
 }
 window.addEventListener('keydown',key)
 window.addEventListener('keyup',up)
 window.addEventListener('blur',reset)
 window.addEventListener('walk-key',custom)
 canvas.addEventListener('pointerdown',down)
 canvas.addEventListener('pointermove',drag)
 canvas.addEventListener('lostpointercapture',end)
 function take(){
   if(!active()){reset();return []}
   sample()
   return path.splice(0)
 }
 return {take,dispose:()=>{
   window.removeEventListener('keydown',key)
   window.removeEventListener('keyup',up)
   window.removeEventListener('blur',reset)
   window.removeEventListener('walk-key',custom)
   canvas.removeEventListener('pointerdown',down)
   canvas.removeEventListener('pointermove',drag)
   canvas.removeEventListener('lostpointercapture',end)
 }}
}

export function walker(camera:PerspectiveCamera,room:string,colliders:Box3[]){
 const dir=new Vector3(),left=new Vector3(),pos=new Vector3()
 const back=room==='kitchen'||room==='stock'
 const blocks=colliders.map(box=>box.clone().expandByScalar(.154))
 return (path:Action[])=>{
   if(!path.length)return false
   // After a driver stall bound the blind step to just over a metre.
   // Preserve the order and relative lengths of short steps and turns.
   const scale=Math.min(1,.56/path.reduce((sum,a)=>sum+a.dt,0))
   let changed=false
   const turn=(dx:number,dy:number)=>{
     camera.rotation.y+=dx
     camera.rotation.x=MathUtils.clamp(camera.rotation.x+dy,-1.29,1.16)
     changed=true
   }
   for(const action of path){
     const {yaw,pitch,forward,strafe}=action
     if(!action.dt){turn(yaw,pitch);continue}
     const duration=action.dt*scale
     const steps=Math.ceil(duration*60),dt=duration/steps
     for(let i=0;i<steps;i++){
       if(yaw||pitch)turn(yaw*dt*1.89,pitch*dt*1.42)
       if(!forward&&!strafe)continue
       camera.getWorldDirection(dir)
       dir.y=0;dir.normalize()
       left.set(dir.z,0,-dir.x)
       dir.multiplyScalar(forward).addScaledVector(left,strafe).normalize().multiplyScalar(dt*1.87)
       const p=camera.position
       for(const k of ['x','z'] as const){
         if(!dir[k])continue
         pos.copy(p);pos[k]+=dir[k]
         if(Math.abs(pos.x)>(back?2.21:4.65)||pos.z<(back?-2.19:-7.61)||pos.z>(back?2.2:4.02))continue
         if(blocks.some(b=>pos.x>=b.min.x&&pos.x<=b.max.x&&pos.z>=b.min.z&&pos.z<=b.max.z))continue
         p[k]=pos[k];changed=true
       }
     }
   }
   return changed
 }
}
