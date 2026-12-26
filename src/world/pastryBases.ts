import {canPaint} from '../paint'
import * as T from 'three'
import { bagel, loaf } from './pastryBread.ts'
import { model } from './build.ts'
import { Dough, SurfaceMap, grain, mix, smooth, tau, tint, type V } from './pastryKit.ts'
import type { Profile } from './barGeometry.ts'

function cookie(k:Dough) {
  const profile:Profile = [[0,1],[36,0],[42,.6],[46,3],[48,7],[47.5,11]]
  const steps=k.count(32,11,9)
  for(let i=0;i<=steps;i++) {
    const t=1-i/steps
    profile.push([46*t,12.6+4.6*(1-t*t)])
  }
  const base=k.bake(0xc6955c)
  const crack=(x:number,z:number)=>{
    const bend = .66*grain(x/4,z/6,3)
    const height = grain(x/12+bend*.22,z/14,8)
    return 1-smooth(Math.abs(height),0,.071)
  }
  k.lathe('crust',profile,k.count(100,40,29),(x,y,z)=>{
    const rim = smooth(Math.hypot(x,z),39,49)
    const tone = 1.02 + grain(x/8,z/8,y/7)*.35 - crack(x,z)*.66
    return tint(mix(base,0x833811,.55*rim),tone*(.58+smooth(y,0,11)*.47))
  },p=>{
    const edge=grain(p.x/9,p.z/9,3)*.037 + grain(p.x/3,p.z/3,5)*.019
    p.x*=1+edge
    p.z*=1+edge
    if (p.y>1) p.y += grain(p.x/9,p.z/9,16)*1.82+grain(p.x/2,p.z/2,12)*.93-crack(p.x,p.z)*1.47
  })
}

function muffin(k:Dough) {
  const n=k.count(152,72,32), ridges=k.count(38,24,16)
  // Thin pleated liner and oil-darkened lower folds.
  k.lathe('paper',[[0,0],[28,0],[30,2],[32,11],[35,26],[38,41],[38,43],[36,43],[36,38]],n,(x,y,z)=>{
    const crease=Math.cos(Math.atan2(x,z)*ridges)
    const oil=grain(x/8,y/10,z/7)
    return tint(mix(0xbb783f,0xffefd6,smooth(y+oil*7,0,42)),.83+.18*crease)
  },(p,a)=>{
    const f=1+(.025+.014*smooth(p.y,3,36))*Math.cos(a*ridges)
    p.x*=f
    p.z*=f
    p.y+=smooth(p.y,32,42)*Math.sin(a*7)
  })
  const profile:Profile=[[32,39],[38,42],[41,42],[44,45],[45,48]]
  const rows=k.count(27,10,6)
  for(let i=0;i<=rows;i++) {
    const q=i/rows
    profile.push([44*(1-q),51+(1-(1-q)**1.54)*24])
  }
  const base=k.bake(0xe6a450)
  k.lathe('crust',profile,k.count(98,37,22),(x,y,z)=>{
    const toasted = smooth(Math.hypot(x,z),27,46)
    const score = grain(x/4,z/4,14)
    return tint(mix(base,0xb55a1b,toasted*.36),(.93+.27*score)*(.48+.61*smooth(y,40,48)))
  },p=>{
    const top=smooth(p.y,39,54)
    const warp=1+.027*grain(p.x/8,p.y/6,p.z/8)+.013*Math.sin(.31*p.x)
    p.x*=warp
    p.z*=warp
    p.y+=top*(3.5*grain(p.x/12,p.z/16,6)+1.8*grain(p.x/3,p.z/3,9))
  })
}

function tart(k:Dough) {
  const ridges=k.tray?16:24
  const shell:Profile=[[0,1],[36,0],[40,.4],[43,2],[45,5],[51,23],[51.4,25],
    [50,26],[48,26],[46,24],[43,17],[41,8],[0,8]]
  k.lathe('crust',shell,k.count(144,72,32),(x,y,z)=>{
    const flute=Math.cos(ridges*Math.atan2(x,z))
    return tint(mix(0xb86220,0xf3b763,smooth(y,0,23)),.88+.2*flute+.19*grain(x/4,y/6,z/5))
  },(p,a)=>{
    const f=1+Math.cos(a*ridges)*.037
    p.x*=f
    p.z*=f
    if(p.y>3) p.y+=grain(p.x/7,p.z/6,24)*.83
  })
  const filling = k.design.flavor?k.flavor:0xffdd8e
  const custard:Profile=[[42,12],[46,18],[47,23],[44,23.5]]
  const steps=k.count(18,6,3)
  for(let i=0;i<=steps;i++) custard.push([42*(1-i/steps),23+i/steps])
  k.lathe('cream',custard,k.count(58,28,17),filling,(p,a)=>{
      p.y+=.37*Math.sin(7*a)*smooth(Math.hypot(p.x,p.z),2,37)
    })
}

