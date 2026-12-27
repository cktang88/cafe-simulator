import * as T from 'three'

type Attribute=T.BufferAttribute|T.InterleavedBufferAttribute
type Midpoint={a:number;b:number;offset:T.Vector3}

// Adaptive midpoint refinement on the captured, indexed skin. This is
// the edge restriction of Phong tessellation (Boubekeur & Alexa, 2008).
// Work once per loaded actor, before any instance shares the geometry.
function midpoints(g:T.BufferGeometry,eyes:T.Vector3,cap:boolean){
  const {position,normal,tangent,clothPanel}=g.attributes
  const faces=g.index!.array,count=position.count
  const ids=new Map<number,number>()
  const key=(a:number,b:number)=>Math.min(a,b)*count+Math.max(a,b)
  // No change to borders, UV cuts, hard creases or non-manifold edges.
  for(let i=0;i<faces.length;i+=3){
    let a=faces[i+2]
    for(let j=i;j<i+3;j++){
      const b=faces[j],edge=key(a,b)
      ids.set(edge,(ids.get(edge)??0)-1)
      a=b
    }
  }
  const p=new T.Vector3(),q=p.clone(),na=p.clone(),nb=p.clone(),d=p.clone()
  const mids:Midpoint[]=[]
  for(const [edge,uses] of ids){
    if(uses!==-2)continue
    const a=Math.floor(edge/count),b=edge%count
    if(clothPanel&&(clothPanel.getX(a)||clothPanel.getX(b)))continue
    if(tangent&&tangent.getW(a)!==tangent.getW(b))continue
    p.fromBufferAttribute(position,a)
    q.fromBufferAttribute(position,b)
    const x=Math.abs((p.x+q.x)*.5-eyes.x),down=eyes.y-(p.y+q.y)*.5,z=(p.z+q.z)*.5-eyes.z
    // Preserve all the facial cuts. Only refine the coarser, exposed
    // crown and temples on styles with strips that closely hug the scalp.
    const face=x<=.074&&down>=-.076&&down<=.118&&z>=-.065
    const crown=cap&&!face&&down<-.022&&(down<-.07||x>.071&&z<-.034)
    if(!face&&!crown)continue
    if(Math.abs(down)<.017&&Math.abs(x-.031)<.024)continue
    if(down>.039&&down<.084&&x<.032)continue
    d.subVectors(p,q)
    const l=d.lengthSq()
    // Short, tightly curved edges on the front of a high quiff show
    // up in profile even though the longer crown edges dominate elsewhere.
    const fringe=crown&&x<.045&&z>-.009&&down<-.101
    const shortest=fringe?.009:crown?.0195:.007
    if(l<shortest**2||l>(crown?.057:.033)**2)continue
    na.fromBufferAttribute(normal,a)
    nb.fromBufferAttribute(normal,b)
    if(na.dot(nb)<(fringe?.42:.58))continue
    const u=d.dot(na),v=-d.dot(nb)
    if(u<0||v<0||u+v<(crown&&!fringe?.0048:.0024))continue
    // Halfway to the average of both tangent-plane projections fits a
    // circular edge. A narrow cap protects collars, glasses and props.
    const offset=na.clone().multiplyScalar(u).addScaledVector(nb,v).multiplyScalar(.125)
    offset.clampLength(0,crown?.00215:.00085)
    ids.set(edge,count+mids.length)
    mids.push({a,b,offset})
  }
  return {mids,between:(a:number,b:number)=>ids.get(key(a,b))!}
}

