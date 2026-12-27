import * as T from 'three'
import {mat,group,random,shape,vec} from './build'

const {sin,cos,sqrt,PI}=Math
const tau=2*PI
const {clamp}=T.MathUtils

// A narrow ribbon of task light is broken up by the aerated surface.
// Shared by the hand-held view and the lighter paired jets in the shop.
export function espressoTint(tint:T.BufferAttribute,index:number,angle:number,then:number,streak:number,blond:number){
  const thread=(.5+.5*cos(angle*3+streak*3.8))**4
  const film=.54+.42*sin(55*then+angle*2+.54*sin(17*then))
  const cream=(.15+.64*blond)*(.34+.63*thread+.29*film)
  const sparkle=(.5+.5*cos(angle-.87-streak*.49))**27*(.06+.68*film)
  tint.setXYZ(index,.126+.966*cream+sparkle,.024+.38*cream*cream+.76*sparkle,
    .004+.062*cream*cream+.49*sparkle)
}

/** The strand accelerates under gravity. Its cross section narrows so
 * the volume passing through each ring per second remains constant. */
export function stream(parent:T.Group,color:number,radius:number,finish:boolean|'espresso'=false) {
  const clear=finish===true,espresso=finish==='espresso'
  const material=mat(espresso?0xffffff:color,clear?.083:espresso?.118:.227)
  if(clear){material.transparent=true;material.opacity=.62;material.depthWrite=false}
  const rows=23,sides=9
  const geometry=new T.CylinderGeometry(1,1,1,sides,rows,true)
  const pos=geometry.attributes.position
  const tint=espresso?new T.BufferAttribute(new Float32Array(pos.count*3),3):null
  if(tint){
    geometry.setAttribute('color',tint.setUsage(T.DynamicDrawUsage))
    material.vertexColors=true
  }
  const jet=shape(parent,geometry,material)
  jet.name='pour-stream'
  jet.frustumCulled=false
  jet.renderOrder=6
  const rim=mat(new T.Color(color).lerp(new T.Color(0xffe7b8),.38),.16)
  rim.transparent=true
  rim.depthWrite=false
  const pool=group(parent)
  const ripples=[0,1].map(()=>{
    const ring=shape(pool,new T.TorusGeometry(.009,.00056,5,24),rim)
    ring.rotation.x=PI/2
    ring.renderOrder=7
    return ring
  })
  const angles=Array.from({length:sides+1},(_,j)=>[sin(tau*j/sides),cos(tau*j/sides)])
  return (start:T.Vector3,end:T.Vector3,time:number,strength=1,fill=.5)=>{
    const drop=start.y-end.y
    jet.visible=pool.visible=strength>.002&&drop>.0018
    if(!jet.visible)return
    const speed=.24+strength*.35
    const v2=Math.sqrt(speed*speed+19.62*drop)
    const flight=(v2-speed)/9.81
    for(let i=0;i<=rows;i++){
      const t=i/rows,dt=t*flight
      const y=start.y-dt*(speed+4.905*dt)-t*.0004
      const pulse=1+.059*sin(39*(time-dt))+.047*cos(23*(time-dt))
      const r=radius*sqrt(speed/(speed+9.81*dt))*pulse*sqrt(strength)
      const bend=Math.sin(t*PI)
      const x=start.x+(end.x-start.x)*t + bend*(radius*.61 + .0003*sin(time*14-t*8))
      const z=start.z+(end.z-start.z)*t + .00047*bend*cos(time*12-t*7)
      // Crema and darker syrup leave the split in streaks. Advect the
      // streaks with the flow, so their speed follows the narrowing jet.
      const then=time-dt
      const streak=tint ? .62*sin(11.2*then)+.27*sin(42*then+.7)+.29*t : 0
      const blond=tint?T.MathUtils.smoothstep(fill-.21*dt,.12,.95):0
      for(let j=0;j<=sides;j++){
        const index=i*(sides+1)+j
        const [ux,uz]=angles[j]
        pos.setXYZ(index,x+r*ux,y,z+r*uz)
        if(tint)espressoTint(tint,index,tau*j/sides,then,streak,blond)
      }
    }
    if(tint)tint.needsUpdate=true
    pos.needsUpdate=true
    geometry.computeVertexNormals()
    pool.position.copy(end)
    rim.opacity=.46*strength
    for(const [i,ring] of ripples.entries()){
      const t=(time*2.15+i*.5)%1
      ring.position.y=.00042*(1-t)
      ring.scale.set(.3+1.1*t,.37+t,1.4*(1-t))
    }
  }
}

