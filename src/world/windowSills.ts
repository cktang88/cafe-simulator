import {readable} from '../design/contrast'
import * as T from 'three'
import type {Brand} from '../sim'
import {ball,box,canvasTex,cyl,group,lathe,line,plane,rod} from './build'
import {stamp} from './brand'
import type {Palette} from './interior'
import {trailingPlants} from './windowGarden'

const {PI,cos,sin}=Math
const side=-PI/2
const sill=.785

function demitasse(parent:T.Group,m:Palette) {
  const a=group(parent,-.132,0,0,-.55)
  lathe(a,m.ceramic,[[0,0],[.036,.002],[.065,.01],[.068,.014],[.065,.015],
    [.036,.006],[.023,.006],[.021,.012],[.039,.034],[.042,.064],[.039,.064],[.037,.033],[0,.021]],18)
  line(a,m.ceramic,[[.036,.051,0],[.059,.049,0],[.057,.034,0],[.029,.025,0]],.004,5,8)
  rod(a,m.brass,[-.016,.009,.047],[.055,.016,.046],.002,.0025,5)
  ball(a,m.brass,-.023,.011,.046,.009,8).scale.set(1.51,.24,.84)
}

function posy(parent:T.Group,m:Palette) {
  lathe(parent,m.accent,[[.026,0],[.05,.02],[.058,.062],[.051,.105],[.023,.141],
    [.019,.178],[.023,.184],[.015,.184],[.014,.155]],18)
  for(let i=0;i<6;i++){
    const t=i*2.392,h=.28+.061*sin(i*7.3),x=.067*sin(t),z=.052*cos(t)
    rod(parent,m.leaf,[.011*sin(t),.143,0],[x,h,z],.002,.0015,4)
    const leaf=ball(parent,m.leaf,x*.56,h-.065,z*.65,.016,7)
    leaf.scale.set(.53,2,.236);leaf.rotation.z=1.17*cos(t)
    for(let j=0;j<4;j++){
      const a=j*PI/2
      const petal=ball(parent,i%3?m.white:m.accent,x+.011*cos(a),h+.008*sin(a),z,.012,6)
      petal.scale.z=.65
    }
    ball(parent,m.brass,x,h,z+.009,.009,6)
  }
}

export function dressSills(parent:T.Group,m:Palette,brand?:Brand) {
  const mode=m.design.arrangement
  if(m.design.foliage!=='none')trailingPlants(parent,m,sill)
  if(mode==='bare')return
  const card=mode==='card'?new T.MeshStandardMaterial({roughness:.83,map:canvasTex(256,320,c=>{
    c.fillStyle=m.design.paper;c.fillRect(0,0,256,320)
    stamp(c,{...brand,name:brand?.name??'Coffee House',color:readable(m.design.paper,m.design.ink),logo:brand?.logo??'sun'},128,160,108)
  })}):null
  for(const [i,[x,z,angle]] of [[-2.681,-7.865,0],[4.869,-2.86,side],[4.87,-.899,side]].entries()){
    const shelf=group(parent,x,sill,z,angle)
    if(i!==1)demitasse(shelf,m)
    if(mode==='flowers'){
      if(m.design.foliage!=='none')posy(shelf,m)
    }else if(mode==='candle'){
      cyl(shelf,m.brass,0,.007,0,.052,.014,.052,14)
      cyl(shelf,m.ceramic,0,.063,0,.046,.103,.046,16)
      ball(shelf,m.lamp,0,.134,0,.009,8).scale.y=2.46
    }else if(card){
      box(shelf,m.wood,0,.012,0,.104,.024,.068)
      plane(shelf,card,0,.102,0,.127,.16,-.096)
    }
  }
}
