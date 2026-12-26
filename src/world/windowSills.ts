import {readable} from '../design/contrast'
import * as T from 'three'
import type {Brand} from '../sim'
import {ball,box,canvasTex,cyl,group,lathe,line,plane,random,rod,type Point} from './build'
import {stamp} from './brand'
import type {Palette} from './interior'
import {StreetMesh} from './streetMesh'

const {PI,cos,sin}=Math
const side=-PI/2
const sill=.785

// Leaf sides meet on a raised midrib. Every petiole starts at an actual
// stem node, so the runners can be viewed both from the street and the room.
function trailingLeaf(leaves:StreetMesh,color:number,p:Point,dir:number,len:number,turn:number) {
  const widths=[.031,.33,.35,.19,.012]
  function point(i:number,s:number):Point{
    const t=i*.25,w=widths[i]
    const x=dir*t*.53+s*w
    return [
      p[0]+len*(x*cos(turn)+.21*sin(t*PI)),
      p[1]+len*(-t+.105*dir*s*sin(t*PI)),
      p[2]+len*(.47*t+x*sin(turn)+(.154-.129*Math.abs(s))*sin(t*PI)),
    ]
  }
  for(const s of [-1,1])for(let i=0;i<4;i++){
    const a=Math.min(0,s),b=Math.max(0,s)
    leaves.quad(color,point(i,a),point(i+1,a),point(i+1,b),point(i,b),.78+.055*i,1.01+.071*i)
  }
}

// Shoots and stems only depend on how many pots are present. Ceramic and
// shelf finishes remain local to the current renovation.
const vines=new Map<string,T.Group>()
function trailingPlants(parent:T.Group,m:Palette) {
  const kind=m.design.foliage
  const old=vines.get(kind)
  const stems=new StreetMesh(),leaves=new StreetMesh(),r=random(72)
  const greens=[0x405d2c,0x36522c,0x506937,0x647c3f,0x799250]
  function ivy(x:number,y:number,z:number,angle:number,scale:number,onBracket:boolean){
    const mount=group(parent,x,y,z,angle)
    stems.frame(x,z,angle)
    leaves.frame(x,z,angle)
    if(onBracket) {
      box(mount,m.wood,0,-.016,0,.417,.031,.365)
      for(const a of [-.149,.149]){
        rod(mount,m.iron,[a,-.229,-.186],[a,-.03,.129],.009,.009,5)
        box(mount,m.iron,a,-.144,-.178,.025,.246,.019)
      }
      box(mount,m.brass,0,-.019,.184,.403,.006,.005)
    }
    const container=group(mount)
    container.scale.setScalar(scale)
    lathe(container,m.ceramic,[[.077,0],[.093,.004],[.099,.011],[.105,.026],[.126,.19],
      [.133,.195],[.133,.208],[.119,.208],[.116,.169]],24)
    cyl(container,m.panels,0,.19,0,.116,.012,.116,18)
    if(old)return
    for(let j=0;j<5;j++){
      const bias=(j-2)*.047,reach=.296+r()*.57
      const path:Point[]=[]
      for(let k=0;k<13;k++){
        const t=k/12
        const descend=Math.max(0,(t-.27)/.73)
        const px=bias*(1.96+.921*t)+.046*sin(j*1.6+t*8.14)
        const py=.196+.18*sin(Math.min(1,t*2.49)*PI)-descend*reach
        const pz=.006+.217*Math.min(1,t*3.5)+.028*sin(t*7.04+j*2)
        const p:Point=[px*scale,y+py*scale,pz*scale]
        path.push(p)
        if(k===0)continue
        const dir=k%2?1:-1,len=(.085+.091*r())*scale*(1-.384*t)
        const tip:Point=[p[0]+.286*dir*len,p[1]+.11*len,p[2]+.099*len]
        stems.rod(0x547037,p,tip,.0022*scale,.0018*scale,3)
        trailingLeaf(leaves,greens[Math.floor(r()*greens.length)],tip,dir,len,(r()-.5)*1.055)
      }
      stems.tube(0x374628,path,[.0038*scale],4)
    }
  }
  if(m.design.foliage==='garden'){
    ivy(4.818,2.679,-4.964,side,1,true)
    ivy(-1.383,2.72,-7.813,0,.794,true)
  }
  ivy(4.866,sill,-5.689,side,.555,false)
  ivy(2.754,sill,-7.869,0,.53,false)
  const geometry=old??new T.Group()
  if(!old){
    stems.draw(geometry,'window vine stems',new T.MeshLambertMaterial())
    leaves.draw(geometry,'window ivy',new T.MeshLambertMaterial({side:T.DoubleSide}),true)
    for(const mesh of geometry.children)mesh.userData.shared=true
    vines.set(kind,geometry)
  }
  parent.add(geometry.clone())
}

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
  if(m.design.foliage!=='none')trailingPlants(parent,m)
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
