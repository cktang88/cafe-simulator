import type {Group} from 'three'
import {preferenceRoll} from '../sim/common'

// The guest library shares two motion rigs. Vary the distances between
// joints on the visitor's own skeleton, in metres. An outstretched arm
// and the props it holds must keep their original scale.
export function guestBuild(name:string,member=0){
  const roll=(key:number)=>preferenceRoll(name,key+member*313)*2-1
  const height=.046*roll(861)+.008*roll(862)
  // A broader frame is a little more common on a taller visitor.
  const breadth=.15*height+.021*roll(863)
  return {height,breadth}
}

export function fitGuestBuild(root:Group,actor:Group){
  // All six lengths are bind offsets, not animated translations. Both
  // rigs have local +X along the spine and along each clavicle.
  const points=['Spine1','Spine2','Neck','Head','LUpperArm','RUpperArm']
    .map(name=>actor.getObjectByName(name)!.position)
  const [lower,upper,neck,head,left,right]=points
  const lengths=points.map(p=>p.x)
  const trunk=lengths[0]+lengths[1]+lengths[2]
  let visitor:string|undefined,seat=0,weight=0,height=0,breadth=0
  return (standing:number)=>{
    const {customer,member=0}=root.userData
    if(visitor===customer&&member===seat&&standing===weight)return
    if(visitor!==customer||member!==seat){
      visitor=customer
      seat=member
      const body=customer?guestBuild(customer,member):undefined
      height=body?.height??0
      breadth=body?.breadth??0
    }
    // Seat movement already has a smooth weight. Each seated rig fits a
    // specific chair, keyboard, phone and cup, including their reach.
    weight=standing
    const rise=height*.88*standing
    root.userData.shoulderRise=rise
    const factor=1+rise/trunk
    lower.x=lengths[0]*factor
    upper.x=lengths[1]*factor
    neck.x=lengths[2]*factor
    head.x=lengths[3]+height*.12*standing
    left.x=lengths[4]+breadth*.5*standing
    right.x=lengths[5]+breadth*.5*standing
  }
}
