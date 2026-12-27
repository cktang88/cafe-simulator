import * as T from 'three'
import {hold,type Grip} from './prepGrip'
import {spin} from './barGeometry'

// A rolled jersey edge and folds gathered at the elbow. Build the two
// surfaces once. Every glove shares the same cloth, normals and UVs.
function workSleeve(){
  const {sin,cos}=Math
  const cuff=spin([[1,-5],[30,-5],[32,-3],[33,-1],[32,1],[32,21],[34,22],[33,25],[1,25]],80,
    (p,a)=>{p.x*=1+.023*cos(a*40);p.z*=1.16+.024*cos(a*40)})
  const folds:number[]=[]
  const body=spin([[29,17],[35,23],[37,26],[35,30],[39,34],[41,42],[38,50],[43,57],[43,64],
    [40,72],[44,82],[43,87],[47,94],[46,106],[43,114],[45,133],[49,158],[53,177],[52,194],
    [56,202],[57,210],[53,222],[57,232],[58,237],[52,246],[54,253],[60,264],[59,272],[54,283],
    [57,291],[60,302],[58,324],[63,358],[67,421],[71,520]],36,(p,a,i)=>{
      const y=p.y
      const full=T.MathUtils.smoothstep(y,26,72)
      const turn=.011*y
      const ripple=1+.039*cos(7*a+turn)+.031*sin(4*a-turn)+.019*sin(10*a+turn)
      const fold=sin(3*a+.93*turn)+.43*sin(5*a-.83*turn)
      p.x*=ripple
      p.z*=ripple*1.1
      p.y+=full*(fold*7+5*sin(a-.57*turn))
      if(!folds[i])folds[i]=y
    })
  const uv=body.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setY(i,folds[i%folds.length]/520)
  return {cuff,body}
}
let tailoring:ReturnType<typeof workSleeve>|undefined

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
  readonly cuff:T.Mesh
  readonly sleeve:T.Mesh
  constructor(root:T.Group,readonly pose:Grip,readonly side:1|-1){
    const hand=this.hand=hold(root,pose,0,0,0,0)!
    hand.name=side===1?'Left glove':'Right glove'
    hand.scale.x*=-side
    hand.rotation.y=Math.PI
    this.cuff=hand.getObjectByName('knit') as T.Mesh
    this.sleeve=hand.getObjectByName('sleeve') as T.Mesh
    const {cuff,body}=tailoring??=workSleeve()
    this.cuff.geometry=cuff
    this.sleeve.geometry=body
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
    const dir=this.normal.set(.341*this.side,1.048,-.344).sub(this.pivot)
    const length=dir.length()
    dir.normalize().applyQuaternion(this.inverse.copy(hand.quaternion).invert())
    dir.x*=-this.side
    this.alignment.setFromUnitVectors(up,dir)
    this.sleeve.quaternion.copy(this.alignment)
    this.cuff.quaternion.copy(this.alignment)
    this.sleeve.scale.y=Math.max(1,length/.52)
    this.sleeve.position.copy(this.cuff.position).addScaledVector(dir,-17*(this.sleeve.scale.y-1))
  }
}