function spiral(k:Dough) {
  const r=49
  const profile:Profile=[[0,1],[31,0],[39,1],[43,2],[47,5],[49,9],[50.3,14],[50.8,19],[50,23],[49.5,27]]
  const rows=k.count(65,31,20)
  for(let i=0;i<=rows;i++) {
    const t=1-i/rows
    profile.push([r*t,32+18*(1-t*t)])
  }
  function score(x:number,z:number) {
    const d=Math.hypot(x,z), a=Math.atan2(x,z)
    const seam=.5+.5*Math.cos(d*tau/15-a+.46)
    return seam**4*smooth(d,.2,5)
  }
  const base=k.bake(0xef9e4c,.18)
  k.lathe('skin',profile,k.count(103,42,24),(x,y,z)=>{
    const crease=score(x,z)*smooth(y,24,30)
    const browned=mix(base,0xb1470c,.57*smooth(y,27,38))
    return tint(mix(browned,0x5b230b,crease),1.1+.17*grain(x/4,y/3,z/7))
  },p=>{
    const d=Math.hypot(p.x,p.z)
    const end=smooth(d,42,47)
    const wave=grain(p.x/13,p.z/14,12)*1.88+grain(p.x/4,p.z/4,4)*.59
    if(p.y>24) p.y+=wave-4.36*score(p.x,p.z)
    const rise=end*Math.sin(.25*p.y+.3*wave)*.036
    p.x+=wave*end*.94+rise*p.x
    p.z+=wave*end*1.04+rise*p.z
  })
}

// Each wedge is parameterized by distance from the tip and the angle
// around the cake center. Neighboring layers use the same edge profile.
function wedge(k:Dough,cake:boolean) {
  const angle=cake?.34:.46
  const length=cake?111:103
  const rich=k.design.flavor==='chocolate'
  const base=rich?new T.Color(0x692e19):k.bake(cake?0xf3c680:0xf4c581)
  const icing=rich?new T.Color(0x8b5138):mix(0xfff1d3,k.flavor,k.design.flavor?.53:.1)
  const n=k.count(cake?45:53,18,9)
  const span=k.count(cake?28:37,13,7)
  function position(u:number,v:number,y:number):V {
    const a=-.5+angle*(1-2*v)
    const x=-.52*length+u*length*Math.cos(a), z=.3*length+u*length*Math.sin(a)
    const dx=grain(x/4,y/3,z/4)
    const dy=grain(x/7,y/4,z/8)
    const broken=cake?.66:1.81
    const split=cake?0:1-smooth(Math.abs(y-16-2*dy),0,3.9)
    const pull=split*.061
    const bevel=1-.04*(1-smooth(y,0,3))
    return [
      x*bevel*(1-pull)+broken*(dx+grain(x/3,y/2,z/3)*.49),
      y+smooth(y,0,6)*broken*(dy+grain(x/3,3,z/3)*.64),
      z*bevel*(1-pull)+broken*grain(x/6,y/3,z/5),
    ]
  }
  const layers=cake?6:1
  let y=0
  for(let i=0;i<layers;i++) {
    const filling=cake && i%2===1
    const thickness=cake?(filling?4.9:16.7):32
    const tone=(x:number,h:number,z:number)=>{
      const breakup=grain(x/4,h/3,z/3)
      if(filling) return tint(icing,.89+.056*breakup)
      if(cake) return tint(base,.81+.39*breakup)
      const split=Math.abs(h-16-2*grain(x/7,h/4,z/8))
      const out=mix(base,0xbe5f1e,smooth(h,27,32)*.69)
      return tint(out,(.59+.56*smooth(split,.5,4))*(.89+.23*breakup))
    }
    const surface=filling?'cream':'sponge'
    const height=k.count(filling?3:cake?7:21,filling?1:cake?2:9,cake?1:5)
    k.sheet(surface,n,height,(u,v)=>position(u,0,y+v*thickness),tone,[2.2,thickness/48])
    k.sheet(surface,n,height,(u,v)=>position(1-u,1,y+v*thickness),tone,[2.2,thickness/48])
    k.sheet(surface,span,height,(u,v)=>position(1,u,y+v*thickness),tone,[1.54,thickness/48])
    if(!i) k.sheet(surface,n,span,(u,v)=>position(u,1-v,0),tone)
    if(i===layers-1) {
      k.sheet(cake?'cream':'crust',n,span,(u,v)=>position(u,v,y+thickness),tone,[2,1.58])
    }
    y+=thickness
  }
}

type XY = [number,number]

