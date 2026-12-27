import * as T from 'three'
import {limb} from './limb'
import {sleeve} from './guestHands'

// Coordinates in the worker's frame, shared by the IK targets, props and gaze.
export const tray=new T.Vector3(-.05,1.332,.335)
export const bowl=new T.Vector3(-.025,.94,.36)
export const frontBowl=new T.Vector3(-.025,1.036,.445)
export const frontAim=frontBowl.clone().add(new T.Vector3(0,.078,0))
export const whiskTip=new T.Vector3(.009,.064,.012)
export const whiskAxis=new T.Vector3(.36,.93,-.12).normalize()
const grip=whiskTip.clone().addScaledVector(whiskAxis,.126)
// Allow for model-specific hand and cuff thickness at the bowl rim.
const brace=[.101,.107,.103,.101,.103]
const curls=[[44,69,51],[46,76,53],[40,70,47],[17,53,42]]
const {degToRad,smoothstep}=T.MathUtils

// The local X axis runs along the metacarpals. Local Y is the palm normal.
// The direction of Z is reversed between left and right thumb knuckles.
function orientation(x:T.Vector3,y:T.Vector3){
  x.normalize()
  const z=new T.Vector3().crossVectors(x,y).normalize()
  y.crossVectors(z,x)
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
}

function fingers(actor:T.Group,side:string,sign:number) {
  const joints:{bone:T.Object3D,hold:T.Quaternion,stir:T.Quaternion}[]=[]
  const q=(x:number,y:number,z:number)=>new T.Quaternion().setFromEuler(
    new T.Euler(degToRad(x*sign),degToRad(y*sign),degToRad(z)))
  for(let f=0;f<5;f++)for(let j=0;j<3;j++){
    const bone=actor.getObjectByName(side+'Finger'+f+(j?j:''))!
    // Each grip opposes the thumb separately. The other fingers flex
    // around a slim handle, a much wider bowl, or the underside of a tray.
    const hold=f===0?[q(112,14,-37),q(0,0,21),q(0,0,16)][j]
      :q(0,j?0:f-2,[1,3,4][j])

    const stir=f===0?[q(108,12,-48),q(0,0,31),q(0,0,23)][j]
      :q(j?0:-3,j?0:3-f,sign>0?curls[f-1][j]:[25,34,17][j]-(f-2)*3)
    if(sign>0&&f===0&&j===0)stir.premultiply(q(0,0,22))
    joints.push({bone,hold,stir})
  }
  const local=new T.Quaternion()
  return (weight:number,brew:number)=>{
    for(const {bone,hold,stir} of joints){
      local.slerpQuaternions(stir,hold,brew)
      bone.quaternion.slerp(local,weight)
    }
  }
}

export function workPose(actor:T.Group,offset:T.Vector3,id:number) {
  const arms = ['L','R'].map((side,i)=>{
    const sign = i ? -1 : 1
    const arm = limb(actor,side+'UpperArm',side+'Forearm',side+'Hand')
    const curl = fingers(actor,side,sign)
    const relax = sleeve(actor,side,true)
    const pole = new T.Vector3(.73*sign,-1,-.21)
    const target = new T.Vector3(), hand = new T.Quaternion()
    const carry = orientation(new T.Vector3(-sign*.64,-.034,.77),new T.Vector3(-sign*.49,.775,-.4))
    const support = orientation(new T.Vector3(-.012,-.15,.988),new T.Vector3(.994,-.147,.013))
    const along = new T.Vector3(-.61,-.11,.79).projectOnPlane(whiskAxis)
    const stir = i ? support : orientation(along, new T.Vector3().crossVectors(along,whiskAxis))
    const tall=actor.getObjectByName(side+'Finger2')!.position.x>.095
    const serveAt = tray.clone().add(new T.Vector3(sign*.143,tall?-.0275:-.0214,-.084))
    const mixAt = bowl.clone()
    if(i) mixAt.add(new T.Vector3(-brace[id],.084,-.069))
    else mixAt.add(grip).sub(new T.Vector3(.09,tall?.033:.031,.001).applyQuaternion(stir))
    const frontAt=mixAt.clone().sub(bowl).add(frontBowl)
    return (weight:number,brew:number,front:boolean) => {
      target.copy(front?frontAt:mixAt)
      // Only the whisk hand follows the stroke. The other braces the bowl.
      if(!i)target.add(offset)
      target.lerp(serveAt,brew)
      hand.slerpQuaternions(stir,carry,brew)
      arm(weight,target,pole,hand)
      relax(weight,false)
      curl(weight,brew)
    }
  })
  return (mix:number,brew:number,time:number,front=false) => {
    const amount=mix+brew
    if(amount<.018)return
    const weight=smoothstep(amount,.018,.89)
    const t=time*12.4+.62*Math.sin(time*2.67)
    const speed=.78+.22*Math.sin(time*2.36)
    offset.set(.017*speed*Math.sin(t),.0021*Math.sin(t*2),.007*Math.cos(t))
    for(const arm of arms)arm(weight,brew/amount,front)
  }
}
