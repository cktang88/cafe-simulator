import type {Group} from 'three'

export const pickupMark={x:.624,z:-.91,yaw:-.16}

// A sight line just outside the pastry case clears its brass frame.
// The camera and the guest's attention use the same point, including
// at a narrower pass beside a table.
export const passLens={y:1.69,z:-.589}
export function passEyeX({x,z}:{x:number,z:number}){
  return x+Math.max(.79,(passLens.z-z)*.91)
}
export function facingPass(eye:{x:number,y:number,z:number}){
  return eye.x>1.08&&Math.abs(eye.y-passLens.y)<.001&&Math.abs(eye.z-passLens.z)<.001
}

// The front of the line and the pickup queue can both be full.
// From directly behind the till the guest in front masks their
// neighbor. Move across the bar to look down the open side instead.
export function lookAlongPass(actors:Group,customer:string){
  const people=actors.children
  const guest=people.find(a=>a.userData.member===0&&a.userData.customer===customer)
  if(!guest||guest.userData.activity!=='waiting'||!guest.userData.ready)return
  const {x,z}=guest.position
  if(x<.30||z> -1.3||z< -4.85)return
  return {x,z}
}

// The customer collecting a drink stands one place to the right of the
// till when someone else is ordering. Use the actual pose, not ticket
// status. They can still be at the register while the clock is paused.
// Two fixed views keep the room cache valid through walking and idle poses.
export function pickupSide(actors:Group,customer:string){
  const guest=actors.children.find(a=>a.userData.member===0&&a.userData.customer===customer)
  return !!guest&&guest.position.z> -1.3&&guest.position.x>pickupMark.x/2
}
