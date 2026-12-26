import * as T from 'three'
import type {Palette} from './interior'
import {box,group,line,mat,cyl,lathe,rod} from './build'

// The hand basin is separate from the clean pitcher rinser. Both are set
// into the worktop so an eye-height view can see into the sink and drain.
export function washup(back:T.Group,m:Palette){
  const steel=mat(0xb5b7b9,.27,.78)
  const shade=mat(0x4a4c51,.26,.7)
  const soap=mat(0x552c17,.27)
  const left=-3.412,right=3.282
  const slab=(x1:number,x2:number,z1:number,z2:number)=>{
    box(back,m.stone,(x1+x2)*.5,.91,(z1+z2)*.5,x2-x1,.06,z2-z1)
  }
  for(const [a,b] of [[-4.975,left-.255],[left+.255,right-.278],[right+.278,4.975]])slab(a,b,-.013,.845)
  for(const [x,half,lo,hi] of [[left,.255,.245,.669],[right,.278,.314,.681]]){
    slab(x-half,x+half,-.013,lo)
    slab(x-half,x+half,hi,.845)
    const y=x===left?.764:.884
    const z=(hi+lo)*.5
    const under=group(back,x,y,z)
    box(under,shade,0,0,0,half*2,.006,hi-lo)
    for(const end of [-1,1]){
      box(under,steel,half*end,(.94-y)*.5,0,.009,.94-y,hi-lo)
      box(under,steel,0,(.94-y)*.5,(hi-lo)*.5*end,half*2,.94-y,.009)
      box(back,steel,x+half*end,.943,z,.027,.009,hi-lo+.025,.003)
      box(back,steel,x,.943,z+.5*(hi-lo)*end,half*2-.012,.009,.028,.003)
    }
    if(x===left){
      cyl(under,steel,0,.004,0,.05,.011)
      cyl(under,m.black,0,.011,0,.03,.005)
      for(let k=-1;k<=1;k++)box(under,shade,.012*k,.014,0,.004,.003,.057)
    }else{
      // Slotted tray, radial spring return and rubber cup supports.
      for(let i=0;i<14;i++)box(back,steel,x-.031+i*.021,.935,z,.012,.009,.357,.003)
      const rinser=group(back,x-.16,.913,z)
      cyl(rinser,m.black,0,0,0,.105,.031,.104,20)
      cyl(rinser,steel,0,.022,0,.027,.04,.022,20)
      for(let i=0;i<5;i++){
        const t=group(rinser,0,.034,0,i*Math.PI*.4)
        box(t,m.black,.057,0,0,.088,.008,.019,.003)
      }
    }
  }
  const tap=group(back,left,.94,.181)
  cyl(tap,steel,0,.008,0,.037,.016)
  line(tap,steel,[[0,0,0],[0,.258,0],[0,.333,.023],[0,.351,.093],[0,.33,.16],[0,.26,.188]],.014,10,24)
  cyl(tap,steel,0,.246,.188,.018,.041)
  for(const end of [-1,1]){
    cyl(tap,steel,end*.121,.025,0,.03,.05)
    rod(tap,steel,[end*.11,.049,0],[end*.214,.068,0],.007,.009)
    cyl(tap,end<0?m.accent:m.panels,end*.121,.053,0,.013,.006,.013,10)
  }
  const dispenser=group(back,left+.382,.94,.226)
  lathe(dispenser,soap,[[0,0],[.045,0],[.049,.01],[.049,.122],[.037,.136],[.018,.141],[.018,.158],[0,.158]],19)
  cyl(dispenser,m.white,0,.073,0,.0493,.067,.0493,19)
  cyl(dispenser,m.iron,0,.166,0,.021,.025,.021,15)
  cyl(dispenser,steel,0,.193,0,.007,.032,.007,10)
  box(dispenser,m.iron,-.021,.212,.001,.073,.011,.022,.004)

  // Cable-safe, raised splashproof outlets with covers and a drip loop.
  for(const x of [-2.429,-.855,.533,2.186,3.965]){
    box(back,m.iron,x,1.177,.051,.187,.107,.018,.007)
    for(const dx of [-.044,.044]){
      cyl(back,m.black,x+dx,1.177,.059,.032,.009,.032,14).rotation.x=Math.PI*.5
      for(const k of [-1,1])box(back,shade,x+dx+k*.009,1.183,.065,.005,.018,.004)
    }
  }
  line(back,m.black,[[.577,1.176,.079],[.586,1.125,.139],[.555,.985,.094],[.552,.948,.174],[.52,.95,.366]],.0038,6,18)
  box(back,m.black,.577,1.176,.08,.04,.035,.046,.008)
}
