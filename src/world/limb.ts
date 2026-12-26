import * as T from 'three'

// Two-bone IK in the actor's local frame. The pole attracts the elbow or
// knee, while the captured pose supplies the remaining twist. All vectors
// are reused. No traversal of the room or update of the whole skeleton.
export function limb(actor:T.Group, base:string, hinge:string, tip:string) {
  const upper = actor.getObjectByName(base)!
  const lower = actor.getObjectByName(hinge)!
  const end = actor.getObjectByName(tip)!
  const a = lower.position.length(), b = end.position.length()
  const ancestors:T.Object3D[] = []
  for (let p=upper.parent;p && p!==actor;p=p.parent) ancestors.unshift(p)
  const origin = new T.Vector3(), temp = new T.Vector3()
  const parent = new T.Quaternion(), u = new T.Quaternion(), l = new T.Quaternion()
  const currentUpper = new T.Vector3(), currentLower = new T.Vector3()
  const delta = new T.Quaternion(), local = new T.Quaternion()
  const axis = new T.Vector3(), bend = new T.Vector3(), reach = new T.Vector3()
  const rotate = (from:T.Vector3,to:T.Vector3,q:T.Quaternion) => {
    delta.setFromUnitVectors(from, to.normalize())
    q.premultiply(delta).normalize()
  }
  const apply = (bone:T.Object3D,p:T.Quaternion,q:T.Quaternion,w:number) => {
    bone.quaternion.slerp(local.copy(p).invert().multiply(q),w)
  }
  return (weight:number,goal:T.Vector3,pole:T.Vector3,orientation:T.Quaternion,elbowX?:number) => {
    if (weight < .001) return
    origin.set(0,0,0)
    parent.identity()
    for (const p of ancestors) {
      origin.add(temp.copy(p.position).applyQuaternion(parent))
      parent.multiply(p.quaternion)
    }
    origin.add(temp.copy(upper.position).applyQuaternion(parent))
    u.multiplyQuaternions(parent,upper.quaternion)
    l.multiplyQuaternions(u,lower.quaternion)
    currentUpper.copy(lower.position).normalize().applyQuaternion(u)
    currentLower.copy(end.position).normalize().applyQuaternion(l)

    axis.subVectors(goal,origin)
    const span = T.MathUtils.clamp(axis.length(),Math.abs(a-b)+.0005,a+b-.0005)
    axis.normalize()
    // Intersect circles of radii a and b in the plane of the bend.
    const along = (a*a-b*b+span*span)/(2*span)
    const offset = Math.sqrt(Math.max(0,a*a-along*along))
    // For two people sitting shoulder to shoulder, fit the elbow in
    // the space between one rib cage and the next sleeve. Intersect the
    // elbow's rotation circle with this lateral plane. The lower of the
    // two solutions keeps a diner’s forearm below the upper arm.
    const yz=elbowX===undefined?0:Math.hypot(axis.y,axis.z)
    if(elbowX!==undefined&&yz>.01){
      const lateral=T.MathUtils.clamp((elbowX-origin.x-along*axis.x)/yz,-offset,offset)
      const down=Math.sqrt(Math.max(0,offset*offset-lateral*lateral))
      bend.set(yz*lateral,(-axis.x*axis.y*lateral-axis.z*down)/yz,
        (-axis.x*axis.z*lateral+axis.y*down)/yz).addScaledVector(axis,along)
    }else{
      bend.copy(pole).addScaledVector(axis,-axis.dot(pole))
      if (bend.lengthSq()<.0001) bend.copy(currentUpper).addScaledVector(axis,-axis.dot(currentUpper))
      bend.setLength(offset).addScaledVector(axis,along)
    }
    reach.copy(axis).multiplyScalar(span).sub(bend)
    rotate(currentUpper,bend,u)
    rotate(currentLower,reach,l)
    apply(upper,parent,u,weight)
    apply(lower,u,l,weight)
    apply(end,l,orientation,weight)
  }
}
