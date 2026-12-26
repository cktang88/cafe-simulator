import type {Lens} from './lens'
import type {Object3D} from 'three'

type CameraRig=Pick<Lens,'camera'|'config'|'actors'>
type Subject=Object3D & {userData:{customer?:string;member?:number;activity?:string;rig?:string;seat?:string;furniture?:string}}
/** Hold a conversational composition for the active speaker without losing
 * where the owner left their feet. Restore the view even after rotating a
 * phone or switching between a barista interaction and a table visit. */
export function conversationView(l:CameraRig){
 const c=l.camera
 const previous=c.clone()
 const from=c.position.clone(),target=c.position.clone()
 let current='',stage='',width=0,height=0,active=false,aperture=0,focus=0
 function restore(){
   if(!active)return false
   const aspect=c.aspect
   c.copy(previous)
   c.aspect=aspect
   c.updateProjectionMatrix()
   l.config.focus.value=focus
   l.config.aperture.value=aperture
   active=false
   current=''
   return true
 }
 function frame(name:string|undefined,w:number,h:number,walking:boolean){
   if(!name)return restore()
   const actor=l.actors.children.find((o:Subject)=>o.userData.customer===name&&o.userData.member===0)
   const pose=actor?.userData.activity
   if(!actor||pose!=='seated'&&pose!=='waiting')return restore()
   if(current===name&&stage===pose&&width===w&&height===h)return false
   if(!active){
     previous.copy(c)
     aperture=l.config.aperture.value
     focus=l.config.focus.value
   }
   current=name
   stage=pose
   width=w;height=h
   active=true
   const seated=pose==='seated'
   const narrow=w<741||h<=560
   const tall=actor.userData.rig==='m'
   const fixture=actor.userData.furniture
   const lounge=seated&&(fixture==='bench'||fixture==='sofa')
   const index=Number(actor.userData.seat?.split('-')[1]??0)
   const inset=lounge?(fixture==='bench'?1-index:.5-index):0
   const distance=lounge?1.75:seated?1.48:1.42
   const yaw=actor.rotation.y
   const eye=actor.position.y+(seated?tall?1.344:1.269:tall?1.638:1.573)
   target.set(actor.position.x,eye-.066,actor.position.z)
   // At a table, lean in from the aisle the player chose. At a till the
   // cashier faces the paying guest squarely, including in wide queues.
   if(seated){
      // Approach from the same side as the player but keep a three-quarter
      // view of the speaker. A cross-table shot can hide another diner
      // directly behind the laptop and a side-on shot forces a neck twist.
      const side=(previous.position.x-target.x)*Math.cos(yaw)-(previous.position.z-target.z)*Math.sin(yaw)
      const angle=yaw+(side<0?-.59:.59)
      from.set(target.x+Math.sin(angle)*distance,eye,target.z+Math.cos(angle)*distance)
      const reach=lounge?.437:.264
      const cross=inset*.235-(fixture==='stool'?.079:0)
      target.x+=reach*Math.sin(yaw)+cross*Math.cos(yaw)
      target.z+=reach*Math.cos(yaw)-cross*Math.sin(yaw)
      target.y=eye-(lounge?.286:.193)
   }else if(walking){
      from.subVectors(previous.position,target)
      const radius=Math.max(.01,Math.hypot(from.x,from.z))
      from.multiplyScalar(Math.min(1,distance/radius))
      from.add(target)
   }else{
      from.set(target.x+Math.sin(yaw)*distance+.08,eye,target.z+distance)
      from.z=Math.max(.665,from.z)
   }
   from.y=eye+(seated?.312:.049)
   c.position.copy(from)
   c.clearViewOffset()
   c.lookAt(target)
   const depth=target.distanceTo(from)
   const halfHeight=lounge?(narrow?1.43:Math.max(.80,1.18*h/w)):
     seated?(narrow?1.16:Math.max(.641,1.01*h/w)):narrow?.93:.568
   c.fov=Math.min(seated?92:narrow?72:57,Math.max(31,Math.atan(halfHeight/Math.max(.25,depth))*360/Math.PI))
   // Keep the face in the negative space of the reply slip.
   const x=narrow?0:seated?Math.min(w*.235,253):Math.min(w*.21,230)
   const y=narrow?h*(h<=560?.295:.253):h*(seated?.034:.067)
   c.setViewOffset(w,h,x,y,w,h)
   c.updateProjectionMatrix()
   l.config.focus.value=depth
   l.config.aperture.value=2.18
   return true
 }
 return {frame,restore,get speaker(){return current}}
}
