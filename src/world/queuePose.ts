import {carryPose} from './carryPose'
import * as T from 'three'
import {character} from '../sim/dialogue'
import {preferenceRoll} from '../sim/house'
import {batch,box,cyl,mat} from './build'
import {fingers,handAxes,phoneGrip,sleeve} from './guestHands'
import {settle,type TableMoment} from './guestMotion'
import type {GuestLook} from './guestPose'
import {guestProp,showWallet} from './guestProps'
import {reader,tapTime} from './contactless'
import {limb} from './limb'

const {smoothstep,damp}=T.MathUtils
const {sin,cos}=Math
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
type Waiting=TableMoment & {
  customer?:string; activity?:string; task?:string; patience?:number; ready?:boolean; checking?:boolean; speech?:number
  paymentTime?:number; shoulderRise?:number; cupGlance?:number; holdPose?:boolean; atTill?:boolean; waitingPhone?:boolean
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
  // Fit a resting hand to each guest's hip in millimetres. Thin tops
  // follow the body closely, while the overcoats project beyond the belt.
  const ease=[7,-8,3,28,0,-4,-5,12,-3,2,-4,1,9,29,-4,-11][id]*.001
  // Wrist depth measured beside each jacket at the waist. Leave room
  // for the breathing capture to move the front hem past the fingertips.
  const waist=[.141,.129,.14,.174,.204,.201,.191,.215,.168,.165,.204,.219,.159,.238,.166,.169][id]
  // Thumb opposition in degrees at the root, fitted to the pocket seam.
  const hook=[46,48,40,44,28,36,33,29,32,37,28,38,40,30,28,36][id]
  const pelvis=actor.getObjectByName('Pelvis')!
  const screen=v(0,0,0),rotation=new T.Quaternion(),euler=new T.Euler()
  const {grip,offset}=phoneGrip(tall)
  let visitor='',tone:ReturnType<typeof character>='easygoing',phase=0
  let weight=0,check=0,call=0,speak=0,fold=0,turn=0,dominant=1,habit=0,shift=0,glance=0
  let speakingFor=0,issue=0,wait=0,pace=0,clasp=0,pocket=0,listen=0
  let inflection=0,emphatic=false,called=0,glanceUp=0
  const arrive=settle(8.8),readPhone=settle(7.5),checkWatch=settle(11)
  const grasp=settle(9),join=settle(9),restThumb=settle(10)
  const sleevePoint=v(0,0,0),joint=new T.Quaternion(),local=v(0,0,0)
  let device:T.Group|undefined,watch:T.Group|undefined
  let tapping=false
  // Three skips writing a captured track if consecutive samples match.
  // Put the unmodified capture back before the next mixer update, or a
  // long, still pose can accumulate a shoulder turn on every frame.
  const captured:{bone:T.Object3D;angle:T.Quaternion;waiting?:T.Quaternion}[]=[]
  actor.traverse(bone=>{
    if(bone===spine||bone===shoulders||bone.name==='Neck'||bone.name==='Head'||/^[LR](UpperArm|Forearm|Hand|Finger)/.test(bone.name))
      captured.push({bone,angle:bone.quaternion.clone()})
  })
  let applied=false
  const capture=()=>{
    for(const {bone,angle} of captured)angle.copy(bone.quaternion)
    applied=true
  }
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
    const thumb=hook+(s>0&&!tall?1:0)+(id===3&&s>0?5:0)
    const bend=limb(actor,side+'UpperArm',side+'Forearm',side+'Hand')
    const curl=fingers(actor,side,s),untwist=sleeve(actor,side)
    const wrist=actor.getObjectByName(side+'Hand')!
    const goal=v(0,0,0),target=v(0,0,0),pole=v(0,0,0),hand=new T.Quaternion()
    const across=handAxes(v(-s,-.23,-.17),v(-s*.21,-.22,-1))
    const open=handAxes(v(-s*.61,.39,.73),v(-s*.86,.21,-.65))
    const close=handAxes(v(-s*.93,.37,.53),v(-s*.48,.28,-1))
    const accent=handAxes(v(-s*.65,.27,.86),v(-s*.31,.87,-.47))
    const offer=handAxes(v(-s*.19,.29,1),v(-s*.31,1,-.16))
    const relaxed=handAxes(v(-s*.135,-.95,.18),v(-s,0,-.26))
    const under=handAxes(v(-s*.73,-.579,.346),v(-s*.26,-.256,-.931))
    const over=handAxes(v(-s*.804,-.55,.211),v(-s*.245,-.039,-.969))
    // These axes are in the pelvis frame, so twisting at the waist
    // also keeps the curled thumb against the pocket opening.
    const hip=handAxes(v(-.903,.231,-s*.329),v(.068,-.729,-s*.73))
    const read=handAxes(v(-.74,.13,.64),v(-.16,-.84,.41))
    const angle=new T.Quaternion()
    const gesturingElbow=v(.398*s,-.69,-1)
    const along=v(1,0,0),align=new T.Quaternion()
    const forearm=actor.getObjectByName(side+'Forearm')!
    const chain:T.Object3D[]=[]
    for(let b:T.Object3D|null=forearm;b&&b!==actor;b=b.parent)chain.unshift(b)
    return (time:number)=>{
      const t=time+phase
      const breath=.006*cos(t*1.76)
      const lift=breath+(tall?.048:0)
      const forward=s===dominant
      pole.set((forward?.295:.151)*s,-.39,-1)
      let shape:'chat'|'rest'='rest'
      const phoneHold=i?Math.min(1,Math.sqrt(4*call)):0
      // The inactive wrist hangs below the jacket pocket with a soft
      // elbow. Only one forearm lifts for a short conversational beat.
      const emphasis=forward?speak:0
      const lateral=(tall?.245:.218)+pocket*Math.max(0,ease)
      const height=(forward?.9:.875)+(tall?.031:0)+breath+.007*sin(1.32*t+s)
      const reach=(forward?.11:.055)+.012*cos(t)-s*.123*turn
      goal.set(s*lateral+shift,height,reach)
      hand.copy(relaxed)
      // A self-supporting gesture. Set the lower arm first and find a
      // point just below its elbow, including the captured shoulder turn.
      // The opposite hand cups that sleeve as the guest shifts weight.
      if(fold>.001){
        if(forward){
          target.copy(sleevePoint)
          target.x+=.131*s
          target.y+=.027
          target.z+=.116
          hand.slerp(across,fold)
          pole.lerp(local.set(1.1*s,-1,.23),fold)
        }else{
          target.set(s*(tall?.245:.224)+shift,.86+lift,.217)
          pole.lerp(local.set(.29*s,-.34,-.78),fold)
        }
        goal.lerp(target,fold)
        // Clear the jacket and scarf on the way across the torso.
        if(forward)goal.z+=.242*fold*(1-fold)
      }
      // One palm rests over the opposite hand low on the abdomen.
      // Lead with the lower wrist, leaving space as the fingers pass.
      if(clasp>.001){
        target.set(s*(forward?.06:.079)+shift,.983+lift+.021*(habit-.5)+(forward?.021:0),
          waist+(forward?(tall?.058:.052):0))
        pole.lerp(local.set(.85*s,-.55,-.247),clasp)
        hand.slerp(forward?over:under,clasp)
        goal.lerp(target,clasp)
        if(forward)goal.z+=.132*clasp*(1-clasp)
      }
      if(forward&&pocket>.001){
        // Stay with the hem through the capture's weight shift. Pelvis
        // axes run up, forward, and laterally towards the left pocket.
        target.set((tall?.149:.099)+.022*(habit-.5),(tall?.121:.097)+.63*ease,s*((tall?.211:.187)+.78*ease))
          .applyQuaternion(pelvis.quaternion).add(pelvis.position)
        pole.lerp(local.set((.584+.185*habit)*s,-.175,-1),pocket)
        hand.slerp(angle.multiplyQuaternions(pelvis.quaternion,hip),pocket)
        goal.lerp(target,pocket)
      }
      if(!i){
        target.set(.122,1.154+lift,.269+.008*sin(t))
        goal.lerp(target,check)
        hand.slerp(read,check)
        if(check>.02&&!watch)watch=wristwatch(wrist,rig)
        if(watch)watch.visible=check>.01||tone==='brisk'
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
        showWallet(device,tapping)
        target.copy(offset).applyQuaternion(rotation).add(screen)
        goal.lerp(target,call)
        // Arc past the belt as the phone comes out or goes away.
        // Close the fingers around it while still low beside the hip.
        const tuck=smoothstep(call,0,.209)*(1-smoothstep(call,.235,.72))
        goal.x-=.056*tuck
        goal.y-=.036*tuck
        goal.z-=.026*tuck
        hand.slerp(angle.multiplyQuaternions(rotation,grip),call)
        pole.lerp(target.set(-.32,-1,-.16),call)
      }
      if(device)device.visible=call*weight>.212
      if(emphasis>.001){
        const inward=tone==='reserved'||tone==='particular'
        const width=emphatic?.052:.024
        const lateral=(inward?.101:.126)+.031*habit+width*sin(t*2.37)
        // Raise the forearm in an arc, then bring the fingers in across
        // the torso. Sliding on a straight line to a supinated palm left
        // the guest with a limp wrist at every pause between syllables.
        const height=1.167+.028*habit+.037*sin(t*4.37)+.042*inflection
        const reach=(inward?.205:.234)+.031*inflection+.023*pace
        target.set(s*lateral+.6*shift,height+lift,reach)
        // The order is still on the bar. Leave room for a wide tray
        // while opening the palm toward the item under discussion.
        target.lerp(local.set(.13*s,1.204+lift,.247),issue)
        pole.lerp(gesturingElbow,emphasis)
        goal.lerp(target,emphasis)
        // The middle fingertip sweeps closest to the counter halfway up.
        // Keep some arc while the fingers are still below the worktop.
        goal.z+=.137*emphasis*(1-emphasis)*(1-issue)
        angle.copy(inward?close:open).slerp(accent,inflection).slerp(offer,issue)
        hand.slerp(angle,emphasis+.54*emphasis*(1-emphasis))
        shape='chat'
      }
      bend(weight,goal,pole,hand)
      // The shoulder can be several centimetres ahead of the hip in
      // the talk capture. Keep the wrist near the forearm's actual axis
      // as the elbow bends. Preserve the roll and all fitted grips.
      const free=smoothstep(weight,.76,1)*(1-smoothstep(Math.max(fold,clasp,pocket,call,check,issue),.01,.5))
      if(free>0){
        local.copy(along).applyQuaternion(wrist.quaternion)
        const limit=.31+.13*emphasis
        if(local.x<cos(limit)){
          align.setFromUnitVectors(local,along).rotateTowards(joint.identity(),limit)
          if(free<1)align.slerp(joint,1-free)
          wrist.quaternion.premultiply(align)
        }
      }
      untwist(weight,i===1&&call>.02)
      if(phoneHold<1){
        const hold=shape==='rest'?.45+.18*habit+(forward?.34:.08)*fold+(forward?.101:0)*pocket+(forward?.48:.64)*clasp
          :(.45+.18*habit)*(1-emphasis)+emphasis*(tone==='reserved'?.66:.39)*(1-issue)*(1-.91*inflection)
        curl(weight,shape,time,hold,0,forward?pocket:0,thumb)
      }
      if(phoneHold>0)curl(weight*phoneHold,'phone',time)
      if(!forward&&fold>.001){
        sleevePoint.set(0,0,0)
        joint.identity()
        for(const bone of chain){
          sleevePoint.add(local.copy(bone.position).applyQuaternion(joint))
          joint.multiply(bone.quaternion)
        }
        sleevePoint.addScaledVector(local.copy(wrist.position).applyQuaternion(joint),.205)
      }
    }
  })

  function pose(dt:number,time:number,data:Waiting,look:GuestLook){
    const waitingHere=data.task==='line'&&data.activity==='waiting'
    const step=(value:number,target:number)=>dt?damp(value,target,7.2,dt):target
    weight=arrive(weight,waitingHere?1:0,dt)
    if(data.carry){
      // Save the mixer pose just as for the line gestures. This also lets
      // a diner put the carrier down without retaining a locked wrist.
      capture()
      if(device)device.visible=false
      if(watch)watch.visible=false
      weight=check=call=speak=fold=clasp=pocket=glance=speakingFor=issue=wait=listen=inflection=called=0
      carry??=carryPose(actor,rig)
      const handoff=data.carry.userData.collect
      const rise=data.shoulderRise??0
      if(handoff){
        const t=handoff.age
        const lean=smoothstep(t,0,.33)*(1-smoothstep(t,.487,.826))
        const bend=lean*(.318+(data.carry.userData.kind==='tray'?Math.max(0,rise)*2.56:0))
        spine.rotateZ(bend*.6)
        shoulders.rotateZ(bend*.4)
        look.target.copy(handoff.local)
        look.down=lean*.9
      }
      carry(data.carry,time,rise)
      if(handoff&&handoff.age<.356){
        const amount=1-smoothstep(handoff.age,0,.35)
        for(const {bone,waiting} of captured)if(waiting)bone.quaternion.slerp(waiting,amount)
      }
      return
    }
    if(!data.customer||!waitingHere&&weight<.012||data.activity==='lowering'||data.activity==='seated'){
      if(device)device.visible=false
      if(watch)watch.visible=false
      weight=check=call=speak=fold=clasp=pocket=glance=speakingFor=issue=wait=listen=inflection=called=0
      return
    }
    if(visitor!==data.customer){
      visitor=data.customer
      speakingFor=wait=listen=0
      tone=character({customer:visitor})
      phase=preferenceRoll(visitor,54)*Math.PI*2
      habit=preferenceRoll(visitor,88)
      pace=preferenceRoll(visitor,69)
      dominant=preferenceRoll(visitor,67)<.47?1:-1
      const twist=tone==='reserved'?.195:tone==='particular'?.129:tone==='chatty'?.156:.212
      turn=dominant*twist*(.81+.39*preferenceRoll(visitor,75))
    }
    capture()
    tapping=data.paymentTime!==undefined
    const waiting=!tapping&&!data.main&&!data.ready&&!data.checking&&!data.reply
    wait=waiting&&waitingHere?wait+dt:0
    const hurry=tone==='brisk'||(data.patience??1)<.36
    // A paid guest may still be reading when their ticket is selected.
    // Keep the phone in their hand until the name call gets through.
    const readingOrder=data.waitingPhone&&!data.ready&&!data.reply&&!data.checking
    const mobile=tapping||readingOrder||waiting&&!hurry&&habit<(tone==='reserved'?.61:tone==='easygoing'?.335:.08)
    const quiet=waiting&&!hurry&&!mobile
    const together=quiet&&(tone==='particular'||tone==='reserved'||habit>.75)
    const checkTime=hurry&&!mobile&&!data.ready&&!data.reply&&!data.checking
      ?smoothstep(sin(time*.93+phase),.34,.81):0
    const talk=data.replyStrength??0
    const engaged=data.reply==='chat'&&data.engaged
    const present=!tapping&&data.main&&!data.ready&&!readingOrder
    // Give the order a single primary gesture. A longer conversation
    // can have a second point, separated by an actual rest. A quick
    // acknowledgement or declined invitation gets a nod instead.
    const voice=present?(data.speech??1):0
    speakingFor=voice>.15?speakingFor+dt:0
    const start=speakingFor-.124*(1-habit)
    const accent=smoothstep(start,0,.316)*(1-smoothstep(start,.683+.16*pace,.99+.21*pace))
    const second=start-1.59-.61*pace
    const point=smoothstep(second,0,.36)*(1-smoothstep(second,.51,.855))
    const outgoing=tone==='chatty'||tone==='easygoing'&&habit>.44
    const speaking=voice*Math.max(accent,outgoing?point:0)
    emphatic=!!engaged||tone==='chatty'
    inflection=step(inflection,Math.max(point,emphatic?.56:.24)*smoothstep(speak,.33,.93))
    issue=step(issue,data.checking?(data.cupGlance??0):0)
    check=checkWatch(check,checkTime,dt)
    if(tapping){
      const age=data.paymentTime!
      call=smoothstep(age,0,tapTime.arrive)*(1-smoothstep(age,tapTime.release,tapTime.end))
      weight=Math.max(weight,call)
    }else call=readPhone(call,mobile?1:0,dt)
    // A person shifts their grip during a long wait. Vary the onset
    // and duration so neighboring guests rarely release in unison.
    const rest=(wait+12*(1-pace))%(18+3*pace)
    const released=smoothstep(rest,14.8,15.37)*(1-smoothstep(rest,17.2+pace,17.8+pace))
    // A regular has a preferred stance, including which hand rests on
    // top. Separate it from their level of impatience and phone use.
    const listening=present&&data.atTill&&voice<.024&&!talk&&check<.01
    listen=listening?listen+dt:0
    const atRest=listening&&(data.holdPose||listen>1.63+habit)
    fold=grasp(fold,atRest&&pace<.24?1:together&&pace>=.36&&pace<.81?1-released:0,dt)
    // Return the phone to the hip before reaching for the other hand.
    // A quieter guest can hold this low clasp until collecting the drink.
    const collecting=data.atPass&&data.ready&&!data.checking&&call<.13&&pace>.53&&pace<.82&&habit>.25
    clasp=join(clasp,collecting||atRest&&pace>.53?1:together&&pace<.36?1-released:0,dt)
    pocket=restThumb(pocket,quiet&&pace>=.81?1-released:0,dt)
    speak=step(speak,(1-check)*Math.max(issue,data.reply?engaged?talk:0:speaking))

    if(tapping)speak*=1-call
    const t=time+phase
    // Sway above planted feet and let the recorded hips keep their own
    // timing. The shoulder line turns towards the active hand.
    spine.rotateZ(weight*(.046+.066*speak+.04*call+.071*accent))
    if(tapping)spine.rotateZ(.108*call)
    const sway=.04*sin(.82*t)+.037*dominant+.035*weight*sin(.53*t+phase)
    shift=.305*sway
    spine.rotateY(weight*sway)
    // A voice at the far end of the pickup shelf draws the shoulders
    // partway around. Leave both feet in line and the next guest clear.
    called=step(called,data.atPass?1:0)
    const twist=T.MathUtils.lerp(turn,.213+.146*clasp,called)
    shoulders.rotateX(weight*(.053*sin(.627*t)+twist*(1-.52*fold-.65*clasp)*(1-.82*call)+.084*speak*dominant-.107*call))
    const glanceBeat=smoothstep(sin(t*(.812+.403*pace)),readingOrder?.944:.72,.984)
    glanceUp=call>.001&&dt?damp(glanceUp,glanceBeat,21,dt):glanceBeat
    if(tapping){
      // Sweep up in front of the body, then extend. The NFC coil sits
      // near the top of the device. Keep its cameras clear of the glass.
      const root=actor.parent!,yaw=root.rotation.y
      const reach=smoothstep(call,.64,1)
      const pitch=.16+(data.shoulderRise??0)*1.4
      const dx=reader.x-root.position.x,dz=reader.z-.063*cos(pitch)+.009*sin(pitch)-root.position.z
      screen.set(dx*cos(yaw)-dz*sin(yaw),reader.y+.044+.063*sin(pitch)+.156*(1-reach),dx*sin(yaw)+dz*cos(yaw)-.177*(1-reach))
      rotation.setFromEuler(euler.set(1.02+(.551+pitch)*reach,-yaw-.18*(1-reach),-.081*(1-reach),'YXZ'))
      look.target.copy(screen)
      glanceUp=0
    }else if(call>.001){
      // Lower the phone with the wrist when looking back at the line.
      const drop=.087*glanceUp
      screen.set(-.147+.076*pace+.009*sin(1.82*t)-.52*drop,
        (tall?1.395:1.347)+.051*(pace-.5)-drop,.31+.008*cos(1.17*t)-.104*drop)
      rotation.setFromEuler(euler.set(.983+.034*cos(t*1.3)+1.96*drop,-.276,-.143,'YXZ'))
      look.target.copy(screen)
    }else if(check>.001)look.target.set(.107,tall?1.259:1.206,.235)
    const reading=1-.65*glanceUp
    // Between exchanges, let the eyes find an actual object in the shop.
    // Convert the near pastry tray or menu from floor to visitor space.
    const watching=waiting&&!mobile&&check<.01
    glance=step(glance,watching?smoothstep(cos(.67*t+phase),.14,.86):0)
    if(glance>.001&&call<.001&&check<.001){
      const root=actor.parent!,tray=habit>.5
      const dx=(tray?1.405:.634)-root.position.x,dz=(tray?-.259:4.16)-root.position.z
      const yaw=root.rotation.y
      look.target.set(dx*cos(yaw)-dz*sin(yaw),tray?1.478:2.53,dx*sin(yaw)+dz*cos(yaw))
    }
    look.down=weight*Math.max(check,call*reading,.902*glance)
    const active=dominant===1?0:1
    arms[1-active](time)
    arms[active](time)
  }
  return {pose,restore,capture}
}
