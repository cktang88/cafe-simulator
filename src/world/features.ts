import * as T from 'three'
import {preferenceRoll} from '../sim/common'

// Measure in millimetres from the sockets, independently of actor scale.
// All visitors on the same rig share these neutral-pose deltas. Motion,
// speech, lash and blink targets stay on their original indices.
export function featureTargets(face:T.SkinnedMesh,eyes:T.Vector3,id:number){
  const g=face.geometry,p=g.getAttribute('position')
  const targets=g.morphAttributes.position
  if(!targets||!g.morphTargetsRelative)return
  const make=(name:string)=>{
    const delta=new T.Float32BufferAttribute(new Float32Array(p.count*3),3)
    delta.name=name
    face.morphTargetDictionary![name]=targets.length
    face.morphTargetInfluences!.push(0)
    targets.push(delta)
    return delta
  }
  const cheek=make('breadth'),chin=make('chin'),jaw=make('jaw'),nose=make('nose')
  const smooth=T.MathUtils.smoothstep
  const large=eyes.z>.08
  const fit=id===3?.38:1 // Keep the headscarf clear of the chin.
  const pulse=(a:number)=>Math.exp(-a*a)
  for(let i=0;i<p.count;i++){
    const x=(p.getX(i)-eyes.x)*1000,side=Math.abs(x)
    const y=(eyes.y-p.getY(i))*1000/(large?1.16:1),z=(p.getZ(i)-eyes.z)*1000
    if(y<=8||y>135||z<=-65)continue
    const forward=smooth(z,-65,-15)
    // Fade before the edge of the ears, outer hair, eyes and neck.
    const skin=fit*forward*(1-smooth(side,60,78))*smooth(y,9,29)*(1-smooth(y,103,134))
    const volume=skin*pulse((y-39)/33)*smooth(side,9,45)
    cheek.setXYZ(i,.000096*x*volume,0,.0026*volume)
    const length=skin*smooth(y,69,101)*(1-smooth(side,11,53))
    chin.setXYZ(i,0,-.0069*length,.0031*length)
    const angle=skin*pulse((y-77)/32)*smooth(side,10,38)
    jaw.setXYZ(i,.000149*x*angle,.0028*angle,-.0016*angle)
    // Keep the glasses bridge and the lip seam anchored.
    const tip=smooth(z,8,24)*pulse((y-33)/12)*smooth(y,10,25)*(1-smooth(y,39,51))
    const ridge=tip*(1-smooth(side,9,20))
    nose.setXYZ(i,-x*.000174*ridge,-.0016*ridge,.0039*ridge*pulse(x/12))
  }
}

// Multiply the underlying hair texture and the fine alpha cards together.
// Keep highlights neutral and leave the lashes on their original pigment.
const brunette:[number,number,number][]=[
  [1,1,1],[.41,.49,.62],[1.32,.92,.79],[.62,.56,.49],
  [2.25,2.13,2.02],[1.28,1.51,1.86],[1.59,1.35,1.19],
]
const blonde:[number,number,number][]=[
  [1,1,1],[.31,.32,.38],[.56,.44,.35],[.45,.54,.68],
  [.77,.88,1.19],[.16,.142,.175],[.44,.32,.27],
]
function local<TM extends T.Material>(material:TM){
  const own=material.clone()
  own.onBeforeCompile=material.onBeforeCompile
  own.customProgramCacheKey=material.customProgramCacheKey
  return own
}
export function features(root:T.Group,id:number,identity:string,member:number){
  const face=root.getObjectByName('actor_head') as T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>|undefined
  const weights=face?.morphTargetInfluences,m=face?.morphTargetDictionary
  if(!face||!weights||!m||m.breadth===undefined)return
  const roll=(salt:number)=>preferenceRoll(identity,salt+member*313)
  for(const [i,key] of ['breadth','chin','jaw','nose'].entries()){
    weights[m[key]]=2*roll(181+i*158)-1
  }
  if(id===3)return
  const palette=id===1||id===9?blonde:brunette
  const index=Math.floor(roll(156)*palette.length)
  if(!index)return
  const color=new T.Color(...palette[index])
  const head=face.material=local(face.material)
  face.userData.localPaint=true
  const base=head.onBeforeCompile
  head.onBeforeCompile=(shader,renderer)=>{
    base.call(head,shader,renderer)
    shader.uniforms.hairTone.value=color
  }
  const cards=root.getObjectByName('actor_opacity') as T.SkinnedMesh|undefined
  if(!cards)return
  const strands=cards.material=Array.isArray(cards.material)?cards.material.map(local):local(cards.material)
  const first=(Array.isArray(strands)?strands[0]:strands) as T.MeshStandardMaterial
  first.color.multiply(color)
  cards.userData.localPaint=true
}