/** Steam is a stack of translucent billows. The plume narrows at the tip
 * and diffuses into the air. Each particle moves in three dimensions. */
export function steam(parent:T.Group,radius=.044) {
  const root=group(parent)
  root.name='steam'
  const n=48,alpha=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    const x=(i%n+.5)/n*2-1,y=(Math.floor(i/n)+.5)/n*2-1
    alpha[i*4]=alpha[i*4+1]=alpha[i*4+2]=255
    alpha[i*4+3]=Math.round(255*Math.max(0,1-x*x-y*y)**2.8)
  }
  const map=new T.DataTexture(alpha,n,n)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const geometry=new T.PlaneGeometry(1,1)
  const material=new T.MeshBasicMaterial({color:0xffedcf,map,transparent:true,depthWrite:false,side:T.DoubleSide})
  material.forceSinglePass=true
  const cloud=new T.InstancedMesh(geometry,material,18)
  cloud.frustumCulled=false
  cloud.renderOrder=9
  root.add(cloud)
  const transform=new T.Object3D()
  return (source:T.Vector3,time:number,amount=.8)=>{
    root.position.copy(source)
    root.visible=amount>.001
    if(!root.visible)return
    material.opacity=.066*amount
    for(let i=0;i<cloud.count;i++) {
      const t=(time*(.52+.08*(i%4))+i*.59)%1
      const side=i%2?1:-1
      transform.position.set(
        radius*(.3*side+.29*sin(9*t+time*2)+.38*t*sin(i)),
        radius*(t*2.53+.09*i%1*.18),
        radius*.24*sin(i-2*t),
      )
      const width=radius*(.53+t)*sin(PI*t)**.49
      transform.scale.set(width,width*1.92,1)
      transform.rotation.set(-.43,.18*side,.52*sin(9*t+time*1.9+i))
      transform.updateMatrix()
      cloud.setMatrixAt(i,transform.matrix)
    }
    cloud.instanceMatrix.needsUpdate=true
  }
}

/** A shallow moving whirlpool with small aeration bubbles around the rim. */
export function vortex(parent:T.Group,radius:number,color:number,froth:number,bubbleCount=105,n=58,rows=17) {
  const root=group(parent)
  root.name='microfoam'
  const geo=new T.RingGeometry(.00001,radius,n,rows)
  const pos=geo.attributes.position
  const shade=new Float32Array(pos.count*3)
  const rng=random(913)
  const a=new T.Color(color), b=new T.Color(froth)
  const tints=new T.Color()
  const radial=Array.from({length:pos.count},(_,i)=>{
    const u=i%(n+1)/n*tau, r=Math.floor(i/(n+1))/rows
    const streak=(.5+.5*cos(u*4+7*r*r+.7*sin(3*u+5*r)))**4
    const k=.05+streak*.22+.36*r**10+rng()*.065
    tints.copy(a).lerp(b,k).toArray(shade,i*3)
    return {u,r,x:radius*r*cos(u),z:-radius*r*sin(u)}
  })
  geo.setAttribute('color',new T.BufferAttribute(shade,3))
  const paint=mat(0xffffff,.38)
  paint.vertexColors=true
  const surface=shape(root,geo,paint)
  surface.renderOrder=5
  surface.frustumCulled=false
  const beads=new T.InstancedMesh(new T.SphereGeometry(1,7,5),mat(froth,.26),bubbleCount)
  const bubble=new T.Object3D()
  beads.frustumCulled=false
  beads.renderOrder=6
  const bubbles=Array.from({length:bubbleCount},(_,i)=>{
    const r=.962-.42*rng()**3
    const a=tau*rng(), size=(.006+.028*rng()**2)*radius
    beads.setColorAt(i,new T.Color(0xffffff).multiplyScalar(.55+rng()*.61))
    return {x:radius*r*cos(a),z:-radius*r*sin(a),r,u:a,size}
  })
  root.add(beads)
  return (center:T.Vector3,time:number,energy:number,span=1,tint?:number)=>{
    if(tint!==undefined)paint.color.setHex(tint)
    root.position.copy(center)
    root.scale.set(span,1,span)
    root.rotation.y=time*energy*3.46
    const height=(u:number,r:number)=>radius*(
      energy*(.021*sin(4*u+time*6+r*6)*r+.011*cos(u*7+time*12-r*4)*r-.13*(1-r)**2)+.021*r**14)
    for(const [i,p] of radial.entries())pos.setXYZ(i,p.x,height(p.u,p.r),p.z)
    pos.needsUpdate=true
    geo.computeVertexNormals()
    for(const [i,p] of bubbles.entries()){
      bubble.position.set(p.x,height(p.u,p.r),p.z)
      const s=p.size*(.92+.08*sin(i+time*4))
      bubble.scale.set(s,.60*s,s)
      bubble.updateMatrix()
      beads.setMatrixAt(i,bubble.matrix)
    }
    beads.instanceMatrix.needsUpdate=true
  }
}

