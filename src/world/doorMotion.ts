import {MathUtils,type Object3D} from 'three'

// Two outward swings leave the front row of chairs and the path to the
// window free. Detect arrivals early, before the outer edge reaches them.
export function swingDoor(leaf:Object3D,side:number,fraction:number){
  leaf.rotation.y=fraction===0?0:-side*1.538*MathUtils.smoothstep(fraction,0,1)
}

export function automaticDoor(leaf:Object3D|undefined,side:number) {
  let angle=0,hold=0
  return {
    side,leaf,
    advance(seconds:number,approach:boolean,occupied:boolean){
      if(!leaf||!seconds)return false
      if(approach||occupied&&angle>0)hold=.88
      else hold=Math.max(0,hold-seconds)
      const next=MathUtils.clamp(angle+(hold?seconds/.84:-seconds/1.46),0,1)
      if(next===angle)return false
      angle=next
      swingDoor(leaf,side,angle)
      return true
    }
  }
}
