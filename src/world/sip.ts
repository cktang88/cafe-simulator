import * as T from 'three'
import {amountLeft,contentsLeft,finishDrink} from './tableware'
import {atTable,type TableMoment} from './guestMotion'

const {smoothstep}=T.MathUtils

// Offsets to the seam of the lips in the animated head frame, measured
// on the game meshes. Eyeline alone is a poor predictor of chin length.
const lips=[
  [45,109],[44,115],[44,113],[45,112],
  [36,114],[37,116],[44,122],[47,129],
  [41,115],[38,116],[41,118],[38,116],
  [44,119],[43,121],[42,108],[36,115],
]

export function lipPoint(index:number){
  return new T.Vector3(lips[index][0],lips[index][1],0).multiplyScalar(.001)
}

export function drinking(root:T.Group,index:number,seed:number){
  const lip=lipPoint(index)
  const start=new T.Vector3(),end=new T.Vector3(),rim=new T.Vector3()
  const horizontal=new T.Vector3(1,0,0)
  const table=new T.Quaternion(),local=new T.Quaternion()
  const euler=new T.Euler()
  const state={
    grip:0,lift:0,drink:0,iced:false,size:1,
    at:new T.Vector3(),angle:new T.Quaternion(),mouth:new T.Vector3(),
  }
  let dish:T.Group|undefined,cup:T.Group|undefined
  let shadow:T.Object3D|undefined
  let clock=0,interrupted=false,from=1,to=1,swallow=false
  let atDesk=false
  function lower(){
    if(!cup)return
    cup.position.set(0,0,0)
    cup.quaternion.identity()
    if(shadow)shadow.visible=true
  }

  function prepare(dt:number,moment:TableMoment){
    const current=moment.drink
    if(dish!==current){
      lower()
      dish=current
      cup=dish?.getObjectByName('vessel') as T.Group|undefined
      state.iced=cup?.userData.iced??false
      state.size=dish?.scale.x??1
      shadow=state.iced?dish?.getObjectByName('glass-shadow'):undefined
      clock=0
      swallow=interrupted=false
      if(dish)finishDrink(dish,moment.visitProgress??0)
    }
    state.grip=state.lift=state.drink=0
    if(!cup||!dish)return
    const checking=moment.checking||moment.interrupted||!!moment.packing
    const action=moment.packing?.prop??moment.pastime
    atDesk=action==='laptop'||action==='read'
    const progress=moment.visitProgress??0
    const able=atTable(moment.furniture)&&!!action&&action!=='call'
    if(!able){
      finishDrink(dish,progress)
      swallow=false
      clock=0
      interrupted=false
      lower()
      return
    }

    const n=moment.member??0
    const delay=atDesk?6.3+4.2*seed:1.22+(moment.company?.94:2.63)*seed+4.71*n
    const interval=atDesk?17.3+5.1*seed:moment.company?Math.max(14,4.71*(moment.partySize??2)):12.2+5.3*seed
    // A guest puts the cup down to answer a question. They can finish a
    // sip already underway but won't start one in the middle of a reply.
    if(clock>=delay&&(interrupted||checking||progress>.924)){
      const phase=(clock-delay)%interval
      if(phase>.05&&phase<4.36&&!interrupted){
        clock=delay+(phase<.73?4.36-phase:phase<1.69?3.64-(phase-.73)*1.073:Math.max(phase,2.31))
        interrupted=true
      }else if(phase>=4.36||phase<.05){
        clock=0
        interrupted=false
      }
    }
    if(interrupted||(!checking&&progress<=.924))clock+=dt*(interrupted?1.7:1)
    if(clock<delay){
      lower()
      return
    }
    const t=(clock-delay)%interval
    state.grip=smoothstep(t,0,.68)*(1-smoothstep(t,3.69,4.36))
    state.lift=smoothstep(t,.73,1.69)*(1-smoothstep(t,2.61,3.64))
    state.drink=smoothstep(t,1.59,2.14)*(1-smoothstep(t,2.31,2.72))
    if(shadow)shadow.visible=state.lift<.032
    if(!state.grip){
      swallow=false
      lower()
      return
    }
    // The glass only empties at the lips. Estimate how many more
    // opportunities the guest will have using the simulated visit
    // duration, including the shorter last interval before departure.
    if(t<1.59&&amountLeft(dish)<.03){
      state.grip=state.lift=state.drink=0
      clock=0
      lower()
      return
    }
    if(t>=1.59&&t<2.69&&!swallow&&!interrupted){
      from=amountLeft(dish)
      const duration=interval*(moment.visitRate??.04)
      const last=moment.visitProgress!==undefined&&progress+duration>.908
      const next=Math.min(.828,progress+duration*.59)
      to=last?.02:Math.max(.078,Math.min(from-.11,1-.98*smoothstep(next,.03,.944)))
      swallow=true
    }
    if(swallow&&dt){
      const portion=T.MathUtils.lerp(from,to,smoothstep(t,1.66,2.32))
      contentsLeft(dish,Math.min(amountLeft(dish),portion))
    }
    // The saucer is anchored in the room. Express its position in the
    // moving actor's local frame so either side of a rotated table works.
    local.copy(root.quaternion).invert()
    table.multiplyQuaternions(local,dish.quaternion)
    start.subVectors(dish.position,root.position).applyQuaternion(local)
  }

  function move(head:T.Vector3,headRotation:T.Quaternion){
    if(!state.grip||!cup)return
    const {iced,lift,drink,size}=state
    state.mouth.copy(lip).applyQuaternion(headRotation).add(head)
    const tilt=-((iced?.185:.092)*lift+(iced?.24:.184)*drink)
    state.angle.setFromEuler(euler.set(tilt,.26-(iced?.862:.802)*lift,0,'XYZ'))
    rim.set(0,iced?.149:.075,iced?-.042:-.047).multiplyScalar(size)
      .applyAxisAngle(horizontal,tilt)
    end.subVectors(state.mouth,rim)
    state.at.lerpVectors(start,end,lift)
    // Lift vertically clear of the lip of the saucer before drawing the
    // cup in toward the drinker. Return it by the same shallow arc.
    const arc=Math.sin(Math.PI*lift)
    // Lead with the outside edge of the wrist when a laptop, open book
    // or its binding lies between the saucer and the guest.
    if(atDesk)state.at.x+=.053*arc
    state.at.z+=(atDesk?-.032:.067)*arc
    state.at.y+=.068*arc
    local.copy(table).invert()
    cup.position.subVectors(state.at,start).applyQuaternion(local).divideScalar(size)
    cup.quaternion.multiplyQuaternions(local,state.angle)
  }
  return {state,prepare,move}
}
