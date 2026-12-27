import * as T from 'three'
import type {Parcel} from './carryOrder'
import {fingers,handAxes,sleeve} from './guestHands'
import {receive} from './collection'
import {limb} from './limb'

const {sin,cos}=Math
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)

// Use shoulder positions from the current walk capture. An open drink has
// much less roll than the corresponding wrist, even on a corner. The bag
// can swing below its handles. Two hands share the same tray transform.
export function carryPose(actor:T.Group,rig:string){
  const tall=rig==='m'
  const arms=['L','R'].map((side,i)=>{
    const sign=i?-1:1
    const solve=limb(actor,side+'UpperArm',side+'Forearm',side+'Hand')
    const bend=fingers(actor,side,sign),untwist=sleeve(actor,side)
    const goal=v(0,0,0),pole=v(0,0,0),angle=new T.Quaternion()
    const support=handAxes(v(-sign*.64,-.034,.77),v(-sign*.49,.775,-.4))
    const grip=handAxes(v(-.29,.072,.97),v(-.95,0,-.31))
    const handle=handAxes(v(-.072,-.973,.222),v(-.997,.068,.022))
    return (parcel:Parcel,time:number)=>{
      const {kind,radius,grip:height}=parcel.userData
      if(i&&kind!=='tray')return
      if(kind==='tray'){
        pole.set(.703*sign,-1,-.18)
        goal.set(sign*.164,tall?-.0375:-.032,-.078)
        angle.multiplyQuaternions(parcel.quaternion,support)
      }else if(kind==='cup'){
        pole.set(.725,-1,-.31)
        goal.set(radius+(tall?.042:.036),height+(height<.03?-.003:.009),-.088)
        angle.multiplyQuaternions(parcel.quaternion,grip)
      }else{
        pole.set(.32,-.42,-1)
        goal.set(tall?.029:.026,tall?.094:.098,-.024)
        const wrist=parcel.userData.collect?.wrist
        if(wrist){
          const reach=1-T.MathUtils.smoothstep(parcel.userData.collect!.age,.566,.876)
          pole.set(.32-.175*reach,-.42-.68*reach,-1+.39*reach)
          angle.multiplyQuaternions(wrist,handle).premultiply(parcel.quaternion)
          goal.applyQuaternion(wrist)
        }else angle.multiplyQuaternions(parcel.quaternion,handle)
      }
      goal.applyQuaternion(parcel.quaternion).add(parcel.position)
      solve(1,goal,pole,angle)
      untwist(1,false)
      bend(1,kind==='bag'?'handle':kind==='cup'?(height<.03?'shot':'cup'):'support',time)
    }
  })
  return (parcel:Parcel,time:number,rise=0)=>{
    const {kind}=parcel.userData
    const step=time*6.74, bob=.011*sin(step*2)
    if(kind==='tray'){
      parcel.position.set(.012*sin(step),1.149+(tall?.068:0)+bob,.331+.009*cos(step))
      parcel.rotation.set(.016*sin(step),.034*cos(step),.013*sin(step))
    }else if(kind==='cup'){
      parcel.position.set(.161+.011*cos(step),1.115+(tall?.061:0)+bob,.323+.019*sin(step))
      parcel.rotation.set(.019*sin(step),-.167+.044*cos(step),.017*sin(step))
    }else{
      // Keep a few millimetres of elbow flex even at the bottom of a long step.
      parcel.position.set(.323+.012*cos(step),(tall?.837:.893)+bob,.061+.062*sin(step))
      parcel.rotation.set(-.152*sin(step-.29),.024*cos(step),.034)
    }
    // Track each guest’s shoulders on the walk. The shelf still fixes the starting
    // height during collection, before the guest has lifted the order.
    parcel.position.y+=rise
    if(parcel.userData.collect)receive(parcel,parcel.userData.collect,rise)
    for(const pose of arms)pose(parcel,time)
  }
}