// Thin brittle brownie crust. Clip jittered Voronoi cells to the pan edge,
// then shrink each flake independently to expose the dark seam beneath.
function flakes(k:Dough) {
  const n=k.count(8,4,3), left=-34, width=68
  const spots:XY[]=[]
  for(let i=0;i<n;i++) for(let j=0;j<n;j++)
    spots.push([left+(i+.09+k.rand()*.82)*width/n,left+(j+.09+k.rand()*.82)*width/n])
  for(const a of spots) {
    let cell:XY[]=[[-34,-34],[34,-34],[34,34],[-34,34]]
    for(const b of spots) {
      if(a===b) continue
      const keep:XY[]=[]
      const offset=([x,z]:XY)=>(x-(a[0]+b[0])/2)*(b[0]-a[0])+(z-(a[1]+b[1])/2)*(b[1]-a[1])
      for(let i=0;i<cell.length;i++) {
        const p=cell[i], q=cell[(i+1)%cell.length], d=offset(p), e=offset(q)
        if(d<=0) keep.push(p)
        if((d>0)!==(e>0)) keep.push([p[0]+(q[0]-p[0])*d/(d-e),p[1]+(q[1]-p[1])*d/(d-e)])
      }
      cell=keep
    }
    const lift=.28+k.rand()**2*2.1
    const tinting=tint(0x713b27,.72+k.rand()*.62)
    k.sheet('skin',cell.length*k.count(4,2,1),3,(u,v)=>{
      const t=u*cell.length,i=Math.floor(t),frac=t-i
      const [x,z]=cell[i%cell.length], [x1,z1]=cell[(i+1)%cell.length]
      const dx=x+(x1-x)*frac,dz=z+(z1-z)*frac
      const f=v===1?0:v>.5?.86:.969
      const px=a[0]+f*(dx-a[0])+.86*grain(dx/3,dz/3,7)
      const pz=a[1]+f*(dz-a[1])+.75*grain(dx/3,dz/3,12)
      return [px,v===0 ? 31.2 : 34.5+lift*(1-v)+grain(px/5,pz/5,3)*1.21,-pz]
    },(x,y,z)=>tint(tinting,smooth(y,29,35)*(.99+grain(x/3,y/4,z/4)*.2)))
  }
}

function brownie(k:Dough) {
  const profile:Profile = [[0,1],[29,0],[33,.3],[35,1.3]]
  const levels=k.count(16,7,4)
  for(let i=0;i<=levels;i++) profile.push([35.4,2.1+i*29/levels])
  profile.push([34.6,32.7],[31,32],[0,32])
  const base=mix(0x592817,k.flavor,k.design.flavor?.07:0)
  k.lathe('sponge',profile,k.count(112,44,24),(x,y,z)=>{
    return tint(base,.84+.46*grain(x/4,y/4,z/5))
  },(p,a)=>{
    const square=(Math.sin(a)**18+Math.cos(a)**18)**(-1/18)
    const edge=smooth(p.y,1,6)
    p.x*=square
    p.z*=square
    p.x+=edge*1.17*grain(p.x/3,p.y/3,p.z/2)
    p.z+=edge*1.27*grain(p.x/3,p.y/4,p.z/4)
    p.y+=edge*grain(p.x/5,p.z/3,8)*.63
  })
  flakes(k)
}

// The scanned croissant is licensed with the other café assets. A rolled
// procedural version also works offline during tests or if a scan fails.
async function croissant(k:Dough) {
  if(canPaint()) {
    try {
      const scan=await model('croissant')
      scan.scale.setScalar(.81)
      scan.updateMatrixWorld()
      const pieces:T.BufferGeometry[]=[]
      scan.traverse(o=>{
        if(!(o instanceof T.Mesh)) return
        const g=o.geometry.clone().applyMatrix4(o.matrixWorld)
        pieces.push(g.scale(1000,1000,1000))
      })
      return {scan,top:new SurfaceMap(pieces,k.count(112,55))}
    } catch { /* A procedural pastry can still be served. */ }
  }
}

function rolled(k:Dough) {
  k.sheet('skin',k.count(160,63,45),k.count(40,17,13),(u,v)=>{
    const x=2*u-1, a=-tau*v
    const fullness=Math.sqrt(Math.max(0,1-x*x))
    const phase=3.65*Math.abs(x)+.22*Math.sin(a+.43)*fullness
    const band=phase-Math.floor(phase)
    const roll=(3+22*fullness)*(.84+.19*band-.14*(1-band)**6)
    const r=roll+.53*Math.sin(93*u-3*a)
    return [80*x,Math.max(0,roll*.95+Math.cos(a)*r),r*Math.sin(a)*1.23+17*x*x]
  },(x,y,z)=>tint(mix(0xf6ac49,0xa23c0b,smooth(y,18,49)),.94+.26*grain(x/3,y/5,z/5)),[3.4,3])
}

export function shapePastry(k:Dough) {
  switch(k.design.base) {
    case 'croissant': rolled(k);break
    case 'bagel': bagel(k);break
    case 'bread': loaf(k);break
    case 'cookie': cookie(k);break
    case 'muffin': muffin(k);break
    case 'cake': wedge(k,true);break
    case 'bun': spiral(k);break
    case 'scone': wedge(k,false);break
    case 'brownie': brownie(k);break
    case 'tart': tart(k);break
    default: throw new Error('Unknown bakery base '+k.design.base)
  }
}

export async function bake(k:Dough) {
  if(k.design.base==='croissant') {
    const scan=await croissant(k)
    if(scan) return scan
  }
  shapePastry(k)
  return {scan:undefined,top:k.survey()}
}
