import * as T from 'three'
import {barY,teaY} from './servicePoints'
import {jugSize,milkLevel} from './milkLevel'

const {smoothstep:s}=T.MathUtils
export const jugAngle=.41

export class SetupMotion{
  cup=new T.Vector3()
  pivot=new T.Vector3()
  rotation=new T.Quaternion()
  grip=new T.Vector3()
  axis=new T.Vector3()
  phase=0
  flow=0
  level=0
  size=1

  pour(t:number,ml:number){
    this.phase=t
    const lift=s(t,.03,.47),lower=s(t,.707,.99)
    const over=s(t,.04,.357)*(1-s(t,.76,.99))
    this.flow=s(t,.307,.416)*(1-s(t,.697,.79))
    // A 210 mL latte fills the 82 mm foot by about 43 mm before
    // aeration. Leave less for a cortado and room for the vortex.
    this.size=jugSize(ml)
    this.level=milkLevel(ml*s(t,.317,.808),this.size)
    this.cup.set(.04,barY,.438)
    const tip=.18+1.26*lift+.22*s(t,.41,.75)-1.42*lower
    // The right corner of the foot is lowest while the bottle lifts.
    // Keep the full 98 mm bottle clear of the worktop, even mid-turn.
    const liftY=Math.max(.181+.128*(1-over),.299*Math.cos(tip)+.023*Math.sin(tip)+.012)
    this.pivot.set(this.cup.x-.015-.16*(1-over),barY+liftY,.431-.028*(1-over))
    this.rotation.setFromAxisAngle(this.axis.set(0,0,1),-tip)
    this.grip.set(-.026,-.041,0).applyQuaternion(this.rotation).add(this.pivot)
    this.axis.set(0,1,0).applyQuaternion(this.rotation)
  }

  check(t:number,front:boolean,target?:T.Vector3){
    this.phase=t
    const read=s(t,0,.31)*(1-s(t,.538,.962))
    const hold=1-s(t,.375,.949)
    this.cup.set(.116,front?barY:teaY,.427)
    if(target)this.cup.copy(target)
    this.cup.x+=.026*hold
    this.cup.y+=(1.184-(front?barY:teaY))*hold
    this.cup.z-=.068*hold
    this.pivot.set(-.143+.043*read,1.164+.143*read,.348+.05*read)
    this.rotation.setFromAxisAngle(this.axis.set(1,0,0),-.27-.31*read)
    this.axis.set(0,1,0).applyQuaternion(this.rotation)
    this.grip.copy(this.pivot).addScaledVector(this.axis,-.005)
  }
}
