import {walkInput,type Action} from './walkInput'
import {MathUtils,Vector3,type Box3,type PerspectiveCamera} from 'three'

export function walk(canvas:HTMLCanvasElement,camera:PerspectiveCamera,room:string,colliders:Box3[],active:()=>boolean,clock=()=>performance.now()){
 const input=walkInput(canvas,active,clock)
 const move=walker(camera,room,colliders)
 return {step:()=>move(input.take()),dispose:input.dispose}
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
