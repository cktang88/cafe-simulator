import * as T from 'three'
import {box,random,shape} from './build'
import type {Palette} from './interior'
import {grain} from './pastryKit'
import {stencil} from './pastryBread'
import type {Brand} from '../sim'

const {sin,cos,PI,abs,pow}=Math
const {clamp,lerp,smoothstep}=T.MathUtils

// The blade runs along a row of the dough mesh. A high crust lip, exposed
// crumb and toasted underside all follow the same curve as the loaf rises.
const crusts=[
  {color:[206,119,46],cuts:4,flour:.24},
  {color:[164,78,27],cuts:3,flour:.66},
  {color:[186,93,36],cuts:5,flour:.41},
]
const width=192,height=192,tiles=crusts.length+1
let pixels:Uint8Array|undefined
function bakeCrusts(){
  const data=new Uint8ClampedArray(width*height*4*tiles)
  const rand=random(795)
  for(const [n,{color,cuts,flour}] of crusts.entries()){
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const k=4*((n+tiles*y)*width+x)
      const a=((x+.5)/width-.5)*2*PI,t=(y+.5)/height
      const pores=rand()-.5
      const patch=grain(x*.086,y*.077,n)+.58*grain(x*.21,y*.22,n+24)
      const toast=.84+.19*cos(a)+.21*patch+.23*pores-.24*pow(abs(2*t-1),4)
      const dust=smoothstep(.39*patch+pores*.65+flour,.22,1.04)
      const along=t*cuts
      const across=along-Math.floor(along)-.5+.039*patch+.02*pores
      const split=1-smoothstep((a/.73)**2+(across/.123)**2,.64,1.4)
      const lip=across<0?1-smoothstep((a/.82)**2+(across/.18)**2,.58,1.26):0
      const inside=.97+across*1.8+.12*patch+.34*pores
      for(let c=0;c<3;c++){
        const brown=color[c]*toast*(1-.49*lip)
        const floury=lerp(brown,[255,240,212][c],dust*.78)
        data[k+c]=lerp(floury,[248,179,91][c]*inside,split)
      }
      data[k+3]=255
    }
  }
  // Keep the crest of one country loaf open for a flour stencil.
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const s=4*((2+tiles*y)*width+x),k=s+4*width
    for(let c=0;c<4;c++)data[k+c]=data[s+c]
  }
  return new Uint8Array(data.buffer)
}

// Project the same mark used in the kitchen onto the upper loaf's curved
// crust. Undo the bias of the slash pattern so initials read left to right.
function dust(brand?:Brand){
  const base=pixels??=bakeCrusts()
  const imprint=stencil(brand)
  if(!imprint)return base
  const data=base.slice()
  const r=random(954)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const a=((x+.5)/width-.5)*2*PI/.976
    if(abs(a+.84)>1.31)continue
    const along=((y+.5)/height+.091*sin(a)-.5)*249
    const across=83*sin(a+.84)
    const edge=Math.hypot(along,across)
    if(edge>76)continue
    const k=4*((crusts.length+tiles*y)*width+x)
    const speckle=r()
    const u=along*.389,v=across*.389
    const flour=(imprint(u,v)*.79+imprint(u+.65,v-.67)*.09+imprint(u-.65,v+.67)*.12)*(.73+.27*speckle)
    const toast=(.67+.32*speckle)*(.89+.11*cos(across*.07))
    const blend=1-smoothstep(edge+speckle*5,42,76)
    for(let c=0;c<3;c++){
      const crust=[174,81,24][c]*toast
      const tint=lerp(crust,[255,249,214][c],flour)
      data[k+c]=lerp(base[k+c],tint,blend)
    }
  }
  return data
}

export function crustMaterial(brand?:Brand){
  const map=new T.DataTexture(dust(brand),width*tiles,height)
  map.colorSpace=T.SRGBColorSpace
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.anisotropy=4
  map.needsUpdate=true
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.00065,roughness:.83})
}

export function scoredLoaf(n:number,standing:boolean,length:number,radius:number,seed:number,sides=14,house=false){
  const cuts=crusts[n].cuts
  const geo=new T.PlaneGeometry(1,1,sides,cuts*4)
  const {position,uv}=geo.attributes
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),t=uv.getY(i),a=(u-.5)*2*PI
    const arc=sin(t*PI)
    const skew=(standing?.121:.091)*sin(a)*Math.min(1,arc*2.1)
    const along=(t+skew-.5)*length
    const ripple=grain(3*sin(a),8*t,seed+2*cos(a))
    const ridge=cos(a)>.64?cos(t*cuts*2*PI)*.053:0
    const r=radius*pow(arc,standing?.43:.35)*(1+.053*ripple+ridge)
    if(standing)position.setXYZ(i,r*sin(a),along,r*cos(a))
    else {
      // A broad flattened base and crown keep the stacked loaves in contact.
      const roll=a+.64
      position.setXYZ(i,along,clamp(r*.85*cos(roll),-.046,.058),r*sin(roll))
    }
    uv.setXY(i,((house?crusts.length:n)+.012+.976*u)/tiles,t)
  }
  geo.computeVertexNormals()
  return geo
}

export function breadDisplay(m:Palette,crust?:T.MeshStandardMaterial){
  return (g:T.Group,standing:boolean,seed:number)=>{
    const material=crust??=crustMaterial()
    const rand=random(seed*173+2711)
    const deck=.019
    box(g,m.trim,0,deck/2,0,.642,deck,.244)
    for(const s of [-1,1]){
      const h=standing?.129:.047
      box(g,m.wood,s*.315,h/2,0,.015,h,.244)
      box(g,m.wood,0,.031,s*.119,.62,.031,.012)
      if(standing)box(g,m.wood,0,.09,s*.119,.62,.043,.012)
      for(const sign of [-1,1])box(g,m.brass,s*.294,.032,sign*.126,.008,.008,.002)
    }

    // Set the lowest point of each tilted loaf on the deck, or on the
    // crown beneath it. The back slat keeps tall loaves from tipping over.
    function place(geo:T.BufferGeometry,x:number,y:number,z:number){
      geo.computeBoundingBox()
      const {min,max}=geo.boundingBox!
      shape(g,geo,material,x,y-min.y,z).name='Scored loaf'
      return y+max.y-min.y
    }
    if(standing){
      box(g,m.wood,0,.172,-.117,.632,.187,.016)
      for(let j=-2;j<=2;j++){
        const geo=scoredLoaf((seed+j+3)%3,true,.313+.059*rand(),.047+.005*rand(),seed+j)
        geo.rotateY(.4*(rand()-.5))
        geo.rotateZ(-j*.084+.038*(rand()-.5))
        geo.rotateX(-.242-rand()*.06)
        geo.computeBoundingBox()
        place(geo,j*.115,deck,-.109-geo.boundingBox!.min.z)
      }
    }else{
      for(const s of [-1,1]){
        let y=deck
        const count=s>0?2:3
        for(let j=0;j<count;j++){
          const geo=scoredLoaf((seed+s+j+3)%3,false,.298-j*.014,.087-.003*j,seed+3*s+j)
          geo.rotateY((rand()-.5)*.29)
          y=place(geo,s*.153,y,(rand()-.5)*.013)
        }
      }
    }
  }
}
