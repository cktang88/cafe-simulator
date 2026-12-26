import * as T from 'three'
import {limb} from './limb'

// Coordinates are shared with the cups on the bar. The wrist is set back
// half a palm, measured to the base of the model's middle finger.
export function workPose(actor:T.Group) {
  const arms = ['L','R'].map((side,i)=>{
    const sign = i ? -1 : 1
    const arm = limb(actor,side+'UpperArm',side+'Forearm',side+'Hand')
    const palm = actor.getObjectByName(side+'Finger2')!.position.clone().multiplyScalar(.5)
    const target = new T.Vector3(), pole = new T.Vector3()
    const forward = new T.Vector3(), offset = new T.Vector3()
    const hand = new T.Quaternion(), steer = new T.Quaternion()
    const wrist = actor.getObjectByName(side+'Hand')!
    const chain:T.Object3D[]=[]
    for(let b:T.Object3D|null=wrist;b && b!==actor;b=b.parent)chain.unshift(b)
    return (weight:number,brew:number,time:number) => {
      const mix = 1-brew
      const whisk = (i ? .003 : .013)*mix
      const stir = time*9.7
      target.set(-.025-brew*.025+sign*(.077+.018*brew)+whisk*Math.cos(stir),
        1.04+.295*brew+.01*Math.cos(time*4.7+i),
        .36-.025*brew+whisk*Math.sin(stir))
      pole.set(.73*sign,-1,-.21)

      // Steer the captured wrist towards the vessel. Keep twist from the
      // recording so these motions retain small variations in the grip.
      hand.identity()
      for (const b of chain) hand.multiply(b.quaternion)
      forward.set(-sign*.51, .21*brew-.39*mix,.82).normalize()
      offset.copy(palm).normalize().applyQuaternion(hand)
      steer.setFromUnitVectors(offset,forward)
      hand.premultiply(steer)
      target.sub(offset.copy(palm).applyQuaternion(hand))
      arm(weight,target,pole,hand)
    }
  })
  return (mix:number,brew:number,time:number) => {
    const amount=mix+brew
    if(amount<.018)return
    const weight=T.MathUtils.smoothstep(amount,.018,.934)
    for(const arm of arms)arm(weight,brew/amount,time)
  }
}
