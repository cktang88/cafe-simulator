import type {Group} from 'three'

export const pickupMark={x:.624,z:-.91,yaw:-.16}

// The customer collecting a drink stands one place to the right of the
// till when someone else is ordering. Use the actual pose, not ticket
// status. They can still be at the register while the clock is paused.
// Two fixed views keep the room cache valid through walking and idle poses.
export function pickupSide(actors:Group,customer:string){
  const guest=actors.children.find(a=>a.userData.member===0&&a.userData.customer===customer)
  return !!guest&&guest.position.z> -1.3&&guest.position.x>pickupMark.x/2
}
