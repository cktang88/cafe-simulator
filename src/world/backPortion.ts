import * as T from 'three'
import type { Profile } from './barGeometry'
import type { Dough, V } from './pastryKit'
import { grain, mix, smooth, tau, tint } from './pastryKit'

// Build the cups, shells and batter separately. A change in fill level
// moves only the contents. The pan and paper keep their full height.
export function portion(shell:Dough,batter:Dough) {
  const {base}=shell.design
  const tart=base==='tart',muffin=base==='muffin'
  const square=base==='brownie'
  const height=tart?25:muffin?44:square?35:48
  const bottom=tart?7:2
  const radius=tart?50:muffin?39:square?42:49
  const taper=tart?11:muffin?9:2
  const lip=tart?5:1.5
  const ridges=tart?19:muffin?28:0
  // Rounded square brownie tins and two circular fluted profiles.
  function profile(p:T.Vector3,a:number,rim:boolean) {
    const curve=(n:number)=>Math.sign(n)*Math.abs(n)**.22
    const radius=Math.hypot(p.x,p.z)
    const fold=ridges ? 1+.036*Math.cos(ridges*a)*(.48+.52*p.y/height) : 1
    if(square){
      p.x=radius*curve(Math.sin(a))
      p.z=radius*curve(Math.cos(a))
    } else {
      p.x*=fold
      p.z*=fold
    }
    if(rim&&ridges) p.y+=.9*Math.sin(7*a)*smooth(p.y,height-12,height)
  }
  const wall:Profile=[
    [0,0],[radius-taper-3,0],[radius-taper,2],[radius-2.4,height*.79],
    [radius,height-1],[radius-.55,height],[radius-lip,height],[radius-lip-.6,height-1],
    [radius-taper-lip,bottom],[0,bottom],
  ]
  shell.lathe(tart?'crust':muffin?'paper':'skin',wall,ridges?ridges*4:52,(x,y,z)=>{
    const crease=Math.cos(Math.atan2(x,z)*ridges)
    const baseColor=tart?0xe4b65c:muffin?0xfff2d5:0x423d32
    const light=muffin?.81+.14*crease:tart?.94+.13*crease:.8+.31*smooth(y,4,height)
    return tint(baseColor,light+.12*grain(x/7,y/9,z/6))
  },(p,a)=>profile(p,a,true))
  const tone=square?mix(0x491f10,batter.flavor,batter.design.flavor?.16:0):batter.bake(tart?0xffdc7b:0xf2c788,.48)
  const top=height*(tart?.89:muffin?.69:square?.64:.61)-bottom
  const surface:Profile=[]
  for(let j=0;j<=10;j++){
    const t=1-j/10
    surface.push([t*(radius-lip-taper*.41),top+.81*Math.cos(t*11)])
  }
  batter.lathe('cream',[[0,0],[radius-lip-taper,0],...surface],44,(x,y,z)=>{
    const shade=grain(x/4,y/4,z/4)
    return tint(tone,.96+shade*.071+.044*Math.sin(x*.37+z*.19))
  },(p,a)=>{
    profile(p,a,false)
    p.y+=smooth(p.y,0,top)*(.79*grain(p.x/6,p.z/6,8)+.52*Math.sin(3*a)*smooth(Math.hypot(p.x,p.z),0,14))
  })
  return {bottom,tone,top}
}

export function cutRound(k:Dough) {
  const base=k.bake(0xf0d09a)
  const shade=(x:number,y:number,z:number)=>{
    const fleck=grain(x/3,y/3,z/3)
    return tint(base,(.63+.38*smooth(y,0,24))*(.97+.23*fleck))
  }
  // One sixth of a 25 cm round. A slight rim of loose flour breaks up
  // the outer edge. The six cuts share endpoints when the disc is whole.
  const point=(u:number,v:number,h:number):V=>{
    const a=tau*(.5-v)/6
    const r=1+u*123
    const x=r*Math.cos(a),z=r*Math.sin(a)
    const height=h*(28+1.37*grain(x/9,z/12,2)+1.11*grain(x/3,z/4,5))
    return [x,height,z]
  }
  k.sheet('sponge',21,20,(u,v)=>point(u,v,1),shade)
  k.sheet('sponge',20,6,(u,h)=>point(1,u,h),shade)
  k.sheet('sponge',21,6,(u,h)=>point(u,0,h),shade)
  k.sheet('sponge',21,6,(u,h)=>point(1-u,1,h),shade)
  k.sheet('sponge',21,20,(u,v)=>point(1-u,v,0),shade)
}
