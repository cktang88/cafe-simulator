import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

type Point=[number,number,number]

// Trace the part, curl and crown in millimetres relative to the eyes.
// Keep these wisps in the original paired strip draw and reuse the
// photographed pigment, fibre alpha and response of the source style.
export function crownLocks(cards:T.BufferGeometry,origin:T.Vector3,key:string,bone:number){
  const wave=key==='guest5'
  if((!wave&&key!=='guest11')||bone<0)return cards
  const positions:number[]=[],normals:number[]=[],uv:number[]=[],index:number[]=[]
  const joints:number[]=[],weights:number[]=[]
  const outward=new T.Vector3(),across=outward.clone(),position=outward.clone()
  const p=outward.clone(),tangent=outward.clone()
  function lock(width:number,u:number,...guide:Point[]){
    const path=new T.CatmullRomCurve3(guide.map(p=>new T.Vector3(...p)))
    const steps=guide.length+2
    for(let j=0;j<=steps;j++){
      const t=j/steps
      path.getPoint(t,p)
      path.getTangent(t,tangent)
      outward.set(1.22*p.x,p.y-8,p.z+86).normalize()
      // Tilt adjacent strips in opposite directions so a side view
      // never sees them all edge on. Tuck the fringe into the hairline.
      across.crossVectors(tangent,outward).normalize()
      across.addScaledVector(outward,u>.40?-.9:.65).normalize()
      p.addScaledVector(outward,-2-(wave?1.36:1.53)*T.MathUtils.smoothstep(p.z,-57,-24))
      const radius=width*(wave?.90:.65)*(1-.8*t*t)
      for(const side of [-1,1]){
        position.copy(p).addScaledVector(across,radius*side).multiplyScalar(.001).add(origin)
        positions.push(position.x,position.y,position.z)
        normals.push(outward.x,outward.y,outward.z)
        // The pointed tips on guest5's atlas face up, guest11's down.
        uv.push(u+side*.045,wave?.088-.087*t:.18+.037*t)
        joints.push(bone,0,0,0)
        weights.push(255,0,0,0)
      }
      if(!j)continue
      const a=positions.length/3-4,b=a+1,c=a+2,d=a+3
      index.push(a,b,d,a,d,c,d,b,a,c,d,a)
    }
  }
  if(wave){
    lock(3,.39,[-20,108,-1],[-27,121,0],[-32,130,-12],[-40,134,-31],[-46,121,-57])
    lock(2,.34,[-20,107,-2],[-28,121,2],[-37,127,-11],[-42,130,-38])
    lock(2,.43,[-27,110,-8],[-32,122,-2],[-41,127,-12],[-49,122,-31])
    lock(3,.41,[4,112,2],[-7,123,2],[-21,131,-11],[-29,137,-33],[-31,132,-54])
    lock(1.7,.38,[6,113,1],[0,123,0],[-14,132,-12],[-27,130,-34])
    lock(3.2,.33,[28,111,-3],[19,123,-2],[7,131,-18],[-4,138,-47],[-14,126,-64])
    lock(3,.38,[-30,129,-33],[-20,137,-37],[-7,141,-62],[9,139,-88],[13,129,-115])
    lock(2.5,.43,[19,125,-33],[18,135,-62],[25,136,-86],[20,123,-121])
    lock(2.5,.38,[-57,100,-30],[-69,103,-47],[-76,100,-65],[-80,99,-86],[-74,99,-109])
    // Temple above the ear.
    lock(2.3,.36,[-92,67,-76],[-100,61,-84],[-106,49,-86],[-104,34,-80],[-96,23,-75])
    lock(2.8,.42,[-93,71,-83],[-103,56,-87],[-104,43,-81],[-99,35,-75],[-96,29,-74])
    lock(2,.38,[-87,73,-79],[-93,72,-78],[-102,65,-82],[-104,59,-85],[-98,54,-83])
  }else{
    lock(2.8,.48,[-7,104,-10],[-11,116,-12],[-14,122,-26],[-8,120,-43])
    lock(2.2,.4,[11,106,-10],[4,116,-13],[-1,121,-25],[5,125,-35],[7,118,-48])
    lock(2.3,.51,[14,98,-7],[7,112,-7],[11,119,-18],[7,116,-30])
    lock(2,.38,[29,99,-16],[23,114,-15],[26,119,-30],[32,111,-43])
    lock(3,.46,[-29,99,-14],[-31,113,-17],[-26,120,-32],[-32,114,-54])
    lock(2.5,.44,[-26,116,-40],[-13,126,-48],[-11,128,-65],[-19,125,-85],[-10,117,-97])
    lock(2.8,.49,[-2,119,-47],[8,127,-52],[7,129,-71],[-1,126,-86],[12,119,-101])
    lock(2,.41,[26,108,-31],[29,119,-41],[19,126,-60],[26,124,-74],[24,112,-97])
    lock(2.5,.44,[5,119,-82],[7,126,-95],[15,121,-113],[9,112,-118])
    lock(2,.38,[-52,85,-38],[-61,99,-47],[-64,99,-65],[-58,95,-92])
    lock(2.8,.48,[50,87,-39],[57,102,-47],[66,97,-69],[57,96,-85])
  }
  const g=new T.BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('skinIndex',new T.Uint8BufferAttribute(joints,4))
  g.setAttribute('skinWeight',new T.Uint8BufferAttribute(weights,4,true))
  const joined=mergeGeometries([cards,g])
  joined.computeBoundingBox()
  joined.computeBoundingSphere()
  return joined
}
