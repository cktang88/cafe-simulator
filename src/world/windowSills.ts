import {dressed} from './windowDressing'
import {readable} from '../design/contrast'
import * as T from 'three'
import type {Brand} from '../sim'
import {ball,box,canvasTex,group,lathe,line,plane,rod} from './build'
import {stamp} from './brand'
import type {Palette} from './interior'
import {smallVase} from './posy'
import {readingLight,votive} from './tableSetting'
import {trailingPlants} from './windowGarden'

const side=-Math.PI/2
const sill=.785

function demitasse(parent:T.Group,m:Palette) {
  const a=group(parent,-.132,0,0,-.55)
  lathe(a,m.ceramic,[[0,0],[.036,.002],[.065,.01],[.068,.014],[.065,.015],
    [.036,.006],[.023,.006],[.021,.012],[.039,.034],[.042,.064],[.039,.064],[.037,.033],[0,.021]],15)
  line(a,m.ceramic,[[.036,.051,0],[.059,.049,0],[.057,.034,0],[.029,.025,0]],.004,5,8)
  rod(a,m.brass,[-.016,.009,.047],[.055,.016,.046],.002,.0025,5)
  ball(a,m.brass,-.023,.011,.046,.009,8).scale.set(1.51,.24,.84)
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
    if(i!==2&&dressed(m.design))shelf.translateZ(.044)
    if(i!==1)demitasse(shelf,m)
    if(mode==='flowers'){
      if(m.design.foliage!=='none')smallVase(shelf,m,0,0,0,i+3,false,12).scale.setScalar(i===1?1.28:1.13)
    }else if(mode==='candle'){
      votive(group(shelf),m,i,.19)
    }else if(mode==='lamp'){
      readingLight(group(shelf),m,false)
    }else if(card){
      box(shelf,m.wood,0,.012,0,.104,.024,.068)
      plane(shelf,card,0,.102,0,.127,.16,-.096)
    }
  }
}
