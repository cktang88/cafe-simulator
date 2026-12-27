import * as T from 'three'
import {hold,type Grip} from './prepGrip'

// The operator faces local +Z. The left arm lies on the +X side, the
// right arm on -X. The same sculpt is mirrored at the wrist. Only the
// knit and sleeve rotate toward the elbow when the palm turns.
const up=new T.Vector3(0,1,0)
export class OwnerHand{
  private readonly pivot=new T.Vector3()
  private readonly approach=new T.Vector3()
  private readonly right=new T.Vector3()
  private readonly matrix=new T.Matrix4()
  private readonly inverse=new T.Quaternion()
  private readonly normal=new T.Vector3()
  private readonly alignment=new T.Quaternion()
  readonly hand:T.Group
  readonly cuff:T.Object3D
  readonly sleeve:T.Object3D
  constructor(root:T.Group,readonly pose:Grip,readonly side:1|-1){
    const hand=this.hand=hold(root,pose,0,0,0,0)!
    hand.name=side===1?'Left glove':'Right glove'
    hand.scale.x*=-side
    hand.rotation.y=Math.PI
    this.cuff=hand.getObjectByName('knit')!
    this.sleeve=hand.getObjectByName('sleeve')!
  }
  // Orient the knuckle line along the implement while keeping the
  // wrist as close as possible to the forearm's direction of approach.
  grasp(target:T.Vector3,axis=up,offset=0,roll=0){
    this.approach.set(.24*this.side-target.x,.024,-1)
    this.approach.projectOnPlane(axis).normalize()
    if(roll)this.approach.applyAxisAngle(axis,roll)
    this.right.crossVectors(axis,this.approach)
    this.hand.quaternion.setFromRotationMatrix(this.matrix.makeBasis(this.right,axis,this.approach))
    this.hand.position.copy(target).addScaledVector(axis,offset)
    if(this.pose==='glass'||this.pose==='bottle'){
      this.hand.position.addScaledVector(this.right,this.side*(this.pose==='glass'?-.015:-.001))
    }
    this.elbow()
  }
  support(target:T.Vector3,rotation?:T.Quaternion){
    this.hand.position.copy(target)
    this.hand.quaternion.setFromAxisAngle(up,Math.PI-.18*this.side)
    if(rotation)this.hand.quaternion.premultiply(rotation)
    this.elbow()
  }
  point(target:T.Vector3,angle=0){
    this.hand.rotation.set(angle,Math.PI,-1.17*this.side,'YXZ')
    this.pivot.set(-.038*this.side,.008,-.06).applyQuaternion(this.hand.quaternion)
    this.hand.position.copy(target).sub(this.pivot)
    this.elbow()
  }
  // The cuff shares the end of the glove mesh. Stretch along the arm
  // only, from the wrist to below the lower edge of the operator view.
  elbow(){
    const hand=this.hand
    this.pivot.set(-.045*this.side,-.003,.125).applyQuaternion(hand.quaternion).add(hand.position)
    const dir=this.normal.set(.329*this.side,1.055,-.504).sub(this.pivot)
    const length=dir.length()
    dir.normalize().applyQuaternion(this.inverse.copy(hand.quaternion).invert())
    dir.x*=-this.side
    this.alignment.setFromUnitVectors(up,dir)
    this.sleeve.quaternion.copy(this.alignment)
    this.cuff.quaternion.copy(this.alignment)
    this.sleeve.scale.y=Math.max(1,length/.52)
    this.sleeve.position.copy(this.cuff.position).addScaledVector(dir,-22*(this.sleeve.scale.y-1))
  }
}

