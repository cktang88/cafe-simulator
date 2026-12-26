import * as T from 'three'
import {character} from '../sim/dialogue'
import {preferenceRoll} from '../sim/house'
import {batch,box,cyl,mat} from './build'
import {fingers,handAxes,sleeve} from './guestHands'
import type {TableMoment} from './guestMotion'
import type {GuestLook} from './guestPose'
import {guestProp} from './guestProps'
import {limb} from './limb'

const {smoothstep,damp}=T.MathUtils
const {sin,cos}=Math
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
type Waiting=TableMoment & {
  customer?:string; activity?:string; task?:string; patience?:number; ready?:boolean
}

function wristwatch(bone:T.Object3D,rig:string){
  const group=new T.Group()
  group.name='wristwatch'
  const steel=mat(0xbfa288,.3,.76),strap=mat(0x372820),dial=mat(0xd7c7a6)
  const radius=rig==='f'?.038:.041
  cyl(group,strap,0,0,0,radius,.021,radius,14).rotation.z=Math.PI/2
  cyl(group,steel,0,-radius,0,.019,.008,.019,20)
  cyl(group,dial,0,-radius-.0041,0,.016,.0005,.016,20)
  box(group,strap,0,-radius-.0046,.004,.0015,.0005,.013)
  box(group,strap,-.005,-radius-.0046,0,.011,.0005,.0015)
  group.position.x=-.038
  bone.add(batch(group))
  return group
}

