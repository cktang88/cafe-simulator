import * as T from 'three'
import type { Brand } from '../sim/types'
import { emblem } from '../identity/print'
import { Dough, SurfaceMap, grain, mix, smooth, tau, tint } from './pastryKit'

// The hand-rolled join is a shallow diagonal seam wrapping one side of the
// ring. Keep the lower crust broad and the inside opening quite irregular.
export function bagel(k:Dough) {
  const size=k.count(52,22,14)
  const profile:[number,number][]=[]
  for(let i=0;i<=size;i++){
    const a=tau*(i/size-.25)
    profile.push([35.95+22.75*Math.cos(a),18.92+24.21*Math.sin(a)])
  }
  const base=k.bake(0xbf7439,.26)
  const seam=(a:number,h:number)=>{
    const d=Math.cos(a+.59+.011*h)
    return smooth(d,.984,1)
  }
  k.lathe('kettle',profile,k.count(128,54,35),(x,y,z)=>{
    const d=Math.hypot(x,z)
    const fleck=grain(x/3.7,y/4,z/4)
    const scorched=.56*smooth(y,17,42)+.44*(1-smooth(d,12,26))+.26*fleck
    const baked=mix(base,0x762611,scorched)
    const pale=smooth(Math.abs(y-11+fleck*3),.8,8)
    const line=seam(Math.atan2(x,z),y)
    return tint(mix(baked,0xefbb7a,(1-pale)*.47),
      (.94+.24*fleck+.28*grain(x/11,y/7,z/12))*(1-.37*line)*(.47+.62*smooth(y,0,11)))
  },(p,a)=>{
    const d=Math.hypot(p.x,p.z)
    const arc=.5*Math.cos(3*a+.5)+.5*Math.sin(5*a)+.33*Math.cos(2*a-.83)
    const join=seam(a,p.y)
    const bump=grain(p.x/5,p.y/5,p.z/4)
    const radius=1+(.037*arc-.069*join+.017*bump)*(1+.94*(1-smooth(d,13,26)))
    p.x*=radius*1.018
    p.z*=radius
    p.y=Math.max(0,p.y+1.21*arc-join*2.44+1.14*bump+.54*grain(p.x/2,p.y/3,p.z/2))
  })
}

// A stencil leaves pale flour on the actual crust. Read the player's mark
// once when the loaf is built. Neither DOM nor a texture is needed in Node.
export function stencil(brand?:Brand) {
  if(!brand?.name || typeof document==='undefined' || typeof Path2D==='undefined')return
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=96
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  ctx.translate(48,48)
  const p=emblem(brand,0,89)
  ctx.translate(p.x,p.y)
  if('d' in p){
    ctx.scale(p.scale,p.scale)
    const path=new Path2D(p.d)
    if(p.stroke){
      ctx.lineCap='round'
      ctx.lineJoin='round'
      ctx.lineWidth=p.stroke
      ctx.stroke(path)
    }else ctx.fill(path,'evenodd')
  } else {
    ctx.scale(p.scale,1)
    ctx.font=p.weight+' '+p.size+'px '+p.family
    ctx.textAlign='center'
    ctx.fillText(p.text,0,0)
  }
  const rgba=ctx.getImageData(0,0,96,96).data
  return (x:number,z:number)=>{
    const u=Math.floor(48+x*2.21),v=Math.floor(48+z*2.21)
    if(u<0||v<0||u>=96||v>=96)return 0
    return rgba[(v*96+u)*4+3]/255
  }
}

export function loaf(k:Dough) {
  const plain=k.bake(0x96502b,.24)
  const flour=stencil(k.brand)
  // A split has an exposed strip of crumb and a raised, dark lip on
  // one side. The two long slashes curve around the flour stencil.
  function blade(x:number,z:number) {
    const u=Math.abs(x+.21*z)
    const slit=(u-28-z*z*.012)
    const width=1-smooth(Math.abs(z+Math.sign(x)*2),15,36)
    const distance=slit/(.61+.54*width)
    const opening=width*(1-smooth(Math.abs(distance),1.72,5.31))
    const ear=width*(1-smooth(Math.abs(distance+4.93),.61,4.72))
    const notch=(1-smooth(Math.abs(u-51-.27*z),1.51,4.81))*(1-smooth(Math.abs(z),10,24))
    return {opening:Math.max(opening,notch),ear}
  }
  k.sheet('crust',k.count(148,57,36),k.count(84,33,17),(u,v)=>{
    const a=(.5-v)*tau
    const fullness=Math.max(0,Math.sin(Math.PI*u))**.409
    let x=(u-.5)*148
    let z=Math.sin(a)*44*fullness
    const ripple=grain(x/12,Math.cos(a)*4,z/9)
    const rough=grain(x/3,z/4,6)
    x+=.7*rough*fullness
    z*=1+.033*ripple+.011*rough
    const {opening,ear}=blade(x,z)
    const top=smooth(Math.cos(a),.19,.67)
    const dome=1.7*ripple+.81*rough
    const lift=top*(2.92*ear-4.71*opening)
    const y=Math.max(0,22+fullness*(38.3*Math.cos(a)+dome+lift))
    return [x,y,z]
  },(x,y,z)=>{
    const top=smooth(y,26,43)
    const {opening,ear}=blade(x,z)
    const toast=grain(x/9,y/8,z/7)
    const scar=grain(x/2,y/2,z/3)
    const exposed=mix(0xbc6b2d,0xffd494,.59+.45*scar)
    const crust=mix(plain,0x5e220a,ear*top*.87)
    const baked=mix(crust,exposed,opening*top)
    const bloom=grain(x/11,y/9,z/13)
    const dust=.59*smooth(bloom+.96*scar,.08,1.42)
    const mark=flour?.(x,z)??0
    const powder=Math.max(mark*.94,dust*(1-opening))
    return tint(mix(baked,0xfff2d2,powder*top),(.53+.54*smooth(y,0,26))*(1+.21*toast+.16*scar))
  },[3.35,5])
}

// Each seed is a tapered, flattened grain, oriented against the local
// slope of the crust. Small batches of black seeds break up the sesame.
export function sesame(k:Dough,top:SurfaceMap) {
  const n=k.count(495,178,90), shape=k.detail?new T.SphereGeometry(1,6,4):new T.OctahedronGeometry(1)
  const p=shape.attributes.position
  for(let i=0;i<p.count;i++)p.setX(i,p.getX(i)*(1-.32*p.getZ(i)))
  shape.computeVertexNormals()
  for(let i=0,placed=0;i<n*9 && placed<n;i++){
    const x=top.center.x+(k.rand()-.5)*top.size.x*.959
    const z=top.center.z+(k.rand()-.5)*top.size.z*.957
    const y=top.height(x,z)
    if(y<top.bounds.max.y*.49)continue
    const [dx,dz]=top.slope(x,z,1.72)
    const size=(k.detail?.92:k.tray?1.31:1.14)*(.78+.37*k.rand())
    const seed=shape.clone().scale(size*.96,size*.68,size*1.92)
      .rotateY(k.rand()*tau).rotateX(-Math.atan(dz)).rotateZ(Math.atan(dx))
    const c=k.rand()<.23?0x2c1c16:k.rand()<.63?0xffe4ac:0xe3b774
    k.add('crumb',seed,tint(c,.86+.32*k.rand()),[x,y+.24,z])
    placed++
  }
}
