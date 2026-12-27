import * as T from 'three'
import {hold,type Grip} from './prepGrip'
import {OwnerSleeve} from './ownerSleeve'

// The operator faces local +Z. The left arm lies on the +X side, the
// right arm on -X. The same sculpt is mirrored at the wrist. Only the
// knit and sleeve rotate toward the elbow when the palm turns.
const up=new T.Vector3(0,1,0)
export class OwnerHand{
  private readonly pivot=new T.Vector3()
  private readonly approach=new T.Vector3()
  private readonly right=new T.Vector3()
  private readonly matrix=new T.Matrix4()
  private readonly arm:OwnerSleeve
  readonly hand:T.Group
  readonly cuff:T.Mesh
  readonly sleeve:T.Mesh
  constructor(root:T.Group,readonly pose:Grip,readonly side:1|-1){
    const hand=this.hand=hold(root,pose,0,0,0,0)!
    hand.name=side===1?'Left glove':'Right glove'
    hand.scale.x*=-side
    hand.rotation.y=Math.PI
    this.cuff=hand.getObjectByName('knit') as T.Mesh
    this.sleeve=hand.getObjectByName('sleeve') as T.Mesh
    this.arm=new OwnerSleeve(hand,this.cuff,this.sleeve,side)
  }
  // Orient the knuckle line along the implement while keeping the
  // wrist as close as possible to the forearm's direction of approach.
  grasp(target:T.Vector3,axis=up,offset=0,roll=0,radius=.04){
    this.approach.set(.24*this.side-target.x,.024,-1)
    this.approach.projectOnPlane(axis).normalize()
    if(roll)this.approach.applyAxisAngle(axis,roll)
    this.right.crossVectors(axis,this.approach)
    this.hand.quaternion.setFromRotationMatrix(this.matrix.makeBasis(this.right,axis,this.approach))
    this.hand.position.copy(target).addScaledVector(axis,offset)
    if(this.pose==='glass'||this.pose==='bottle'){
      this.hand.position.addScaledVector(this.right,this.side*(this.pose==='glass'?.025-radius:-.001))
    }else if(this.pose==='handle'&&offset){
      // A wire pitcher handle or cocoa stirrer sits in the crook of
      // the first finger. The wider bag handles meet at the fist.
      const stirrer=offset>.1
      this.hand.position.addScaledVector(this.right,this.side*(stirrer?.012:.007))
        .addScaledVector(this.approach,stirrer?-.011:.001)
    }else if(this.pose==='whisk'&&offset>=.1){
      this.hand.position.addScaledVector(this.right,this.side*.002).addScaledVector(this.approach,-.003)
    }else if(this.pose==='whisk'){
      // The ice scoop's grip is 18 mm wide against the 34 mm chasen.
      this.hand.position.addScaledVector(this.right,-this.side*.011).addScaledVector(this.approach,.003)
    }
    this.elbow()
  }
  support(target:T.Vector3,rotation?:T.Quaternion){
    this.hand.position.copy(target)
    this.hand.quaternion.setFromAxisAngle(up,Math.PI+(this.pose==='clamp'?.043:-.18)*this.side)
    if(rotation)this.hand.quaternion.premultiply(rotation)
    this.elbow()
  }
  point(target:T.Vector3,angle=0,yaw=0){
    this.hand.rotation.set(angle,Math.PI+yaw,-1.17*this.side,'YXZ')
    this.pivot.set(-.038*this.side,.008,-.06).applyQuaternion(this.hand.quaternion)
    this.hand.position.copy(target).sub(this.pivot)
    this.elbow()
  }
  elbow(){this.arm.pose()}
}
