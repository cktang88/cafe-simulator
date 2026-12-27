import * as T from 'three'

type Attribute=T.BufferAttribute|T.InterleavedBufferAttribute

// On these two captures the metal is part of the opaque skin atlas. One
// earring is a pair of coincident, back-to-back strips. The lip ring is
// a tiny square tube. Both flash on and off as the wire crosses a pixel.
function rings(head:T.BufferGeometry,lip:boolean){
  const {position,uv}=head.attributes
  const keep:number[]=[],wire=new Set<number>()
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i),x=Math.abs(position.getX(i))
    if(lip?u>.321&&u<.406&&v>.8&&v<.884&&x<.02:
           u>.411&&u<.488&&v>.766&&v<.805&&x>.057)wire.add(i)
  }
  // Leave an unfamiliar revision of the capture intact.
  if(wire.size!==(lip?84:144)||!head.index)return
  for(let i=0;i<head.index.count;i+=3){
    const a=head.index.getX(i),b=head.index.getX(i+1),c=head.index.getX(i+2)
    if(wire.has(a)!==wire.has(b)||wire.has(a)!==wire.has(c))return
    if(!wire.has(a))keep.push(a,b,c)
  }
  // Group the duplicate UV cuts and both sides of each wire cross
  // section. Its diameter is smaller than the gap to the next section.
  const groups:number[][]=[]
  const p=new T.Vector3(),q=new T.Vector3()
  for(const i of wire){
    const section=[i]
    wire.delete(i)
    for(const k of section){
      p.fromBufferAttribute(position,k)
      for(const j of wire)if(p.distanceToSquared(q.fromBufferAttribute(position,j))<(lip?.0014:.003)**2){
        section.push(j)
        wire.delete(j)
      }
    }
    groups.push(section)
  }
  const mean=(ids:number[],attr:Attribute)=>{
    const center=new T.Vector3()
    for(const i of ids)center.add(p.fromBufferAttribute(attr,i))
    return center.divideScalar(ids.length)
  }
  const nodes=groups.map(ids=>({ids,center:mean(ids,position)}))
  const loops=lip?[nodes]:[nodes.filter(n=>n.center.x<0),nodes.filter(n=>n.center.x>0)]
  if(loops.some(loop=>loop.length!==(lip?14:16)))return
  head.setIndex(keep)
  for(const loop of loops){
    const mid=new T.Vector3()
    for(const n of loop)mid.add(n.center)
    mid.divideScalar(loop.length)
    const angle=(p:T.Vector3)=>Math.atan2(p.y-mid.y,p.z-mid.z)
    loop.sort((a,b)=>angle(a.center)-angle(b.center))
  }
  return {loops,mean}
}

// Keep the original centreline, joint weights and speech shapes. A
// view-facing margin gives the fragment shader both edges of the wire
// to integrate, even at grazing angles. One draw per wearer, no extra
// frame buffers or full-screen pass.
export function fitHoops(head:T.BufferGeometry,key:string){
  const lip=key==='staff1'
  if(!lip&&key!=='guest2')return
  const wire=rings(head,lip)
  if(!wire)return
  const {skinWeight,skinIndex}=head.attributes
  const g=new T.BufferGeometry(),index:number[]=[],positions:number[]=[],normals:number[]=[]
  const uv:number[]=[],joints:number[]=[],weights:number[]=[]
  const shapes=lip?head.morphAttributes.position??[]:[]
  const changes=shapes.map(()=>[] as number[])
  for(const loop of wire.loops){
    // Fit one smooth midpoint between the captured sections. The thin
    // strip now turns in 11 degree steps on the larger earring.
    const start=positions.length/3,count=loop.length
    for(let i=0;i<count;i++){
      const {ids,center}=loop[i],next=loop[(i+1)%count].center,prev=loop[(i+count-1)%count].center
      const axis=next.clone().sub(prev).normalize()
      const forward=loop[(i+2)%count].center
      for(let step=0;step<2;step++){
        const mid=center.clone().lerp(next,.5)
        if(step){
          mid.multiplyScalar(1.125).addScaledVector(prev,-.0625).addScaledVector(forward,-.0625)
          axis.subVectors(next,center).normalize()
        }
        const a=start+4*i+step*2,b=start+(a-start+2)%(4*count)
        index.push(a,b,a+1,a+1,b,b+1)
        for(const side of [-1,1]){
          positions.push(...(step?mid:center).toArray())
          normals.push(...axis.toArray())
          uv.push(side,lip?.00055:.00092)
          for(let k=0;k<4;k++){
            joints.push(skinIndex.getComponent(ids[0],k))
            weights.push(skinWeight.getComponent(ids[0],k))
          }
          shapes.forEach((attr,j)=>{
            const delta=wire.mean(ids,attr)
            if(step)delta.lerp(wire.mean(loop[(i+1)%count].ids,attr),.5)
            changes[j].push(...delta.toArray())
          })
        }
      }
    }
  }
  g.setIndex(index)
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  if(shapes.length){
    g.morphTargetsRelative=true
    g.morphAttributes.position=changes.map((array,i)=>{
      const shape=new T.Float32BufferAttribute(array,3)
      shape.name=shapes[i].name
      return shape
    })
  }
  return g
}

export function addHoops(scene:T.Group,head:T.SkinnedMesh,key:string){
  const geometry=fitHoops(head.geometry,key)
  if(!geometry)return
  const metal=new T.MeshStandardMaterial({
    color:key==='staff1'?0xc8c6bd:0xe5c78f,roughness:.29,metalness:.73,
    transparent:true,depthWrite:false,side:T.DoubleSide,
  })
  metal.forceSinglePass=true
  metal.name='hoop wire'
  metal.onBeforeCompile=shader=>{
    const vary='varying vec2 hoop;\n'
    shader.vertexShader=vary+shader.vertexShader
      .replace('#include <skinnormal_vertex>',`
        #include <skinnormal_vertex>
        vec3 tangentWire=normalize(objectNormal);
        vec3 toward=-(modelViewMatrix*skinMatrix*vec4(position,1.)).xyz*mat3(modelViewMatrix);
        vec3 across=cross(toward,tangentWire);
        across*=inversesqrt(max(dot(across,across),1.e-10));
        vec3 radial=cross(tangentWire,across);
        hoop=vec2(uv.x*4.,1.)*uv.y;
        // Cylindrical reflections gather across the wire. Let the
        // resting normal vary around bends, especially in profile.
        objectNormal=normalize(.32*radial+uv.x*across+.064*tangentWire);
      `)
      .replace('#include <skinning_vertex>',`
        #include <skinning_vertex>
        transformed+=across*hoop.x;
      `)
    shader.fragmentShader=vary+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float width=max(.00001,length(vec2(dFdx(hoop.x),dFdy(hoop.x))));
      float upper=min(hoop.y,hoop.x+.5*width);
      float lower=max(-hoop.y,hoop.x-.5*width);
      diffuseColor.a*=clamp((upper-lower)/width,0.,1.);
      outgoingLight/=1.+.43*outgoingLight;
      #include <opaque_fragment>
    `)
  }
  const mesh=new T.SkinnedMesh(geometry,metal)
  mesh.name='hoops'
  mesh.bind(head.skeleton,head.bindMatrix)
  scene.add(mesh)
}
