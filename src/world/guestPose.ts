import * as T from 'three'
import {limb} from './limb'
import {atTable,deskHeight,deskReach,speechAt,type TableMoment} from './guestMotion'
import {guestProp,type TableProp} from './guestProps'
import {dispose} from './build'
import {drinking} from './sip'

const {smoothstep,degToRad,damp}=T.MathUtils
// The actor index determines cuff width, earring depth and hairstyle.
const earDistance=[.1,.094,.116,.115,.105,.114,.109,.115,.108,.106,.109,.103,.115,.106,.1,.105]

// Rocketbox hand axes point toward the fingertips (+X) and out of the
// palm (+Y). Both hands use the same axes but the thumb joints mirror.
function handAxes(x:T.Vector3,y:T.Vector3){
  x.normalize()
  const z=new T.Vector3().crossVectors(x,y).normalize()
  y.crossVectors(z,x)
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
}

function fingers(actor:T.Group,side:string,sign:number){
  const bones:T.Object3D[]=[]
  for(let f=0;f<5;f++)for(let j=0;j<3;j++){
    bones.push(actor.getObjectByName(side+'Finger'+f+(j?j:''))!)
  }
  const rotation=new T.Quaternion(),angle=new T.Euler()
  return (weight:number,grip:'phone'|'type'|'rest'|'chat'|'page',time:number,hold=0)=>{
    for(let f=0;f<5;f++){
      const beat=time*(15.7+f*.728)+f*2.143+sign
      const tap=smoothstep(Math.sin(beat),-.53,.81)*smoothstep(Math.sin(time*1.7),-.9,.32)
      const tick=smoothstep(Math.sin(time*4.22),-.76,.72)
      for(let j=0;j<3;j++){
        let x=0,y=0,z=0
        if(f===0){
          x=j?0:81
          y=j?0:-4
          z=j===0?-29:j===1?16:11
          if(grip==='phone'){
            x=j?0:78
            y=j?0:39
            z=j===0?-36+tick*6:j===1?45:28
          }
        }else{
          y=j?0:2-f
          if(grip==='phone')z=(j===0?1:j===1?9:13)+(f-2)*1.23
          if(grip==='type')z=(j===0?4+tap*4:j===1?22+tap*5:9+tap*9)-(f-2)*.4
          if(grip==='page'||grip==='rest')z=j===0?7:j===1?10:9
          if(grip==='chat')z=(j===0?9:j===1?16:6)+(f-1)*2.6
        }
        if(hold){
          x+=(f===0?(j?0:99)-x:-x)*hold
          y+=(f===0?(j?0:2)-y:-y)*hold
          const curl=f===0?(j===0?-8:j===1?36:25):(j===0?5:j===1?33:20)
          z+=(curl-z)*hold
        }
        angle.set(degToRad(sign*x),degToRad(sign*y),degToRad(z))
        bones[f*3+j].quaternion.slerp(rotation.setFromEuler(angle),weight)
      }
    }
  }
}

export interface GuestLook {
  target:T.Vector3
  down:number
  call:number
  sip:number
  lift:number
}

