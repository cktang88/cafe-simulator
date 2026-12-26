import * as T from 'three'
import {fingers,handAxes,sleeve} from './guestHands'
import {queuePose} from './queuePose'
import {limb} from './limb'
import {atTable,deskHeight,deskReach,inputBurst,readAcross,speechAt,turnToward,type TableMoment} from './guestMotion'
import {packing} from './packing'
import {foldingProp,guestProp,type TableProp} from './guestProps'
import {dispose} from './build'
import {drinking} from './sip'
import {eating} from './eating'
import {preferenceRoll} from '../sim/common'

const {smoothstep,damp}=T.MathUtils
// Heights over each garment's knee seam and sleeve, in millimetres.
const legEase=[23,8,-3,65,21,27,10,23,23,16,7,26,7,0,6,15]
const lapEase=[5,-10,-11,32,-6,9,-7,6,-10,-6,0,5,-19,-10,-9,-7]
const armEase=[0,0,0,24,0,0,0,0,0,14,0,0,3,0,8,0]
const handGap=[95,95,84,93,89,89,89,89,71,95,89,82,95,89,82,89]
// The actor index also determines earring depth and hairstyle.
const earDistance=[.1,.094,.116,.115,.105,.114,.109,.115,.108,.106,.109,.103,.115,.106,.1,.105]

export interface GuestLook {
  target:T.Vector3
  down:number
  call:number
  sip:number
  lift:number
  distraction?:number
  snack?:ReturnType<typeof eating>['state']
}

