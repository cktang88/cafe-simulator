import {carryPose} from './carryPose'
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
  customer?:string; activity?:string; task?:string; patience?:number; ready?:boolean; checking?:boolean; speech?:number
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
  let carry:ReturnType<typeof carryPose>|undefined
  const spine=actor.getObjectByName('Spine')!,shoulders=actor.getObjectByName('Spine1')!
  const screen=v(0,0,0),rotation=new T.Quaternion(),euler=new T.Euler()
  const grip=handAxes(v(.301,.96,-.204),v(.203,0,-1))
  const offset=v(-.042,-.105,tall?.055:.0505)
  let visitor='',tone:ReturnType<typeof character>='easygoing',phase=0
  let weight=0,check=0,call=0,speak=0,fold=0,turn=0,dominant=1
  let device:T.Group|undefined,watch:T.Group|undefined
  // Three skips writing a captured track if consecutive samples match.
  // Put the unmodified capture back before the next mixer update, or a
  // long, still pose can accumulate a shoulder turn on every frame.
  const captured:{bone:T.Object3D;angle:T.Quaternion;waiting?:T.Quaternion}[]=[]
  actor.traverse(bone=>{
    if(bone===spine||bone===shoulders||/^[LR](UpperArm|Forearm|Hand|Finger)/.test(bone.name))
      captured.push({bone,angle:bone.quaternion.clone()})
  })
  let applied=false
  const restore=()=>{
    if(!applied)return
    const arriving=actor.parent?.userData.carry?.userData.collect
    for(const state of captured){
      if(arriving)state.waiting??=state.bone.quaternion.clone()
      else state.waiting=undefined
      state.bone.quaternion.copy(state.angle)
    }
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
    const relaxed=handAxes(v(-s*.135,-.95,.18),v(-s,0,-.26))
    const read=handAxes(v(-.74,.13,.64),v(-.16,-.84,.41))
    const angle=new T.Quaternion()
    const gesturingElbow=v(.445*s,-.62,-1)
    return (time:number)=>{
      const t=time+phase
      const breath=.006*cos(t*1.76)
      const lift=breath+(tall?.048:0)
      const forward=s===dominant
      pole.set((forward?.295:.151)*s,-.39,-1)
      let shape:'chat'|'phone'|'rest'='rest'
      // The inactive wrist hangs below the jacket pocket with a soft
      // elbow. Only one forearm lifts for a short conversational beat.
      // The lower hand is tucked under the opposite sleeve. Let the upper
      // hand make the small gesture so the thumb never cuts through the cuff.
      const emphasis=speak*T.MathUtils.lerp(forward?1:.034,i?0:.65,fold)
      const lateral=tall?.252:.224
      const height=(forward?.909:.831)+lift+.009*sin(1.32*t+s)
      const reach=(forward?.133:.074)+.014*cos(t)-s*.154*turn
      goal.set(s*lateral,height,reach)
      hand.copy(relaxed)
      // Stagger the forearms vertically, wrists crossing just ahead of
      // the jacket. At the end of the reach the fingertips curl in.
      if(fold>.001){
        target.set(-s*.011,1.122+lift+s*.058,.22+.014*s)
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
      }
      if(device)device.visible=call*weight>.28
      if(speak>.001){
        const beat=.5+.5*sin(t*4.71)
        target.set(s*(.163+.048*sin(t*2.93)),1.125+lift+.095*beat,.261+.052*beat)
        pole.lerp(gesturingElbow,emphasis)
        goal.lerp(target,emphasis)
        hand.slerp(open,emphasis)
        if(emphasis>.23)shape='chat'
      }
      bend(weight,goal,pole,hand)
      untwist(weight,i===1&&call>.02)
      curl(weight,shape,time,shape==='rest'?.55+.4*fold:0)
    }
  })

  function pose(dt:number,time:number,data:Waiting,look:GuestLook){
    const waitingHere=data.task==='line'&&data.activity==='waiting'
    const step=(value:number,target:number)=>dt?damp(value,target,7.2,dt):target
    weight=step(weight,waitingHere?1:0)
    if(data.carry){
      // Save the mixer pose just as for the line gestures. This also lets
      // a diner put the carrier down without retaining a locked wrist.
      for(const {bone,angle} of captured)angle.copy(bone.quaternion)
      applied=true
      if(device)device.visible=false
      if(watch)watch.visible=false
      weight=check=call=speak=fold=0
      carry??=carryPose(actor,rig)
      const handoff=data.carry.userData.collect
      if(handoff){
        const t=handoff.age
        const lean=smoothstep(t,0,.33)*(1-smoothstep(t,.487,.826))
        spine.rotateZ(lean*.191)
        shoulders.rotateZ(lean*.127)
        look.target.copy(handoff.local)
        look.down=lean*.9
      }
      carry(data.carry,time)
      if(handoff&&handoff.age<.356){
        const amount=1-smoothstep(handoff.age,0,.35)
        for(const {bone,waiting} of captured)if(waiting)bone.quaternion.slerp(waiting,amount)
      }
      return
    }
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
      dominant=preferenceRoll(visitor,67)<.47?1:-1
      const twist=tone==='reserved'?.195:tone==='particular'?.129:tone==='chatty'?.156:.212
      turn=dominant*twist*(.81+.39*preferenceRoll(visitor,75))
    }
    for(const {bone,angle} of captured)angle.copy(bone.quaternion)
    applied=true
    const waiting=!data.main&&!data.ready
    const hurry=tone==='brisk'||(data.patience??1)<.36
    const mobile=waiting&&!hurry&&(tone==='reserved'||tone==='easygoing')
    const folded=tone==='particular'||tone==='reserved'||tone==='chatty'&&waiting
    const checkTime=hurry&&!data.ready&&!data.reply&&!data.checking
      ?smoothstep(sin(time*.93+phase),.34,.81):0
    const talk=data.replyStrength??0
    const engaged=data.reply==='chat'&&data.engaged
    const present=data.main&&!data.ready
    const beats=.627+.31*sin(time*2.53+phase)+.092*sin(time*.931+phase)
    const emphasis=tone==='chatty'?1:tone==='easygoing'?.872:tone==='brisk'?.667:.455
    const speaking=present?beats*emphasis*(data.speech??1):0
    check=step(check,checkTime)
    call=step(call,mobile?1:0)
    fold=step(fold,folded&&!mobile?1:0)
    speak=step(speak,(1-check)*(data.reply?talk*(engaged?1:.54):speaking))

    const t=time+phase
    // Sway above planted feet and let the recorded hips keep their own
    // timing. The shoulder line turns towards the active hand.
    spine.rotateZ(weight*(.046+.066*speak+.04*call))
    spine.rotateY(weight*(.036*sin(.82*t)+.046*dominant))
    shoulders.rotateX(weight*(.053*sin(.627*t)+turn*(1-.52*fold)*(1-.82*call)+.084*speak*dominant-.107*call))
    if(call>.001){
      screen.set(-.116+.009*sin(1.82*t),tall?1.374:1.308,.31+.008*cos(1.17*t))
      rotation.setFromEuler(euler.set(.872+.055*cos(t*1.3),-.067,.056,'YXZ'))
      look.target.copy(screen)
    }else if(check>.001)look.target.set(.107,tall?1.259:1.206,.235)
    const glance=1-.38*smoothstep(sin(t*1.051),.72,.984)
    look.down=weight*Math.max(check,call*glance)
    for(const arm of arms)arm(time)
  }
  return {pose,restore}
}
