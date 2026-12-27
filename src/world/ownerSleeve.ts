import * as T from 'three'
import {spin,type Profile} from './barGeometry'

const {sin,cos}=Math
const up=new T.Vector3(0,1,0)
const forearm=.274
const folds:Profile=[
  [32,16],[36,22],[37,28],[34,32],[37,37],[38,45],[36,52],[42,57],[43,64],
  [39,72],[43,82],[44,88],[41,98],[46,107],[43,116],[46,135],[50,161],
  [52,188],[56,203],[58,210],[54,219],[56,228],[60,234],[54,244],[51,250],
  [55,255],[62,263],[62,271],[55,280],[52,286],[57,291],[63,303],[61,321],
  [60,334],[64,351],[62,362],[65,389],[68,411],[64,429],[66,453],[71,465],
  [67,490],[72,529],[74,568],[72,603],[77,660],[78,761],[80,867],[82,1040],[82,1230],
]
const stride=folds.length

// Author the knit and gathered cotton in millimetres, with one texture
// coordinate per physical length. The material does not stretch on reach.
function cut(){
  const cuff=spin([[16,-10],[31,-10],[35,-8],[37,-4],[36,0],[36,18],[38,20],[38,24],[36,27],[15,27]],
    80,(p,a)=>{p.x*=1+.023*cos(40*a);p.z*=1.12+.024*cos(40*a)})
  const body=spin(folds,32,(p,a)=>{
    const y=p.y
    const full=T.MathUtils.smoothstep(y,25,76)
    const turn=.011*y
    const ripple=1+.039*cos(7*a+turn)+.033*sin(4*a-turn)+.019*sin(10*a+turn)
    const fold=sin(3*a+.93*turn)+.53*sin(5*a-.83*turn)
    p.x*=ripple
    p.z*=ripple*1.072
    p.y+=full*(fold*6+5*sin(a-.57*turn))
  })
  const {position,uv}=body.attributes
  const color=new T.BufferAttribute(new Float32Array(3*position.count),3)
  const seam=cuff.attributes.position
  const rib=new T.BufferAttribute(new Float32Array(3*seam.count),3)
  cuff.setAttribute('color',rib)
  const edge=[.34,.56,.9,1.1,.91,.83,1.04,.97,.51,.36]
  for(let i=0;i<rib.count;i++){
    const b=edge[i%edge.length]
    rib.setXYZ(i,b,b,b)
  }
  for(let i=0;i<uv.count;i++){
    const j=i%stride
    const [r,y]=folds[j]
    uv.setY(i,y/520)
    // Shade the valleys between gathered rings. Seams of the knit put
    // a smaller, sharper band of occlusion across the top of the cloth.
    const pocket=Math.max(0,((folds[j-1]?.[0]??r)+(folds[j+1]?.[0]??r))*.5-r)
    const b=(y<23?.33:y<31?.77:1.04)-pocket*.058
    color.setXYZ(i,b,b,b)
  }
  body.setAttribute('color',color)
  return {cuff,body}
}

// Tuck the end of the nitrile glove inside the wrist rib. Its original
// straight collar was sculpted for the separately posed manual workstation.
const gloves=new WeakMap<T.BufferGeometry,T.BufferGeometry>()
function tuck(source:T.BufferGeometry){
  let tucked=gloves.get(source)
  if(tucked)return tucked
  tucked=source.clone()
  const p=tucked.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const k=T.MathUtils.smoothstep(z,95,141)
    if(k)p.setXYZ(i,x+(45-x)*k*.4,y+(-3-y)*k*.42,z-Math.max(z-122,0)*.81)
  }
  // Recalculate in floating point. The packed source normals use signed
  // bytes and would saturate during area-weighted accumulation.
  const old=tucked.attributes.normal
  tucked.deleteAttribute('normal')
  tucked.computeVertexNormals()
  const next=tucked.attributes.normal
  for(let i=0;i<p.count;i++)if(p.getZ(i)<92)next.setXYZ(i,old.getX(i),old.getY(i),old.getZ(i))
  gloves.set(source,tucked)
  return tucked
}

let pattern:ReturnType<typeof cut>|undefined
const fabrics=new WeakMap<T.Material,T.Material>()
function fabric(mesh:T.Mesh){
  const m=mesh.material as T.MeshStandardMaterial
  let cloth=fabrics.get(m)
  if(!cloth){
    cloth=m.clone()
    cloth.vertexColors=true
    fabrics.set(m,cloth)
  }
  mesh.material=cloth
}