export function guestPose(root:T.Group,actor:T.Group,rig:string,id:number,seed:number){
  const inLine=queuePose(actor,rig,id)
  const spine=actor.getObjectByName('Spine')!
  const spine1=actor.getObjectByName('Spine1')!
  const head=actor.getObjectByName('Head')!
  const chain:T.Object3D[]=[]
  for(let b:T.Object3D|null=head;b&&b!==actor;b=b.parent)chain.unshift(b)
  const headPosition=new T.Vector3(),point=new T.Vector3(),q=new T.Quaternion()
  const phone=new T.Vector3(),rotation=new T.Quaternion(),euler=new T.Euler()
  const look:GuestLook={target:new T.Vector3(),down:0,call:0,sip:0,lift:0}
  const sip=drinking(root,id,seed)
  const bite=eating(root,id,seed,rig)
  const meal=look.snack=bite.state
  let prop:T.Group|undefined,last:TableProp|undefined,screen:T.Object3D|undefined
  let atEar=0,paused=0,writing=0,phase=0,handClock=0
  let weight=0,height=0,reach=0,typing=false,reading=false,mobile=false
  let speaking=0,lap=false,tilt=0,emphasis=0,turn=0
  let visitor='',member=-1,dominant=1,across=0
  let stool=false,oval=false,folded=false
  let stance=0,rail=0
  const tall=rig==='m'
  const packingUp=packing(tall,id)
  let hinged:ReturnType<typeof foldingProp>|undefined

  function prepare(dt:number,time:number,seated:number,data:TableMoment){
    const {furniture,seatHeight,packing}=data
    const pastime=packing?.prop??data.pastime
    const going=!!packing?.leaving
    weight=going?1:smoothstep(seated,.41,.94)
    sip.prepare(bite.busy?0:dt,data)
    bite.prepare(dt,data,!!sip.state.grip)
    look.sip=Math.max(meal.reach,sip.state.grip)
    look.lift=Math.max(meal.lift,sip.state.lift)
    data.drinking=look.sip
    typing=pastime==='laptop'
    reading=pastime==='read'
    mobile=pastime==='phone'||pastime==='call'
    lap=!atTable(furniture)
    stool=furniture==='stool'
    oval=!!data.oval
    const kind=weight>.99?mobile?'phone':typing?'laptop':reading?'read':undefined:undefined
    if(visitor!==(data.customer??'')||member!==(data.member??0)){
      visitor=data.customer??''
      member=data.member??0
      phase=visitor?preferenceRoll(visitor,714+member)*41:seed*41
      dominant=(visitor?preferenceRoll(visitor,67+member*313):seed)<.47?1:-1
      stance=visitor?preferenceRoll(visitor,371+member*313):seed
    }
    const folding=kind&&packing?.prop
    if(kind!==last||!!hinged!==!!folding){
      if(prop)dispose(prop)
      hinged=folding?foldingProp(folding,id,lap):undefined
      prop=hinged?.object??(kind?guestProp(kind,id,lap):undefined)
      if(prop)root.add(prop)
      if(!folding)handClock=time+phase
      screen=mobile?prop?.getObjectByName('messages'):undefined
      last=kind
    }
    const busy=data.checking||data.interrupted
    packingUp.step(dt,!!(busy||look.sip),packing)
    look.distraction=packing&&!packing.routine ? .18+.56*packingUp.glance : 0
    hinged?.close(packingUp.fold)
    if(!weight){
      atEar=paused=emphasis=turn=look.down=look.call=0
      inLine.pose(dt,time,data,look)
      return look
    }

    // A paused view may apply a shoulder turn numerous times without
    // advancing the captured track. Restore before the next mixer pass.
    inLine.capture()
    // Advance key taps, wrist motion and texting with one clock. Hold
    // that clock while listening, taking a drink or reading the screen.
    const typingNow=typing||pastime==='phone'
    const active=typingNow&&!busy&&!packing?inputBurst(time+phase,mobile)*(1-look.sip):0
    writing=dt?damp(writing,active,18,dt):active
    handClock+=dt*writing
    data.typing=typing?writing:undefined
    // Ease the phone away from the cheek to answer the owner. Keep
    // the screen dark during calls and preserve the same object when
    // the guest switches to messaging under the house rules.
    const call=pastime==='call'&&!busy?1:0
    paused=dt?damp(paused,busy?1:0,7,dt):busy?1:0
    atEar=mobile&&dt?atEar+T.MathUtils.clamp(call-atEar,-1.85*dt,1.85*dt):call
    look.call=smoothstep(atEar,0,1)
    if(screen)screen.visible=pastime==='phone'&&look.call<.62
    const focusing=mobile?1-look.call:typing||reading?1:0
    look.down=focusing*weight*(1-look.sip)*(1-(packing?.collect??0))
    height=deskHeight(furniture,rig,seatHeight)
    reach=deskReach(furniture)
    speaking=speechAt(data,time-seed*9,seed)*(1-look.sip)*(1-meal.chew)
    if(pastime==='call')speaking*=smoothstep(look.call,.61,.92)
    data.tableVoice=speaking
    // Keep the same preferred side as in line. The other arm lies
    // diagonally along the near edge of the table while listening.
    folded=lap&&!typing&&!reading&&!mobile
    rail=folded&&furniture==='sofa'&&data.seat&&stance>.45?(data.seat.endsWith('-0')?-1:1):0
    const relaxed=!lap&&(pastime==='chat'||pastime==='break')
    const rest=relaxed?.91+.086*Math.sin(time*.61+phase):0
    across=dt?damp(across,rest,6,dt):rest
    // Mark one point in the story and settle before the turn ends.
    const accent=speaking*(data.turn?.gesture??.38)*(.63+.36*seed)
    emphasis=dt?damp(emphasis,accent,11,dt):accent
    const partner=data.company&&!data.checking?(data.partner??0)*(1-(data.attentionToOwner??0)):0
    turn=turnToward(turn,partner,6,4.6,dt?data.lookStep??dt:0)
    // Tilt primarily at the waist. The preserved spine curve and shoulder
    // motion keep the hands from moving the entire torso like a rigid lever.
    const lean=tall?(id%3===2?.098:-.043):id%3===2?.163:.313
    const posture=weight*((typing||reading)?lean+(lap?-.12:0)-.037*paused:mobile?lean*(.37+.63*look.sip):lean*look.sip)
      +.025*Math.sin(time*1.16)*weight*(typing||reading?0:1)
    // On a desk the saucer sits beyond the keyboard. Lean into the
    // first and last part of the reach, then sit back for the sip.
    const leanIn=(typing||reading)?sip.state.grip*(1-look.lift)*.044:0
    const leanOver=(posture+leanIn-.091*packingUp.glance+.098*Math.sin(Math.PI*packingUp.fold))*(1-(packing?.collect??0))
    spine.rotateZ(leanOver*.61)
    spine1.rotateZ(leanOver*.39)
    if(turn){
      const yaw=weight*turn*(1-look.sip)
      spine.rotateX(.114*yaw)
      spine1.rotateX(.179*yaw)
    }
    if(mobile){
      const t=time*1.63
      const drop=paused*(1-look.sip)
      tilt=.689+.03*Math.cos(t)+.234*drop
      phone.set(-.085-.047*look.sip+.009*Math.sin(t)-.038*drop,
        (tall?1.041:.986)-.094*look.sip-.051*drop,
        (tall?.359:.305)+.008*Math.sin(time*1.931)-.022*drop)
      look.target.copy(phone)
    }else if(typing||reading){
      if(hinged){
        packingUp.move(hinged.object,height,reach,seated,time)
        if(hinged.contact)hinged.contact.visible=(packing?.collect??0)<.29
      }else prop?.position.set(0,height,reach)
      const scan=packing?0:reading?readAcross(time+phase):.05*Math.tanh(Math.sin(time*2.15)*1.8)
      look.target.set(scan,height+(typing?.111:.019),reach+(typing?.11:.026))
      if(packing)packingUp.aim(look.target,packing.angle,height,reach)
    }
    return look
  }

  const arms=['L','R'].map((side,i)=>{
    const sign=i?-1:1
    const bend=limb(actor,side+'UpperArm',side+'Forearm',side+'Hand')
    const curl=fingers(actor,side,sign)
    const untwist=sleeve(actor,side)
    const restX=.218+.008*Math.sin(id*3.871+sign*1.14)
    const restZ=.18+.008*Math.sin(id*5.24+sign*.82)
    const aiming=new T.Vector3(),hand=new T.Quaternion()
    const pole=new T.Vector3(.64*sign,-1,-.2)
    const palm=new T.Vector3(0,-1,0)
    const angled=handAxes(new T.Vector3(-sign*.29,-.059,1),palm.clone())
    const flat=handAxes(new T.Vector3(-sign*.23,-.112,1),palm.clone())
    const forward=handAxes(new T.Vector3(-sign*.52,-.04,.88),palm.clone())
    const resting=handAxes(new T.Vector3(-sign*.931,-.04,.365),palm.clone())
    const up=handAxes(new T.Vector3(-sign*.54,.53,.67),new T.Vector3(-sign*.6,.41,-.42))
    const knee=handAxes(new T.Vector3(-sign*.24,-.605,1),new T.Vector3(-sign*.38,-1,-.21))
    const low=handAxes(new T.Vector3(-sign*.74,-.239,.63),new T.Vector3(-sign*.52,-1,-.54))
    const outer=handAxes(new T.Vector3(sign*.092,-.39,1),new T.Vector3(-sign*.23,-1,-.28))
    const under=handAxes(new T.Vector3(-sign*.77,-.228,.68),new T.Vector3(-sign*.28,.82,-.63))
    const over=handAxes(new T.Vector3(-sign*.74,-.195,.63),new T.Vector3(-sign*.49,-.79,-.39))
    const drinking=handAxes(new T.Vector3(-.29,.302,.92),new T.Vector3(-.95,0,-.31))
    const cupPosition=new T.Vector3(),cupAngle=new T.Quaternion()
    const grip=handAxes(new T.Vector3(.301,.96,-.204),new T.Vector3(.203,0,-1))
    return (time:number)=>{
      let pose:Parameters<typeof curl>[1]='rest'
      if(typing){
        // Wider coat cuffs on these visitors need extra desk clearance.
        const cuff=id===3?.009:id===9?.001:0
        const t=handClock*3.771+sign
        aiming.set(sign*(.112-.009*Math.sin(t)),height+(tall?.064:.061)+cuff+.0023*Math.sin(t*3)+.007*paused,reach-.135+.009*Math.cos(t*1.1)-.009*paused)
        hand.copy(angled)
        pose='type'
      }else if(reading){
        const cuff=id===3?.018:id===14?.008:0
        aiming.set(sign*.151,height+(tall?.064:.061)+cuff,reach-.117)
        hand.copy(flat)
        pose='page'
      }else if(i&&mobile){
        aiming.set(-.042,-.105,tall?.055:.0505).applyQuaternion(rotation).add(phone)
        hand.multiplyQuaternions(rotation,grip)
        pose='phone'
      }else{
        const gesture=!mobile&&sign===dominant?emphasis:0
        const rest=sign===dominant?0:across
        // Shorten the reach at a bar. Narrow ovals need both wrists
        // farther forward, with the fingertips clear of the saucer.
        const cuff=id===3?.013:0
        const forwardBy=oval?.031-sign*.004:(stool?-.071:-.014)-cuff
        const reachAcross=oval?.64*rest:rest
        const side=oval?.009+sign*.012:0
        aiming.set(sign*(restX-.047*gesture-.024*reachAcross+side),height+(tall?.0342:.029)+.154*gesture,
          lap?.114:restZ+forwardBy+.032*gesture+.014*reachAcross)
        hand.slerpQuaternions(forward,resting,reachAcross).slerp(up,gesture)
        if(lap){
          // The sofa's outside arm is 367 mm outboard of the seat. On
          // a shared bench keep both sleeves inside one place setting.
          const cuff=id===3?.051:id===13?.022:0
          const top=sign===dominant
          pose='drape'
          if(sign===rail){
            aiming.set(sign*.354,(tall?.682:.665)+.001*armEase[id],.139)
            hand.copy(outer)
          }else if(!rail&&stance>.35&&stance<.7&&!mobile){
            // Lay the preferred hand across the other palm. It can
            // lift naturally to make a point and settle back again.
            const base=height+cuff+(id===3?.026:id===0?.021:.012)
            const gap=.001*handGap[id]
            aiming.set(sign*(top?.071:.083),top?base+gap:base,top?.205:.178)
            hand.copy(top?over:under)
            if(!top)pose='clasp'
          }else{
            const toward=top!==(stance<.35)
            const rise=toward?.017+.001*legEase[id]:.044+.001*lapEase[id]
            aiming.set(sign*(toward?.091:.133),height+cuff+rise,(toward?.184:.156)-turn*sign*.014)
            hand.copy(toward?knee:low)
            if(!toward)pose='clasp'
          }
          if(gesture){
            aiming.lerp(cupPosition.set(sign*.136,height+.219+cuff,.235),gesture)
            aiming.y+=.053*Math.sin(Math.PI*gesture)
            hand.slerp(up,gesture)
          }
        }else if(gesture>.3)pose='chat'
      }
      if(packingUp.grasp){
        packingUp.hand(!!i,aiming,hand,height,reach)
        pose=!i&&(root.userData.packing?.collect??0)>.37?'support':'page'
      }
      const hold=i?0:sip.state.grip
      if(hold){
        const {angle,at,iced,size}=sip.state
        cupPosition.set((iced?.04:.046)*size+(tall?.0465:.0405)-(iced?.001:0),iced?.066:.024,-.078)
          .applyQuaternion(angle).add(at)
        cupAngle.multiplyQuaternions(angle,drinking)
        aiming.lerp(cupPosition,hold)
        hand.slerp(cupAngle,hold)
      }
      if(!i)pole.set(.64+.25*look.lift,-1-.29*look.lift,-.2+.37*look.lift)
      if(i)pole.set(mobile?-.49+.32*look.call:-.64,-1,mobile?-.31+1.37*look.call:-.2)
      const elbowX=folded?sign*(sign===rail?.316:tall?.205:.186):undefined
      const pinch=meal.side===sign?meal.reach:0
      if(pinch){
        aiming.lerp(meal.at,pinch)
        // Carry the hand over the rim of the plate. A straight blend
        // between a flat and a curled finger drags the tips on the table.
        aiming.y+=.053*Math.sin(Math.PI*pinch)
        hand.slerp(meal.hand,pinch)
        pole.set(sign*(.67+.23*meal.lift),-1-.24*meal.lift,-.14+.44*meal.lift)
      }
      bend(weight,aiming,pole,hand,elbowX)
      untwist(weight,!!i&&mobile)
      curl(weight,pose,typing||mobile?handClock:time,hold,pinch)
    }
  })

  function finish(time:number){
    if(!weight)return
    if(look.sip||look.call>.001){
      headPosition.set(0,0,0)
      q.identity()
      for(const bone of chain){
        headPosition.add(point.copy(bone.position).applyQuaternion(q))
        q.multiply(bone.quaternion)
      }
      sip.move(headPosition,q)
      bite.move(headPosition,q)
    }
    if(mobile){
      rotation.setFromEuler(euler.set(tilt,-.061,.052,'YXZ'))
      if(look.call>.001){
        // The ear moves with the head capture. Transform through only the
        // neck chain, avoiding a scene traversal just to place a handset.
        headPosition.add(point.set(.057,.034,-earDistance[id]).applyQuaternion(q))
        phone.lerp(headPosition,look.call)
        // Move around the jaw, keeping the screen on the inside.
        phone.x-=.078*Math.sin(Math.PI*look.call)
        q.setFromEuler(euler.set(-.071,-Math.PI/2-.053,.393,'YXZ'))
        rotation.slerp(q,look.call)
      }
      if(prop){
        prop.position.copy(phone)
        prop.quaternion.copy(rotation)
      }
    }
    for(const arm of arms)arm(time)
  }
  return {prepare,finish,restore:inLine.restore}
}
