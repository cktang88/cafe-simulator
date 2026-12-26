import * as T from 'three'
import {limb} from './limb'

// Seated captures were recorded with open space below the knee. Place
// each shoe between the chair ring and the café table's center support.
// Preserve the rig's original sole angle, including the heels on dress shoes.
export function seatPose(actor:T.Group,rig:string,seed:number) {
  const body=actor.getObjectByName('actor_body') as T.SkinnedMesh
  const sole=body.geometry.boundingBox?.min.y??0
  const legs=['L','R'].map((side,i)=>{
    const sign=i?-1:1
    const solve=limb(actor,side+'Thigh',side+'Calf',side+'Foot')
    const ankle=actor.getObjectByName(side+'Foot')!
    const h=ankle.getWorldPosition(new T.Vector3()).y-sole
    const toe=actor.getObjectByName(side+'Toe0')!,restToe=toe.quaternion.clone()
    const flat=ankle.getWorldQuaternion(new T.Quaternion())
    const pole=new T.Vector3(sign*(rig==='f'?.025:.098),0,1)
    const goal=new T.Vector3(),angle=new T.Quaternion(),turn=new T.Euler()
    const z=(rig==='f'?.219:.218)+sign*(.5-seed)*.018
    return (t:number,rise:number,stool:boolean) => {
      const weight=T.MathUtils.smoothstep(t,.004,.535)
      const shift=T.MathUtils.smoothstep(t,0,1)
      const forward=stool?.268:z
      const height=stool?h-.031*shift:h-rise
      goal.set(sign*(rig==='f'?.069:.078),height,-.021+shift*(forward+.021))
      turn.set(stool?.32*shift:0,sign*(stool?.09:rig==='f'?.392:.335)*shift,0,'YXZ')
      angle.setFromEuler(turn).multiply(flat)
      solve(weight,goal,pole,angle)
      toe.quaternion.slerp(restToe,weight)
    }
  })
  return (seated:number,seatHeight?:number) => {
    if(seated<.004)return
    const rise=seatHeight===undefined?0:seated*((rig==='f'?.018:.007)+seatHeight-.48)
    for(const leg of legs)leg(seated,rise,(seatHeight??0)>.6)
  }
}