// Bend the existing sleeve in one pass. A short circular-looking bend
// straddles the elbow. The far end continues behind the first-person
// crop, including the wider lens used on portrait phones.
export class OwnerSleeve{
  private readonly template:T.BufferGeometry
  private readonly lastPosition=new T.Vector3(NaN)
  private readonly lastRotation=new T.Quaternion()
  private readonly axis=new T.Vector3()
  private readonly elbow=new T.Vector3()
  private readonly behind=new T.Vector3()
  private readonly tangent=new T.Vector3()
  private readonly wrist=new T.Vector3()
  private readonly rotation=new T.Quaternion()
  private readonly inverse=new T.Quaternion()
  private readonly frame=new T.Matrix3()
  private readonly transform=new T.Matrix4()
  constructor(readonly hand:T.Group,readonly cuff:T.Mesh,readonly sleeve:T.Mesh,readonly side:1|-1){
    const glove=hand.children[0] as T.Mesh
    glove.geometry=tuck(glove.geometry)
    const {body,cuff:knit}=pattern??=cut()
    this.template=body
    cuff.geometry=knit
    fabric(cuff)
    fabric(sleeve)
    sleeve.geometry=body.clone()
    sleeve.userData.localGeometry=true
    sleeve.position.copy(cuff.position)
    sleeve.geometry.boundingSphere=new T.Sphere(new T.Vector3(),1260)
    const {position,normal}=sleeve.geometry.attributes
    for(const a of [position,normal])if(a instanceof T.BufferAttribute)a.setUsage(T.DynamicDrawUsage)
  }

  pose(){
    const {hand,cuff,sleeve,side,axis,elbow,wrist,behind,rotation,inverse}=this
    // The machine, blender or other hand can keep moving while this
    // grip stays planted. Leave its vertex and normal buffers on the GPU.
    if(this.lastPosition.equals(hand.position)&&this.lastRotation.equals(hand.quaternion))return
    this.lastPosition.copy(hand.position)
    this.lastRotation.copy(hand.quaternion)
    wrist.set(-.045*side,-.003,.125).applyQuaternion(hand.quaternion).add(hand.position)
    // Let the elbow swing out as the wrist turns, without changing
    // where the operator grips a cup, handle or key.
    const forward=this.tangent.set(0,0,1).applyQuaternion(hand.quaternion)
    const tx=.248*side+.15*(wrist.x-.248*side)
    const ty=1.059+.28*Math.max(wrist.y-1.205,0)
    axis.set(tx,ty,-.26).sub(wrist).normalize()
    axis.x+=.25*side
    axis.y+=-.31+T.MathUtils.clamp((1.115-wrist.y)*1.5,0,.152)
    axis.addScaledVector(forward,.377).normalize()
    const wristCos=axis.dot(forward)
    // Reaching across a three-drink row while drawing the final stem can
    // otherwise flex the wrist too far. Follow the wrist with the elbow.
    if(wristCos<.65)axis.addScaledVector(forward,(.65-wristCos)*1.48).normalize()
    elbow.copy(wrist).addScaledVector(axis,forearm)
    behind.set(.277*side,1.073,-.44).sub(elbow).normalize()
    inverse.copy(hand.quaternion).invert()
    axis.applyQuaternion(inverse)
    behind.applyQuaternion(inverse)
    axis.x*=-side
    behind.x*=-side
    cuff.quaternion.setFromUnitVectors(up,axis)
    sleeve.quaternion.copy(cuff.quaternion)
    behind.applyQuaternion(rotation.copy(cuff.quaternion).invert())
    this.bend(behind)
  }

  private bend(dir:T.Vector3){
    const {tangent,frame,transform,rotation}=this
    const {position:p,normal:n}=this.template.attributes
    const {position,normal}=this.sleeve.geometry.attributes
    const pivot=forearm*1000,blend=84
    for(let j=0;j<stride;j++){
      const offset=folds[j][1]-pivot
      const weight=T.MathUtils.clamp((offset+blend)/(2*blend),0,1)
      const run=offset>blend?offset:weight*weight*blend
      tangent.copy(up).lerp(dir,weight).normalize()
      rotation.setFromUnitVectors(up,tangent)
      frame.setFromMatrix4(transform.makeRotationFromQuaternion(rotation))
      const m=frame.elements
      const x=run*dir.x,y=folds[j][1]+run*(dir.y-1),z=run*dir.z
      for(let i=j;i<p.count;i+=stride){
        const a=p.getX(i),b=p.getY(i)-folds[j][1],c=p.getZ(i)
        position.setXYZ(i,x+a*m[0]+b*m[3]+c*m[6],y+a*m[1]+b*m[4]+c*m[7],z+a*m[2]+b*m[5]+c*m[8])
        const u=n.getX(i),v=n.getY(i),w=n.getZ(i)
        normal.setXYZ(i,u*m[0]+v*m[3]+w*m[6],u*m[1]+v*m[4]+w*m[7],u*m[2]+v*m[5]+w*m[8])
      }
    }
    position.needsUpdate=normal.needsUpdate=true
  }
}