export function guestPose(root:T.Group,actor:T.Group,rig:string,id:number,seed:number){
  const spine=actor.getObjectByName('Spine')!
  const spine1=actor.getObjectByName('Spine1')!
  const head=actor.getObjectByName('Head')!
  const chain:T.Object3D[]=[]
  for(let b:T.Object3D|null=head;b&&b!==actor;b=b.parent)chain.unshift(b)
  const headPosition=new T.Vector3(),point=new T.Vector3(),q=new T.Quaternion()
  const phone=new T.Vector3(),rotation=new T.Quaternion(),euler=new T.Euler()
  const look:GuestLook={target:new T.Vector3(),down:0,call:0,sip:0,lift:0}
  const sip=drinking(root,id,seed)
  let prop:T.Group|undefined,last:TableProp|undefined
  let weight=0,height=0,reach=0,typing=false,reading=false,mobile=false
  let speaking=0,lap=false,tilt=0
  const tall=rig==='m'

  function prepare(dt:number,time:number,seated:number,data:TableMoment){
    const {pastime,furniture,seatHeight}=data
    weight=smoothstep(seated,.41,.94)
    sip.prepare(dt,data)
    look.sip=sip.state.grip
    look.lift=sip.state.lift
    typing=pastime==='laptop'
    reading=pastime==='read'
    mobile=pastime==='phone'||pastime==='call'
    lap=!atTable(furniture)
    const kind=weight>.99?mobile?'phone':typing?'laptop':reading?'read':undefined:undefined
    if(kind!==last){
      if(prop)dispose(prop)
      prop=kind?guestProp(kind,id,lap):undefined
      if(prop)root.add(prop)
      last=kind
    }
    if(!weight){
      look.down=look.call=0
      return look
    }

    const call=pastime==='call'?1:0
    look.call=mobile?(dt?damp(look.call,call,7,dt):call):0
    const focusing=mobile?1-look.call:typing||reading?1:0
    look.down=focusing*weight
    height=deskHeight(furniture,rig,seatHeight)
    reach=deskReach(furniture)
    speaking=speechAt(data,time-seed*9,seed)*(1-look.sip)
    // Tilt primarily at the waist. The preserved spine curve and shoulder
    // motion keep the hands from moving the entire torso like a rigid lever.
    const lean=tall?(id%3===2?.098:-.043):id%3===2?.163:.313
    const posture=weight*((typing||reading)?lean+(lap?-.12:0):mobile?lean*.37:lean*look.sip)
      +.025*Math.sin(time*1.16)*weight*(typing||reading?0:1)
    spine.rotateZ(posture*.61)
    spine1.rotateZ(posture*.39)
    if(data.company)spine1.rotateX(-.26*weight*(data.partner??0)*(1-look.sip))
    if(mobile){
      const t=time*1.63
      tilt=.689+.03*Math.cos(t)
      phone.set(-.085+.009*Math.sin(t),tall?1.041:.986,(tall?.359:.305)+.008*Math.sin(time*1.931))
      look.target.copy(phone)
    }else if(typing||reading){
      prop?.position.set(0,height,reach)
      const progress=(time*.48)%1
      const scan=reading?-.093*2*(progress-.5):.05*Math.tanh(Math.sin(time*2.15)*1.8)
      look.target.set(scan,height+(typing?.111:.019),reach+(typing?.11:.026))
    }
    return look
  }

  const arms=['L','R'].map((side,i)=>{
    const sign=i?-1:1
    const bend=limb(actor,side+'UpperArm',side+'Forearm',side+'Hand')
    const curl=fingers(actor,side,sign)
    const fore=actor.getObjectByName(side+'Forearm')!.quaternion
    const end=actor.getObjectByName(side+'Hand')!.quaternion
    const turn=new T.Quaternion()
    const axis=new T.Vector3(1,0,0)
    const restX=.218+.008*Math.sin(id*3.871+sign*1.14)
    const restZ=.18+.008*Math.sin(id*5.24+sign*.82)
    const aiming=new T.Vector3(),hand=new T.Quaternion()
    const pole=new T.Vector3(.64*sign,-1,-.2)
    const palm=new T.Vector3(0,-1,0)
    const angled=handAxes(new T.Vector3(-sign*.29,-.059,1),palm.clone())
    const flat=handAxes(new T.Vector3(-sign*.23,-.112,1),palm.clone())
    const forward=handAxes(new T.Vector3(-sign*.52,-.04,.88),palm.clone())
    const up=handAxes(new T.Vector3(-sign*.54,.53,.67),new T.Vector3(-sign*.6,.41,-.42))
    const drinking=handAxes(new T.Vector3(-.29,.302,.92),new T.Vector3(-.95,0,-.31))
    const cupPosition=new T.Vector3(),cupAngle=new T.Quaternion()
    const grip=handAxes(new T.Vector3(.301,.96,-.204),new T.Vector3(.203,0,-1))
    return (time:number)=>{
      let pose:'phone'|'type'|'rest'|'chat'|'page'='rest'
      if(typing){
        // Wider coat cuffs on these visitors need extra desk clearance.
        const cuff=id===3?.009:id===9?.001:0
        const t=time*3.771+sign
        aiming.set(sign*(.112-.009*Math.sin(t)),height+(tall?.064:.061)+cuff+.0023*Math.sin(t*3),reach-.135+.009*Math.cos(t*1.1))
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
        const gesture=i?speaking*(.75+.25*Math.sin(time*4.23)):0
        aiming.set(sign*(restX-.038*gesture),height+(tall?.037:.029)+.154*gesture,lap?.114:restZ+.032*gesture)
        hand.slerpQuaternions(forward,up,gesture)
        if(gesture>.3)pose='chat'
      }
      const hold=i?0:look.sip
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
      bend(weight,aiming,pole,hand)
      // A captured roll near ±π can wind a sleeve around the elbow
      // when the IK wrist points back at the table. Share the shortest
      // axial rotation across forearm and wrist, preserving both the
      // reach and the absolute orientation of the hand.
      const a=2*Math.atan2(fore.x,fore.w),b=2*Math.atan2(end.x,end.w)
      let twist=Math.atan2(Math.sin(a+b),Math.cos(a+b))
      // Reaching toward the ear rolls the right palm inward. Stay on
      // that branch when the screen tilt crosses 180 degrees.
      if(i&&mobile&&twist<-.5)twist+=Math.PI*2
      const delta=.56*twist-a
      turn.setFromAxisAngle(axis,weight*Math.atan2(Math.sin(delta),Math.cos(delta)))
      fore.multiply(turn)
      end.premultiply(turn.invert())
      curl(weight,pose,time,hold)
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
    }
    if(mobile){
      rotation.setFromEuler(euler.set(tilt,-.061,.052,'YXZ'))
      if(look.call>.001){
        // The ear moves with the head capture. Transform through only the
        // neck chain, avoiding a scene traversal just to place a handset.
        headPosition.add(point.set(.057,.034,-earDistance[id]).applyQuaternion(q))
        phone.lerp(headPosition,look.call)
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
  return {prepare,finish}
}
