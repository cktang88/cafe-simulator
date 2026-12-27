import * as T from 'three'
import type {Parcel} from './carryOrder'
import type {Pose} from './seating'

const {smoothstep,lerp,clamp}=T.MathUtils
const end=1.14
export type Collection={
  age:number
  start:Pose
  reach:Pose
  position:T.Vector3
  rotation:T.Quaternion
  local:T.Vector3
  angle:T.Quaternion
  wrist:T.Quaternion
}

// A customer waiting by the register can step closer to the edge while
// reaching out. During a rush the sale sometimes happens while a customer
// is already turning, or far back in line. Keep that journey uninterrupted.
export function collectAt(a:Pose,item:Parcel){
  const {x,z,yaw}=a,kind=item.userData.kind
  const dx=item.position.x-(kind==='tray'?0:kind==='bag'?.217:.145)-x
  const bearing=Math.atan2(Math.sin(yaw),Math.cos(yaw))
  if(Math.abs(dx)>.352||Math.abs(bearing)>.54||z< -1||z>-.679)return
  item.userData.collect={
    start:{x,z,yaw:bearing},age:0,
    reach:{x:x+clamp(dx,-.137,.137),z:-.746,yaw:clamp((dx-clamp(dx,-.137,.137))*2,-.294,.21)},
    position:item.position.clone(),rotation:item.quaternion.clone(),
    local:new T.Vector3(),angle:new T.Quaternion(),wrist:new T.Quaternion(),
  }
  stepToPickup(a,item,0)
}

// Keep the parcel planted in world space as the customer leans in. The
// animated skeleton and wrist targets are in the customer's local frame.
export function stepToPickup(a:Pose,item:Parcel,dt:number){
  const pickup=item.userData.collect
  if(!pickup)return false
  const {start,reach,position,rotation,local,angle}=pickup
  pickup.age+=dt
  const t=pickup.age
  const advance=smoothstep(t,.012,.343)*(1-smoothstep(t,.49,end))
  for(const k of ['x','z','yaw'] as const)a[k]=lerp(start[k],reach[k],advance)
  if(t>=end){
    delete item.userData.collect
    return false
  }
  // Apply inverse yaw before the local grip rotation. No matrix lookups
  // are needed, even on the first frame of an off-screen handoff.
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw)
  const x=position.x-a.x,z=position.z-a.z
  local.set(c*x-s*z,position.y,s*x+c*z)
  angle.set(0,-Math.sin(a.yaw*.5),0,Math.cos(a.yaw*.5)).multiply(rotation)
  return true
}

export function receive(item:Parcel,p:Collection,rise=0){
  const t=p.age
  const bag=item.userData.kind==='bag'
  const pull=smoothstep(t,.416,bag?1.056:.81)
  const up=smoothstep(t,.356,.608)
  const lower=smoothstep(t,bag?.634:.562,end)
  if(bag){
    // As the bag drops below the waist the wrist rolls around the paper
    // handles. The handles stay inside the fingers throughout the arc.
    // A lower shoulder needs a little more roll at the top of the lift.
    // The initial grip and final carrying angle stay the same.
    const roll=(-.805+1.72*Math.min(0,rise)*up)*(1-smoothstep(t,.511,1.072))
    p.wrist.set(Math.sin(roll),0,0,Math.cos(roll))
  }
  const high=bag?p.local.y+.041:item.position.y+.023
  const y=lerp(lerp(p.local.y,high,up),item.position.y,lower)
  item.position.lerp(p.local,1-pull)
  if(bag){
    // Draw the purchase clear of the edge before lowering it, keeping a
    // little space between the elbow and the body as it descends.
    const outward=smoothstep(t,.4,.659)*(1-smoothstep(t,.703,1.11))
    item.position.x+=.118*outward
    item.position.z-=.127*outward
  }
  item.position.y=y
  item.quaternion.slerp(p.angle,1-smoothstep(t,.461,end))
}
