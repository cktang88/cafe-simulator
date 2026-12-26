import * as T from 'three'
import {atTable,layoutHeight} from './guestMotion'

// Feathered soles, hips and fingertips share a single transparent draw.
// The live actors render over a cached room, so their shadows have to move
// without rerendering the room's directional shadow map on every step.
export function footContact(root:T.Group) {
  const feet=['L','R'].map(side=>({
    ankle:root.getObjectByName(side+'Foot'),
    toe:root.getObjectByName(side+'Toe0'),
  }))
  if(feet.some(f=>!f.ankle || !f.toe))return
  const fingers=['L','R'].map(s=>root.getObjectByName(s+'Finger22'))
  const vertices=fingers.every(Boolean)?32:20
  const geo=new T.BufferGeometry()
  const p=new T.BufferAttribute(new Float32Array(vertices*3),3).setUsage(T.DynamicDrawUsage)
  const profile=new T.BufferAttribute(new Float32Array(vertices*3),3).setUsage(T.DynamicDrawUsage)
  const index:number[]=[]
  for(let i=0;i<vertices;i+=4)index.push(i,i+2,i+1,i,i+3,i+2)
  geo.setAttribute('position',p)
  geo.setAttribute('profile',profile)
  geo.setIndex(index)
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,.4,.19),1.06)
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
  function patch(i:number,x:number,z:number,dx:number,dz:number,w:number,h:number,strength:number,y=0){
    for(let k=0;k<4;k++){
      const u=k===1||k===2?1:-1, v=k>1?1:-1
      p.setXYZ(i+k,x+u*w*dz+v*h*dx,y,z-u*w*dx+v*h*dz)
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
    if(vertices===32){
      const touching=T.MathUtils.smoothstep(seated,.85,1)
      const {furniture,seatHeight}=root.userData
      if(!touching||!furniture){
        geo.setDrawRange(0,30)
      }else{
        const desk=atTable(furniture)
        const high=furniture==='stool'
        // Stay inside the cushion footprint, even in a corner chair.
        const h=desk?(seatHeight??.48):.466
        patch(20,0,.021,0,1,desk?.181:.29,desk?.16:.174,.62*touching,h-.003)
        geo.setDrawRange(0,desk?48:36)
        if(desk)for(let i=0;i<fingers.length;i++){
          point(fingers[i]!,toe)
          const top=layoutHeight(furniture)
          const lift=toe.y+rise-top
          const strength=.51*touching*(1-T.MathUtils.smoothstep(lift,.017,.136))
          // Shadow follows the raised hand, softening and disappearing
          // before it can reach a glass or the empty air beyond the edge.
          const x=toe.x,z=toe.z
          const edge=high?.185:furniture==='communal'?.252:.603-.273*Math.sqrt(Math.max(0,1-(x/.344)**2))
          const extent=Math.min(.092,z-edge)
          const show=z>edge+.008&&Math.abs(x)<.278&&lift>-.016
          patch(24+4*i,x,z,0,1,.063,Math.max(.003,extent),show?strength:0,top-.003)
        }
      }
    }
    p.needsUpdate=true
    profile.needsUpdate=true
  }
}
