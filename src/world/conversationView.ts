import type {Lens} from './lens'
import type {Object3D} from 'three'

type CameraRig=Pick<Lens,'camera'|'config'|'actors'>
type Subject=Object3D & {userData:{customer?:string;member?:number;activity?:string;rig?:string}}
/** Hold a conversational composition for the active speaker without losing
 * where the owner left their feet. Restore the view even after rotating a
 * phone or switching between a barista interaction and a table visit. */
export function conversationView(l:CameraRig){
 const c=l.camera
 const previous=c.clone()
 const from=c.position.clone(),target=c.position.clone()
 let current='',width=0,height=0,active=false,aperture=0,focus=0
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
   if(current===name&&width===w&&height===h)return false
   if(!active){
     previous.copy(c)
     aperture=l.config.aperture.value
     focus=l.config.focus.value
   }
   current=name
   width=w;height=h
   active=true
   const seated=pose==='seated'
   const narrow=w<741||h<=560
   const tall=actor.userData.rig==='m'
   const distance=seated?1.21:1.42
   const yaw=actor.rotation.y
   const eye=actor.position.y+(seated?tall?1.229:1.16:tall?1.638:1.573)
   target.set(actor.position.x,eye-.066,actor.position.z)
   // At a table, lean in from the aisle the player chose. At a till the
   // cashier faces the paying guest squarely, including in wide queues.
   if(seated||walking){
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
   c.fov=Math.min(narrow?72:57,Math.max(31,Math.atan((narrow?.93:.568)/Math.max(.25,depth))*360/Math.PI))
   // Keep the face in the negative space of the reply slip.
   const x=narrow?0:Math.min(w*.21,230)
   const y=narrow?h*(h<=560?.295:.253):h*.067
   c.setViewOffset(w,h,x,y,w,h)
   c.updateProjectionMatrix()
   l.config.focus.value=depth
   l.config.aperture.value=2.18
   return true
 }
 return {frame,restore}
}
