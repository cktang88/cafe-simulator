import type {Lens} from './lens'
import type {Object3D} from 'three'

type CameraRig=Pick<Lens,'camera'|'config'|'actors'>
type Subject=Object3D & {userData:{customer?:string;member?:number;activity?:string;rig?:string;seat?:string;furniture?:string}}
// A rotated bench can face the front window or a shelf. Try both
// shoulders before moving the lens closer, and look past other diners.
function tableAngle(actors:Object3D[],speaker:Subject,side:number,range:number){
 const {x,z}=speaker.position,yaw=speaker.rotation.y
 const preferred=side<0?-1:1
 let best=Infinity,angle=yaw,distance=range
 for(const sign of [preferred,-preferred])for(const turn of [.59,.38,.78]){
   const bearing=yaw+sign*turn,s=Math.sin(bearing),c=Math.cos(bearing)
   const radius=Math.min(range,
     Math.abs(s)<.001?range:((s>0?4.75:-4.36)-x)/s,
     Math.abs(c)<.001?range:((c>0?-.63:-7.74)-z)/c)
   const shorter=range-radius
   let score=2.5*shorter+Math.abs(turn-.59)+(sign===preferred?0:.24)
   // A vase at the center of a bistro table can hide a new water glass.
   if(speaker.userData.furniture==='bistro'&&sign<0)score+=turn*.51
   for(const other of actors){
     if(other===speaker||!other.userData.customer)continue
     const dx=other.position.x-x,dz=other.position.z-z
     const depth=dx*s+dz*c
     if(depth<.24||depth>radius+.18)continue
     const overlap=.39-Math.abs(dx*c-dz*s)
     if(overlap>0)score+=8*overlap
   }
   if(score<best){best=score;angle=bearing;distance=radius}
 }
 return {angle,distance}
}

// Keep the guest clear of the central door stile. People deeper in a
// queue are approached from beside the line so the lens never peers
// through the preceding customer's body.
function counterAngle(actors:Object3D[],speaker:Subject,offset:number){
 const {x,z}=speaker.position
 const atBar=z> -1.3
 // Retain a deliberate walk-up from either side of the guest.
 const favored=Math.abs(offset)>.31?offset:atBar?-.205:.67
 const preferred=Math.sign(favored)
 let best=Infinity,sx=0,sz=0
 for(const angle of [favored,preferred*.417,-preferred*.205,-preferred*.46,.89,-.89,.68,-.68]){
   const s=Math.sin(angle),c=Math.cos(angle)
   const range=atBar?Math.max(1.49,(.658-z)/Math.max(.67,c)):1.17
   const u=x+range*s,v=z+range*c
   if(!atBar&&v>-.627&&v<.659)continue
   if(Math.abs(u)>4.51||v< -7.62)continue
   let score=Math.abs(favored-angle)
   for(const a of actors){
     if(a===speaker||!a.userData.customer)continue
     const dx=a.position.x-x,dz=a.position.z-z
     const depth=dx*s+dz*c
     if(depth<.19||depth>range+.28)continue
     const overlap=.39-Math.abs(dx*c-dz*s)
     if(overlap>0)score+=18*overlap
   }
   if(score<best){best=score;sx=u;sz=v}
 }
 return {x:sx,z:sz}
}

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
   // A shallow phone has more usable room beside the slip than above it.
   // Keep this breakpoint and the receipt width in sync with conversation.css.
   const shortSide=h<=560&&w>h&&w>=460
   const narrow=!shortSide&&(w<741||h<=560)
   const tall=actor.userData.rig==='m'
   const fixture=actor.userData.furniture
   const lounge=seated&&(fixture==='bench'||fixture==='sofa')
   const index=Number(actor.userData.seat?.split('-')[1]??0)
   const inset=lounge?(fixture==='bench'?1-index:.5-index):0
   const yaw=actor.rotation.y
   const eye=actor.position.y+(seated?tall?1.344:1.269:tall?1.638:1.573)
   target.set(actor.position.x,eye-.066,actor.position.z)
   if(seated){
      // Approach from the same side as the player but keep a three-quarter
      // view of the speaker. A cross-table shot can hide another diner
      // directly behind the laptop and a side-on shot forces a neck twist.
      const side=(previous.position.x-target.x)*Math.cos(yaw)-(previous.position.z-target.z)*Math.sin(yaw)
      const {angle,distance}=tableAngle(l.actors.children,actor,side,lounge?1.75:1.48)
      from.set(target.x+Math.sin(angle)*distance,eye,target.z+Math.cos(angle)*distance)
      const reach=lounge?.437:.264
      const cross=inset*.235-(fixture==='stool'?.079:0)
      target.x+=reach*Math.sin(yaw)+cross*Math.cos(yaw)
      target.z+=reach*Math.cos(yaw)-cross*Math.sin(yaw)
      target.y=eye-(lounge?.286:.193)
   }else{
      const bearing=walking?Math.atan2(previous.position.x-target.x,previous.position.z-target.z):0
      const at=counterAngle(l.actors.children,actor,Math.max(-.93,Math.min(.93,bearing)))
      from.set(at.x,eye,at.z)
   }
   from.y=eye+(seated?.312:.049)
   c.position.copy(from)
   c.clearViewOffset()
   c.lookAt(target)
   const depth=target.distanceTo(from)
   const halfHeight=lounge?(narrow?1.43:Math.max(.80,1.18*h/w)):
     seated?(narrow?1.16:Math.max(.641,1.01*h/w)):narrow?.93:shortSide?.43:.568
   c.fov=Math.min(seated?92:narrow?72:57,Math.max(31,Math.atan(halfHeight/Math.max(.25,depth))*360/Math.PI))
   // Keep the face in the negative space of the reply slip.
   // The seated target is over the table, ahead of the guest. Keep the
   // near end of a long bench away from the left edge of a small phone.
   const x=shortSide?(Math.min(414,Math.max(270,w*.57))+8)/2-(seated?Math.min(22,w*.035):0):
     narrow?0:seated?Math.min(w*.235,253):Math.min(w*.21,230)
   const y=narrow?h*(h<=560?.295:.253):h*(seated?.034:.067)
   c.setViewOffset(w,h,x,y,w,h)
   c.updateProjectionMatrix()
   l.config.focus.value=depth
   l.config.aperture.value=2.18
   return true
 }
 return {frame,restore,get speaker(){return current}}
}
