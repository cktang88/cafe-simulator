import {canPaint} from '../paint'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { plate, right } from './barGeometry'
import { Dough, grain, smooth, tint } from './pastryKit'
import { texture } from './build'

const brass=0xe3ab51, steel=0xe0e4e1
const walnut=(x:number,y:number,z:number)=>tint(0x773515,
  .87+.47*grain(x/3,y/2,z/36)+.26*grain(x/11,y/8,z/46))

// The blade and the slit in the crust use the same clock. The blade lifts
// off the crown between passes and starts again at the far edge.
function scoreBlade(metal:Dough,grip:Dough){
  metal.add('skin',plate(42,19,1.3,2,.31),steel,[0,13,10],[0,right,-.34])
  metal.add('skin',plate(48,9,2,2,.38),brass,[0,19,18],[0,right,-.34])
  grip.add('skin',new RoundedBoxGeometry(16,19,124,2,7),walnut,[0,43,85],[-.34,0,0])
  for(const [y,z] of [[26,36],[57,125]]){
    metal.add('skin',new T.CylinderGeometry(4.3,4.3,17,14),brass,[0,y,z],[0,0,right])
    metal.add('skin',new T.CylinderGeometry(1.9,1.9,18,12),steel,[0,y,z],[0,0,right])
  }
  metal.add('skin',new RoundedBoxGeometry(16.5,19.4,5,1,1.8),brass,[0,25,36],[-.34,0,0])
}

export function cutTime(x:number,z:number){
  return (x<0?.255:.745)+z*.0056
}

function scorePoint(side:number,z:number){
  const x=side*(28+z*z*.012)-.21*z
  const fullness=Math.max(0,Math.cos(x*Math.PI/148))**.409
  const crown=22+38.3*Math.sqrt(Math.max(0,fullness*fullness-(z/44)**2))
  return new T.Vector3(x,crown-4,z)
}

const departure=scorePoint(-1,29),arrival=scorePoint(1,-29)
function trace(tool:T.Group,t:number,pose:T.Matrix4){
  const pass=t<.5?-1:1
  const z=T.MathUtils.clamp((t-cutTime(pass,0))/.0056,-29,29)
  const change=smooth(t,.42,.58)
  const lift=1-smooth(t,.012,.094)+Math.sin(Math.PI*change)+smooth(t,.906,.989)
  if(change>0&&change<1)tool.position.lerpVectors(departure,arrival,change)
  else tool.position.copy(scorePoint(pass,z))
  tool.position.y+=46*lift
  tool.position.applyMatrix4(pose)
  const yaw=Math.atan2(pose.elements[8],pose.elements[10])
  tool.rotation.set(-.17,yaw+.34+Math.atan(.024*pass*z)*.62,-.37,'YXZ')
}

// Stainless 26 cm bench knife. The bevel, pins and timber handle stay
// together for all three cuts. Each cutting edge passes through the centre.
function benchKnife(metal:Dough,grip:Dough){
  metal.add('skin',plate(259,69,2.6,3,.75),steel,[0,34.5,0])
  metal.add('skin',plate(252,3,.9,1,.28),0xf8f8fa,[0,2,.92])
  grip.add('skin',new RoundedBoxGeometry(31,36,213,2,10),walnut,[0,71,0],[0,right,0])
  for(const x of [-76,76]){
    metal.add('skin',new T.CylinderGeometry(5.5,5.5,32,16),brass,[x,71,0],[right,0,0])
    metal.add('skin',new T.CylinderGeometry(2,2,33,12),steel,[x,71,0],[right,0,0])
  }
}

function cut(tool:T.Group,t:number){
  const i=Math.min(2,Math.floor(t*3))
  const fraction=t*3-i
  const rotation=smooth(t,.262,.393)+smooth(t,.595,.726)
  const raised=1-smooth(fraction,.14,.46)+smooth(fraction,.58,.86)
  tool.position.y=1.4+raised*59
  tool.rotation.y=rotation*Math.PI/3
}

// The two halves of each cut spring apart slightly before the final
// separation. Summing the three normals gives six evenly spaced wedges.
export function wedge(pose:number,t:number){
  let x=0,z=0
  for(let i=0;i<3;i++){
    const angle=i*Math.PI/3
    const spread=2.7*smooth(t*3-i,.34,.74)+11.8*smooth(t,.87,1)
    const sign=Math.sign(Math.sin(angle-pose))
    x+=spread*sign*Math.sin(angle)
    z+=spread*sign*Math.cos(angle)
  }
  return {x,z}
}

function cookieStamp(metal:Dough,grip:Dough){
  metal.lathe('skin',[[0,0],[44,0],[45,1],[45,6],[43,8],[24,10],[21,12],[17,12],[0,13]],32,steel)
  metal.lathe('skin',[[42,6],[45,6],[45,9],[44,10],[41,10]],32,brass)
  grip.lathe('skin',[[0,11],[20,11],[20,17],[17,20],[12,23],[11,33],[16,43],[22,47],[24,53],[23,58],[19,62],[14,64],[0,65]],22,
    (x,y,z)=>walnut(x,z,y))
  metal.lathe('skin',[[0,17],[21,17],[21,20],[17,21],[0,21]],24,brass)
  metal.lathe('skin',[[7,64],[8,65],[6,66],[0,66]],16,brass)
}

// A single tool demonstrates the movement on the nearest middle piece.
// The whole sheet follows each gesture without asking for six repeats.
export function shapingTool(group:T.Group,dough:T.InstancedMesh,k:Dough){
  const {base}=k.design
  const build=base==='bread'?scoreBlade:base==='scone'?benchKnife:base==='cookie'?cookieStamp:null
  if(!build)return
  const tool=new T.Group()
  tool.name='Shaping tool'
  const metal=new Dough(k.design,false),wood=new Dough(k.design,false)
  build(metal,wood)
  for(const layer of [metal,wood]){
    const m=new T.MeshStandardMaterial({vertexColors:true,
      roughness:layer===metal?.32:.54,metalness:layer===metal?.79:.014})
    const geo=mergeGeometries(layer.piecesForTray())
    if(layer===wood&&canPaint()){
      // Use the same walnut scan as the furniture, with the grain following
      // the long axis of the handle. Shared maps outlive a recipe change.
      m.map=texture('walnut-d')
      m.color.setRGB(4.49,5.35,5.72)
      const {uv,position:p}=geo.attributes
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        if(base==='scone')uv.setXY(i,x/290,(z+.52*y)/121)
        else if(base==='bread')uv.setXY(i,z/214,(x+.58*y-.2*z)/97)
        else uv.setXY(i,(x+.64*y)/143,(z-.52*y)/102)
      }
    }
    const mesh=new T.Mesh(geo,m)
    mesh.castShadow=mesh.receiveShadow=mesh.userData.noBake=true
    tool.add(mesh)
  }
  group.add(tool)
  const pose=new T.Matrix4()
  return (progress:number)=>{
    tool.visible=progress>0&&progress<1
    if(!tool.visible)return
    dough.getMatrixAt(4,pose)
    if(base==='bread')trace(tool,progress,pose)
    else if(base==='scone')cut(tool,progress)
    else {
      tool.position.set(0,19.4,0).applyMatrix4(pose)
      tool.position.y+=30*(1-smooth(progress,0,.094))
      tool.rotation.y=progress*.74
    }
  }
}
