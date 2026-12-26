import * as T from 'three'

// Five feathered marks in the same draw as the original body shadow.
// The live actors render over a cached room, so their shadows have to move
// without rerendering the room's directional shadow map on every step.
export function footContact(root:T.Group) {
  const feet=['L','R'].map(side=>({
    ankle:root.getObjectByName(side+'Foot'),
    toe:root.getObjectByName(side+'Toe0'),
  }))
  if(feet.some(f=>!f.ankle || !f.toe))return
  const geo=new T.BufferGeometry()
  const p=new T.BufferAttribute(new Float32Array(60),3).setUsage(T.DynamicDrawUsage)
  const profile=new T.BufferAttribute(new Float32Array(60),3).setUsage(T.DynamicDrawUsage)
  const index:number[]=[]
  for(let i=0;i<20;i+=4)index.push(i,i+2,i+1,i,i+3,i+2)
  geo.setAttribute('position',p)
  geo.setAttribute('profile',profile)
  geo.setIndex(index)
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,0,.08),1.05)
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
    vertexShader:`
      attribute vec3 profile;
      varying vec3 mark;
      void main() {
        mark=profile;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 mark;
      void main() {
        float d=max(0.,1.-dot(mark.xy,mark.xy));
        gl_FragColor=vec4(.008,.004,.002,d*d*mark.z);
      }
    `,
  })
  const mesh=new T.Mesh(geo,material)
  mesh.name='shoe contact'
  root.add(mesh)
  const heel=new T.Vector3(),toe=new T.Vector3()
  function point(bone:T.Object3D,v:T.Vector3) {
    v.set(0,0,0)
    for(let b:T.Object3D|null=bone;b && b!==root;b=b.parent)v.applyQuaternion(b.quaternion).add(b.position)
  }
  function patch(i:number,x:number,z:number,dx:number,dz:number,w:number,h:number,strength:number){
    for(let k=0;k<4;k++){
      const u=k===1||k===2?1:-1, v=k>1?1:-1
      p.setXYZ(i+k,x+u*w*dz+v*h*dx,0,z-u*w*dx+v*h*dz)
      profile.setXYZ(i+k,u,v,strength)
    }
  }
  return (floor:number,seated:number)=>{
    const rise=root.position.y-floor
    // The threshold rug is three millimeters above the boards.
    mesh.position.y=.0045-rise
    patch(0,0,.034+seated*.155,0,1,.47,.388+seated*.1,.414)
    for(let i=0;i<feet.length;i++){
      const f=feet[i]
      point(f.ankle!,heel)
      point(f.toe!,toe)
      let dx=toe.x-heel.x,dz=toe.z-heel.z
      const d=Math.hypot(dx,dz)
      if(d<.014){dx=0;dz=1}else{dx/=d;dz/=d}
      const back=1-T.MathUtils.smoothstep(heel.y+rise,.1,.21)
      const front=1-T.MathUtils.smoothstep(toe.y+rise,.007,.12)
      patch(4+i*8,heel.x,heel.z,dx,dz,.106,.146,.71*back)
      patch(8+i*8,toe.x,toe.z,dx,dz,.099,.148,.72*front)
    }
    p.needsUpdate=true
    profile.needsUpdate=true
  }
}