/** Sifted powder accelerates as it falls. A single instancing draw call
 * handles the different grain sizes and irregular changes in density. */
export function grains(parent:T.Group,color:number,count:number,radius:number,spread:number) {
  const mesh=new T.InstancedMesh(new T.OctahedronGeometry(radius),mat(color,.88),count)
  mesh.name='grains'
  mesh.frustumCulled=false
  const sample=random(12687)
  const transform=new T.Object3D()
  const particles=Array.from({length:count},(_,i)=>{
    const angle=tau*sample(),r=spread*sqrt(sample())
    mesh.setColorAt(i,new T.Color(0xffffff).multiplyScalar(.44+sample()*1.62))
    return {x:r*sin(angle),z:r*cos(angle),offset:sample(),size:.45+sample(),speed:.8+sample()*.6}
  })
  parent.add(mesh)
  return (source:T.Vector3,landing:number,time:number,strength=1)=>{
    mesh.visible=strength>.002
    if(!mesh.visible)return
    const falltime=Math.sqrt(2*Math.max(.005,source.y-landing)/9.81)
    const factor=clamp(strength,.01,1)
    for(const [i,p] of particles.entries()){
      const t=(p.offset+time*p.speed/falltime)%1
      const x=source.x+p.x*(1+t*.41)
      transform.position.set(x,source.y+(landing-source.y)*t*t,source.z+p.z*(1+t*.21))
      transform.rotation.set(p.offset+time*4,p.speed+t*3,p.size)
      transform.scale.setScalar(p.size*factor)
      transform.updateMatrix()
      mesh.setMatrixAt(i,transform.matrix)
    }
    mesh.instanceMatrix.needsUpdate=true
  }
}

export function mound(parent:T.Group,color:number,radius:number,height:number) {
  const surface=new T.RingGeometry(.00001,radius,46,16)
  const pos=surface.attributes.position
  const tint=new Float32Array(pos.count*3)
  const rng=random(611)
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i),z=-pos.getY(i)
    const d=clamp(Math.hypot(x,z)/radius,0,1)
    const y=height*(.33+.71*(1-d**1.83)+.091*rng())
    pos.setXYZ(i,x,y,z)
    new T.Color(color).multiplyScalar(.56+.8*rng()).toArray(tint,3*i)
  }
  surface.computeVertexNormals()
  surface.setAttribute('color',new T.BufferAttribute(tint,3))
  const material=mat(0xffffff,.94)
  material.vertexColors=true
  const bed=shape(parent,surface,material)
  bed.name='powder'
  // Close the edge beneath the loose mound for shallow viewing angles.
  shape(bed,new T.CylinderGeometry(radius,radius,height*.38,46,1,true),mat(color,.92),0,height*.19)
  return bed
}

export const worldTip=(object:T.Object3D,x:number,y:number,z:number)=>object.localToWorld(vec(x,y,z))
