import * as T from 'three'
import type {Lens} from './lens'
import {atCase,type ServiceView} from './serviceView'

type Rig=Pick<Lens,'camera'|'config'>
type Station=ServiceView|''

export const operatorView=(v:Station)=>v==='groups'||v==='payment'||v==='bench'||v==='motor'||atCase(v)

// Leave the UI, ticket and simulation on their original clock. Only
// interpolate the short settling motion of a first-person camera. The
// rear rail is a half turn away. Avoid a full spin in a fraction of a
// second by cutting to the end of that turn and easing into the new mark.
export function serviceMove(l:Rig){
  const c=l.camera
  const from=new T.PerspectiveCamera(),to=new T.PerspectiveCamera()
  const forward=new T.Vector3(),lateral=new T.Vector3()
  const up=new T.Vector3(0,1,0)
  const turn=new T.Quaternion()
  let last:Station='',start=0,duration=0,step=0
  let focus=0,goal=0
  function reset(){
    last=''
    duration=0
  }
  function change(next:Station,ms:number,move:boolean,frame:()=>void){
    const travel=move&&last&&next&&next!==last&&(operatorView(last)||operatorView(next))
    last=next
    duration=0
    if(!travel){
      frame()
      return
    }
    from.copy(c)
    focus=l.config.focus.value
    frame()
    to.copy(c)
    goal=l.config.focus.value
    start=ms
    const distance=to.position.distanceTo(from.position)
    const arc=from.quaternion.angleTo(to.quaternion)
    if(distance<=.88&&arc<.6){
      step=distance
      duration=115+73*distance
    }else{
      // Enter the frame from the side of the previous task. Keep this
      // bounded so the tray, tools and guest remain clear of the receipt.
      forward.set(0,0,1).applyQuaternion(to.quaternion)
      lateral.crossVectors(up,forward).normalize()
      const sign=Math.sign(from.position.sub(to.position).dot(lateral))
      from.copy(to)
      from.position.addScaledVector(lateral,sign*.064).addScaledVector(forward,.044)
      from.quaternion.premultiply(turn.setFromAxisAngle(up,-sign*.026))
      from.fov+=1.1
      focus=goal+.047
      step=.12
      duration=141
    }
  }
  function advance(ms:number,move:boolean){
    if(!duration)return false
    const t=move?T.MathUtils.clamp((ms-start)/duration,0,1):1
    if(t===1){
      c.copy(to)
      l.config.focus.value=goal
      duration=0
      return true
    }
    const w=1-(1-t)**3
    c.position.lerpVectors(from.position,to.position,w)
    c.position.y+=.021*step*Math.sin(Math.PI*w)
    c.quaternion.slerpQuaternions(from.quaternion,to.quaternion,w)
    c.fov=T.MathUtils.lerp(from.fov,to.fov,w)
    const view=c.view,a=from.view,b=to.view
    if(view&&a&&b){
      view.offsetX=T.MathUtils.lerp(a.offsetX,b.offsetX,w)
      view.offsetY=T.MathUtils.lerp(a.offsetY,b.offsetY,w)
    }
    l.config.focus.value=T.MathUtils.lerp(focus,goal,w)
    c.updateProjectionMatrix()
    return true
  }
  return {change,advance,reset,get moving(){return !!duration}}
}
