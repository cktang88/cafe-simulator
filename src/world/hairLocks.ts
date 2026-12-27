import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

type Point=[number,number,number]

// Trace the part, curl and crown in millimetres relative to the eyes.
// Keep these wisps in the original paired strip draw and reuse the
// photographed pigment, fibre alpha and response of the source style.
export function crownLocks(cards:T.BufferGeometry,origin:T.Vector3,key:string,bone:number){
  const wave=key==='guest5'
  const fringe=key==='staff1',bob=key==='guest9'
  if((!wave&&!fringe&&!bob&&key!=='guest11')||bone<0)return cards
  const positions:number[]=[],normals:number[]=[],uv:number[]=[],index:number[]=[]
  const strands:number[]=[],joints:number[]=[],weights:number[]=[]
  const outward=new T.Vector3(),across=outward.clone(),position=outward.clone()
  const p=outward.clone(),tangent=outward.clone()
  const swept=fringe||bob
  const tilt=fringe?2:bob?1.3:1
  const spread=swept?1.8:wave?.90:.65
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
      across.addScaledVector(outward,tilt*(u>.40?-.9:.65)).normalize()
      if(swept){
        // Roll the sides into the cap. At the bottom of the bob the
        // original curls already sit further out from the scalp.
        const tuck=fringe?4.25:(3.2+1.35*(1-T.MathUtils.smoothstep(p.y,-4,25)))
        p.addScaledVector(outward,-tuck*(.9+.35*t*t))
      }else p.addScaledVector(outward,-2-(wave?1.36:1.53)*T.MathUtils.smoothstep(p.z,-57,-24))
      const radius=width*spread*(1-.8*t*t)
      for(const side of [-1,1]){
        position.copy(p).addScaledVector(across,radius*side).multiplyScalar(.001).add(origin)
        positions.push(position.x,position.y,position.z)
        normals.push(outward.x,outward.y,outward.z)
        // The pointed tips on guest5's atlas face up, guest11's down.
        if(swept)strands.push(side*127,Math.round(127*t))
        if(fringe)uv.push(.19+.748*t,u+side*.025)
        else if(bob)uv.push(u+side*.027,.08+.419*t)
        else uv.push(u+side*.045,wave?.088-.087*t:.18+.037*t)
        joints.push(bone,0,0,0)
        weights.push(255,0,0,0)
      }
      if(!j)continue
      const a=positions.length/3-4,b=a+1,c=a+2,d=a+3
      index.push(a,b,d,a,d,c,d,b,a,c,d,a)
    }
  }
  if(fringe){
    // Wisps brushed into the tie. Stagger their roots at the temples.
    lock(3.7,.07,[-12,97,-39],[-1,111,-55],[12,118,-76],[15,114,-100],[7,102,-132])
    lock(3,.21,[2,98,-51],[19,113,-69],[37,109,-79],[50,100,-98],[53,83,-130])
    lock(3.3,.30,[-38,92,-25],[-32,103,-44],[-20,114,-67],[-17,115,-90],[-13,103,-122])
    lock(3.9,.43,[30,80,-21],[47,99,-43],[61,97,-72],[70,83,-97],[67,67,-134])
    lock(3.4,.07,[-57,70,-25],[-68,85,-54],[-76,75,-79],[-82,58,-104],[-68,47,-138])
    lock(4.1,.30,[69,51,-46],[80,68,-66],[89,55,-89],[92,32,-115],[80,18,-140])
    lock(3.5,.21,[-68,31,-38],[-80,61,-54],[-89,54,-83],[-92,36,-106],[-85,16,-134])
    lock(3,.43,[-72,18,-38],[-84,27,-52],[-91,38,-74],[-92,25,-96],[-83,14,-125])
    lock(3,.21,[71,17,-38],[85,31,-55],[91,31,-79],[93,24,-107],[84,13,-131])
    lock(4.6,.30,[73,32,-71],[82,62,-73],[89,51,-91],[92,29,-107],[83,13,-130])
    lock(4.7,.43,[-69,38,-81],[-84,57,-79],[-92,40,-93],[-93,24,-111],[-83,14,-131])
    lock(4.1,.07,[53,80,-50],[69,89,-65],[78,75,-77],[84,62,-89],[77,37,-128])
  }else if(bob){
    // The side part sweeps across, then turns inward below the ear.
    lock(3.5,.15,[-41,92,-37],[-23,112,-40],[1,117,-47],[23,109,-54],[46,88,-66])
    lock(3.2,.32,[-53,90,-58],[-22,115,-66],[-5,118,-78],[25,109,-91],[43,90,-108])
    lock(4,.74,[23,83,-64],[60,81,-89],[76,57,-114],[84,30,-129],[83,5,-141])
    lock(4,.15,[-53,70,-70],[-78,71,-85],[-86,39,-108],[-88,17,-128],[-79,4,-155])
    lock(4.8,.32,[-75,43,-90],[-93,15,-106],[-104,-47,-124],[-114,-99,-125],[-89,-129,-130])
    lock(3,.15,[-74,41,-81],[-93,-3,-90],[-105,-57,-110],[-115,-89,-115],[-100,-129,-120])
    lock(4.6,.74,[-79,12,-150],[-98,-26,-146],[-110,-74,-143],[-112,-108,-144],[-80,-118,-140])
    lock(3.5,.32,[68,43,-98],[87,18,-112],[97,-21,-131],[100,-70,-126],[87,-106,-118])
    lock(4.1,.15,[72,32,-96],[89,3,-113],[100,-43,-117],[98,-88,-109],[75,-110,-117])
    lock(3,.74,[78,12,-135],[93,-16,-144],[98,-56,-138],[95,-95,-140],[80,-119,-128])
  }else if(wave){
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
  // Swept styles share the transparent material with blinking lashes.
  // Head-bound locks have zero displacement under every eyelid shape.
  if(cards.morphAttributes.position){
    g.morphTargetsRelative=cards.morphTargetsRelative
    g.morphAttributes.position=cards.morphAttributes.position.map(()=>
      new T.Float32BufferAttribute(g.morphTargetsRelative?new Float32Array(positions.length):positions,3))
  }
  const joined=mergeGeometries([cards,g])
  joined.morphAttributes.position?.forEach((m,i)=>m.name=cards.morphAttributes.position![i].name)
  if(swept){
    const keys=new Int8Array(joined.attributes.position.count*2)
    const {position,uv}=cards.attributes
    keys.set(strands,position.count*2)
    // Negative lengths mark both sides of the original fringe's root
    // edge. Its opaque texture boundary cuts a straight line across the
    // forehead. Leave the lash vertices and the sideburns at zero.
    if(fringe)for(let i=0;i<position.count;i++){
      if(position.getY(i)-origin.y>.018&&position.getZ(i)-origin.z>-.026&&
         uv.getX(i)<.45&&uv.getY(i)>.53&&uv.getY(i)<.54)keys[i*2+1]=-127
    }
    joined.setAttribute('lockGuide',new T.Int8BufferAttribute(keys,2,true))
  }
  joined.computeBoundingBox()
  joined.computeBoundingSphere()
  return joined
}

// On very narrow strips a pixel may see either the whole lock or
// neither edge. Approach its average coverage as the footprint grows.
export const lockCoverage=/* glsl */`
  float span=fwidth(lockUV.x);
  if(lockUV.y<0.)diffuseColor.a*=smoothstep(.01,.65,1.+lockUV.y);
  if(lockUV.y>0.){
    float falloff=1.-smoothstep(.025,.94,abs(lockUV.x));
    float fine=smoothstep(.35,2.,span);
    diffuseColor.a*=mix(falloff,.24,fine)*smoothstep(0.,.24,lockUV.y)*(1.-smoothstep(.75,1.,lockUV.y));
    outgoingLight*=mix(.72,.81,smoothstep(.001,.05,dot(diffuseColor.rgb,vec3(.26,.57,.17))));
  }
`
