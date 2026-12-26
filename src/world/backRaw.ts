import type { Dough } from './pastryKit'
import { grain, mix, smooth, tau, tint } from './pastryKit'
import { loaf } from './pastryBread'

/** Keep the holes in the grain and the flour stencil, before browning. */
export function rawLoaf(k:Dough){
  loaf(k)
  const flour=k.bake(0xdcaf72,.46)
  for(const g of k.piecesForTray()){
    const p=g.attributes.position,c=g.attributes.color
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const mark=smooth(c.getY(i),.41,.81)
      const shade=.95+.14*grain(x/4,y/5,z/4)
      const tone=tint(mix(flour,0xfff6dc,mark),shade*(.58+.42*smooth(y,0,22)))
      c.setXYZ(i,tone.r,tone.g,tone.b)
    }
  }
}

/** A broad unbaked ring. Stretch the inner edge more than the outer edge. */
export function rawBagel(k:Dough) {
  const profile:[number,number][]=[]
  for(let j=0;j<=20;j++){
    const a=tau*(j/20-.25)
    profile.push([37+21*Math.cos(a),17.1+20.2*Math.sin(a)])
  }
  const flour=k.bake(0xedd398)
  k.lathe('sponge',profile,48,(x,y,z)=>{
    const light=.61+.4*smooth(y,0,16)
    return tint(flour,light*(1+.11*grain(x/6,y/6,z/6)))
  },(p,a)=>{
    const seam=smooth(Math.cos(a+.6+.013*p.y),.978,1)
    const ripple=grain(p.x/11,p.y/5,p.z/8)
    const factor=1-.047*seam+.023*ripple+.029*Math.cos(2*a)
    p.x*=factor
    p.z*=factor
    p.y=Math.max(0,p.y-1.31*seam+.73*ripple+.91*Math.sin(a*4))
  })
}

export function rawCookie(k:Dough){
  const dough=k.bake(0xd9a967,.48)
  k.lathe('sponge',[[0,0],[31,0],[39,.7],[44,3.7],[46,7],[45,10],[41,14],[34,17],[25,19],[15,20],[8,20],[0,21]],46,
    (x,y,z)=>tint(dough,(.66+.35*smooth(y,0,14))*(.96+.18*grain(x/5,z/6,y/4))),
    p=>{
      const fleck=grain(p.x/4,p.z/5,p.y/4)
      const ripple=grain(p.x/10,p.y/5,p.z/8)
      p.x*=1+.036*ripple+.014*fleck
      p.z*=1+.031*ripple
      p.y=Math.max(0,p.y+1.51*ripple+.87*fleck)
    })
}