export function queuePose(actor:T.Group,rig:string,id:number){
  const tall=rig==='m'
  const spine=actor.getObjectByName('Spine')!,shoulders=actor.getObjectByName('Spine1')!
  const screen=v(0,0,0),rotation=new T.Quaternion(),euler=new T.Euler()
  const grip=handAxes(v(.301,.96,-.204),v(.203,0,-1))
  const offset=v(-.042,-.105,tall?.055:.0505)
  let visitor='',tone:ReturnType<typeof character>='easygoing',phase=0
  let weight=0,check=0,call=0,speak=0,fold=0
  let device:T.Group|undefined,watch:T.Group|undefined
  // Three skips writing a captured track if consecutive samples match.
  // Put the unmodified capture back before the next mixer update, or a
  // long, still pose can accumulate a shoulder turn on every frame.
  const captured:{bone:T.Object3D;angle:T.Quaternion}[]=[]
  actor.traverse(bone=>{
    if(bone===spine||bone===shoulders||/^[LR](UpperArm|Forearm|Hand|Finger)/.test(bone.name))
      captured.push({bone,angle:bone.quaternion.clone()})
  })
  let applied=false
  const restore=()=>{
    if(!applied)return
    for(const {bone,angle} of captured)bone.quaternion.copy(angle)
    applied=false
  }

  const arms=['L','R'].map((side,i)=>{
    const s=i?-1:1
    const bend=limb(actor,side+'UpperArm',side+'Forearm',side+'Hand')
    const curl=fingers(actor,side,s),untwist=sleeve(actor,side)
    const wrist=actor.getObjectByName(side+'Hand')!
    const goal=v(0,0,0),target=v(0,0,0),pole=v(0,0,0),hand=new T.Quaternion()
    const across=handAxes(v(-s,.14,-.23),v(-s*.21,-.32,-1))
    const open=handAxes(v(-s*.32,.29,1),v(-s*.67,.69,-.27))
    const relaxed=handAxes(v(-s*.22,-.91,.24),v(-s,0,-.28))
    const read=handAxes(v(-.74,.13,.64),v(-.16,-.84,.41))
    const angle=new T.Quaternion()
    return (time:number)=>{
      const t=time+phase
      const breath=.006*cos(t*1.76)
      const lift=breath+(tall?.048:0)
      pole.set(.76*s,-.37,-1)
      let shape:'chat'|'phone'|'rest'='rest'
      // Keep one hand near the pocket. Angle the other forwards so
      // a small conversational gesture doesn't have to start at the hip.
      const loose=i?.17:.76
      let pose=weight*(1-loose*(1-fold)*(1-check)*(1-smoothstep(speak,.03,.44)))
      goal.set(s*(tall?.233:.206),.947+lift+.018*sin(1.32*t+s),.09+.012*cos(t))
      hand.copy(relaxed)
      // Stagger the forearms vertically, wrists crossing just ahead of
      // the jacket. At the end of the reach the fingertips curl in.
      if(fold>.001){
        target.set(-s*.011,1.122+lift+s*.052,.22+.014*s)
        goal.lerp(target,fold)
        hand.slerp(across,fold)
        pole.lerp(target.set(1.21*s,-1,-.14),fold)
      }
      if(!i){
        target.set(.122,1.154+lift,.269+.008*sin(t))
        goal.lerp(target,check)
        hand.slerp(read,check)
        if(check>.02&&!watch)watch=wristwatch(wrist,rig)
        if(watch)watch.visible=true
      }
      if(i&&call>.001){
        // Attach the actual handset to the wrist. During a transition the
        // device follows the fingers even before the elbow reaches its aim.
        if(!device){
          device=guestProp('phone',id)
          device.name='line-phone'
          device.quaternion.copy(grip).invert()
          device.position.copy(offset).negate().applyQuaternion(device.quaternion)
          wrist.add(device)
        }
        target.copy(offset).applyQuaternion(rotation).add(screen)
        goal.lerp(target,call)
        hand.slerp(angle.multiplyQuaternions(rotation,grip),call)
        pole.lerp(target.set(-.32,-1,-.16),call)
        shape='phone'
        pose=weight
      }
      if(device)device.visible=call*weight>.28
      if(speak>.001){
        const emphasis=speak*(i?.12:1)
        const beat=.5+.5*sin(t*4.71)
        target.set(s*(.138+.035*sin(t*2.93)),1.143+lift+.071*beat,.282+.045*beat)
        goal.lerp(target,emphasis)
        hand.slerp(open,emphasis)
        if(emphasis>.23)shape='chat'
      }
      bend(pose,goal,pole,hand)
      untwist(pose,i===1&&call>.02)
      curl(pose,shape,time,shape==='rest'?.55+.4*fold:0)
    }
  })

  function pose(dt:number,time:number,data:Waiting,look:GuestLook){
    const waitingHere=data.task==='line'&&data.activity==='waiting'
    const step=(value:number,target:number)=>dt?damp(value,target,7.2,dt):target
    weight=step(weight,waitingHere?1:0)
    if(!data.customer||weight<.012||data.activity==='lowering'||data.activity==='seated'){
      if(device)device.visible=false
      if(watch)watch.visible=false
      weight=check=call=speak=fold=0
      return
    }
    if(visitor!==data.customer){
      visitor=data.customer
      tone=character({customer:visitor})
      phase=preferenceRoll(visitor,54)*Math.PI*2
    }
    for(const {bone,angle} of captured)angle.copy(bone.quaternion)
    applied=true
    const waiting=!data.main&&!data.ready
    const hurry=tone==='brisk'||(data.patience??1)<.36
    const mobile=waiting&&!hurry&&(tone==='reserved'||tone==='easygoing')
    const folded=tone==='particular'||tone==='reserved'||tone==='chatty'&&waiting
    const checkTime=hurry&&!data.ready&&!data.reply
      ?smoothstep(sin(time*.93+phase),.34,.81):0
    const talk=data.replyStrength??0
    const engaged=data.reply==='chat'&&data.engaged
    const present=data.main&&!data.ready
    const speaking=present?(.65+.23*sin(time*2.53))*(tone==='chatty'?1:.81):0
    check=step(check,checkTime)
    call=step(call,mobile?1:0)
    fold=step(fold,folded&&!mobile?1:0)
    speak=step(speak,(1-check)*(data.reply?talk*(engaged?1:.54):speaking))

    const t=time+phase
    // Sway above planted feet and let the recorded hips keep their own
    // timing. The shoulder line turns towards the active hand.
    spine.rotateZ(weight*(.046+.066*speak+.04*call))
    spine.rotateY(weight*(.052*sin(.82*t)+(id%2?.038:-.038)))
    shoulders.rotateX(weight*(.083*sin(.627*t)+.13*speak-.107*call))
    if(call>.001){
      screen.set(-.116+.009*sin(1.82*t),tall?1.374:1.308,.31+.008*cos(1.17*t))
      rotation.setFromEuler(euler.set(.872+.055*cos(t*1.3),-.067,.056,'YXZ'))
      look.target.copy(screen)
    }else if(check>.001)look.target.set(.107,tall?1.259:1.206,.235)
    const glance=1-.87*smoothstep(sin(t*1.051),.56,.94)
    look.down=weight*Math.max(check,call*glance)
    for(const arm of arms)arm(time)
  }
  return {pose,restore}
}
