const controls=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
export type Action={dt:number;forward:number;strafe:number;yaw:number;pitch:number}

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