function splitFaces(g:T.BufferGeometry,between:(a:number,b:number)=>number){
  const src=g.index!.array
  const out:number[]=[]
  for(let i=0;i<src.length;i+=3){
    const a=src[i],b=src[i+1],c=src[i+2]
    const ab=between(a,b),bc=between(b,c),ca=between(c,a)
    if(ab>0&&bc>0&&ca>0){
      out.push(a,ab,ca, ab,b,bc, ca,bc,c, ab,bc,ca)
    }else if(ab>0&&bc>0)out.push(ab,b,bc, a,ab,c, ab,bc,c)
    else if(bc>0&&ca>0)out.push(bc,c,ca, b,bc,a, bc,ca,a)
    else if(ca>0&&ab>0)out.push(ca,a,ab, c,ca,b, ca,ab,b)
    else if(ab>0)out.push(a,ab,c, ab,b,c)
    else if(bc>0)out.push(b,bc,a, bc,c,a)
    else if(ca>0)out.push(c,ca,b, ca,a,b)
    else out.push(a,b,c)
  }
  g.setIndex(out)
}

function extend(src:Attribute,mids:Midpoint[],key=''){
  const width=src.itemSize,base=src.count
  const array=new (src.array.constructor as T.TypedArrayConstructor)((base+mids.length)*width)
  const out=new T.BufferAttribute(array,width,src.normalized)
  out.name=src.name
  if(src instanceof T.BufferAttribute)array.set(src.array)
  else for(let i=0;i<base;i++)for(let j=0;j<width;j++)out.setComponent(i,j,src.getComponent(i,j))
  const unit=new T.Vector3()
  for(let k=0;k<mids.length;k++){
    const {a,b,offset}=mids[k],i=base+k
    for(let j=0;j<width;j++)out.setComponent(i,j,.5*(src.getComponent(a,j)+src.getComponent(b,j)))
    if(key==='position')unit.fromBufferAttribute(out,i).add(offset).toArray(array,i*width)
    if(key==='normal'||key==='tangent')unit.fromBufferAttribute(out,i).normalize().toArray(array,i*width)
  }
  return out
}

// Joint slots with the same number need not refer to the same bone.
// Combine influences by bone and keep the four strongest, normalized.
function bind(g:T.BufferGeometry,mids:Midpoint[]){
  const {skinIndex,skinWeight}=g.attributes,base=skinIndex.count
  const bones=extend(skinIndex,mids),weights=extend(skinWeight,mids)
  const sums=new Map<number,number>()
  for(let k=0;k<mids.length;k++){
    sums.clear()
    for(const i of [mids[k].a,mids[k].b])for(let j=0;j<4;j++){
      const b=skinIndex.getComponent(i,j),w=skinWeight.getComponent(i,j)
      if(w>0)sums.set(b,(sums.get(b)??0)+w)
    }
    const top=Array.from(sums).sort((a,b)=>b[1]-a[1]).slice(0,4)
    const sum=top.reduce((s,[,w])=>s+w,0)
    let rest=1
    for(let j=3;j>=0;j--){
      bones.setComponent(base+k,j,top[j]?.[0]??0)
      weights.setComponent(base+k,j,j?(top[j]?.[1]??0)/sum:rest)
      rest-=weights.getComponent(base+k,j)
    }
  }
  g.setAttribute('skinIndex',bones)
  g.setAttribute('skinWeight',weights)
}

export function faceCurve(g:T.BufferGeometry,eyes:T.Vector3,cap=false){
  if(!g.index||!g.morphTargetsRelative||!g.attributes.skinIndex||!g.attributes.skinWeight)return
  const {mids,between}=midpoints(g,eyes,cap)
  if(!mids.length)return
  splitFaces(g,between)
  bind(g,mids)
  for(const [name,attr] of Object.entries(g.attributes)){
    if(name==='skinIndex'||name==='skinWeight')continue
    g.setAttribute(name,extend(attr,mids,name))
  }
  // Morph targets are displacements. Their midpoint must not receive
  // the neutral position's curvature correction a second time.
  for(const shapes of Object.values(g.morphAttributes))if(shapes){
    for(let i=0;i<shapes.length;i++)shapes[i]=extend(shapes[i],mids)
  }
  g.computeBoundingBox()
  g.computeBoundingSphere()
}
