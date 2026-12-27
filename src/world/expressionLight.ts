import * as T from 'three'

type Attribute=T.BufferAttribute|T.InterleavedBufferAttribute

// Rotate the authored normal with the triangles around it. Replacing it
// with the triangles' average would erase the artist's smoothing around
// eyelids, mouth corners and UV seams, even at a neutral expression.
function directions(g:T.BufferGeometry,delta?:Attribute,weight=1){
  const p=g.attributes.position,index=g.index!.array
  const sums=new Float32Array(3*p.count)
  const a=new T.Vector3(),b=a.clone(),c=a.clone(),change=a.clone()
  function point(out:T.Vector3,i:number){
    out.fromBufferAttribute(p,i)
    if(delta)out.addScaledVector(change.fromBufferAttribute(delta,i),weight)
  }
  for(let i=0;i<index.length;i+=3){
    point(a,index[i])
    point(b,index[i+1])
    point(c,index[i+2])
    b.sub(a).cross(c.sub(a))
    for(let k=i;k<i+3;k++){
      const base=3*index[k]
      sums[base]+=b.x
      sums[base+1]+=b.y
      sums[base+2]+=b.z
    }
  }
  return sums
}

export function expressionLight(g:T.BufferGeometry){
  const {normal,uv,clothPanel}=g.attributes
  const controls=g.morphAttributes.position
  if(!g.index||!g.morphTargetsRelative||!controls||controls.length<3||!normal||!uv)return
  const base=directions(g)
  const n=new T.Vector3(),a=n.clone(),b=n.clone(),rotation=new T.Quaternion()
  // One normalized byte per axis and shape. No copies per visitor,
  // extra textures, or changes to the underlying position morphs.
  for(const [name,index] of [['lidTurn',0],['grinTurn',2]] as const){
    // Sample the lid on the way down. At full closure its two edges
    // touch and folds at the canthi can reverse their normals.
    const weight=index===0?.64:1
    const pose=directions(g,controls[index],weight)
    const delta=new T.Int8BufferAttribute(new Int8Array(normal.count*3),3,true)
    for(let i=0;i<normal.count;i++){
      if(clothPanel?.getX(i))continue
      const u=Math.abs(uv.getX(i)-.5),v=uv.getY(i)
      if(u>.175||v<.177||v>.51)continue
      a.fromArray(base,i*3).normalize()
      b.fromArray(pose,i*3).normalize()
      n.fromBufferAttribute(normal,i).normalize()
      // Discard collapsed folds inside closed lids or between the lips.
      // The normal map continues to supply their fine detail.
      const dot=a.dot(b)
      if(n.dot(a)<.26||dot<.34||dot>.999997)continue
      rotation.setFromUnitVectors(a,b)
      b.copy(n).applyQuaternion(rotation).sub(n).multiplyScalar(1/weight).clampLength(0,.74)
      delta.setXYZ(i,b.x,b.y,b.z)
    }
    g.setAttribute(name,delta)
  }
}

export const expressionLighting=/* glsl */`
  #include <morphnormal_vertex>
  #if defined(USE_MORPHTARGETS) && MORPHTARGETS_COUNT >= 10
    objectNormal=normalize(objectNormal+lidTurn*morphTargetInfluences[0]+grinTurn*morphTargetInfluences[2]);
    #ifdef USE_TANGENT
      objectTangent=normalize(objectTangent-objectNormal*dot(objectNormal,objectTangent));
    #endif
  #endif
`
