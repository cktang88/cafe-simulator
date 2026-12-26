import * as T from 'three'
import type {InteriorDesign} from '../sim/design'
import {lit,mat,pbr,texture} from './build'
import {tilework,terrazzo,patternMatrix} from './tile'

type D=InteriorDesign
// The scans already contain colour. Normalize their mean albedo so a cool
// swatch can tint leather and a warm swatch can tint the same cloth.
const mean={
  lining:0xb4a69d,planks:0xb17e4e,concrete:0xa68666,
  board:0x472011, brick:0x706965, floor:0x93704d, linen:0x91accd,
  hide:0x522e13, vein:0xadaeb6, inkstone:0x575e64, oak:0xa88b70, timber:0x693d1e, wall:0x735b3c, walnut:0x736f69,
}
function washed(name:keyof typeof mean,tint:string,x:number,y:number,normal:number,rough:number,reflectance:number){
  const c=new T.Color(mean[name])
  const m=pbr(name,tint,x,y,normal,rough)
  m.color.multiply(new T.Color(1/c.r,1/c.g,1/c.b)).multiplyScalar(reflectance)
  return m
}
export const polish=(d:D)=>({matte:.82,satin:.46,polished:.19})[d.sheen]
function joinery(d:D,color:string){
  const finish=polish(d)
  switch(d.timber){
    case 'oak':return washed('oak',color,1,1,.27,finish*1.46,.52)
    case 'walnut':return washed('walnut',color,.82,1,.31,finish*1.32,.48)
    case 'pine':return washed('timber',color,.64,.84,.28,finish*1.44,.45)
    case 'paint':{
      const m=mat(color,finish)
      m.normalMap=texture('oak-n')
      m.normalScale.setScalar(.115)
      return m
    }
  }
}
function upholstery(d:D){
  if(d.textile==='timber')return joinery(d,d.upholstery)
  if(d.textile==='leather')return washed('hide',d.upholstery,.75,.75,.63,.74,.38)
  if(d.textile==='linen')return washed('linen',d.upholstery,.95,.95,.91,1,.74)
  const m=washed('linen',d.upholstery,.72,.72,.48,1,.43)
  // Tinted grazing light along a brushed pile without another reflection pass.
  m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight += .19 * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.8) * sqrt(diffuseColor.rgb);
      #include <opaque_fragment>
    `)
  }
  return m
}
export function lampColor(degrees:number){
  const warm=new T.Color(0xffb275)
  return degrees<3200?warm.lerp(new T.Color(0xffe3bb),(degrees-2200)*.001)
    :new T.Color(0xffe3bb).lerp(new T.Color(0xf8faff),(degrees-3200)/1800)
}
export function furnitureMaterials(d:D){
  const hardware=({brushed:[.31,.83],polished:[.155,.93],patinated:[.46,.75],painted:[.37,.18]})[d.fittings]
  const brass=mat(d.metal,hardware[0],hardware[1])
  const lamp=lit(lampColor(d.bulb),.0126*d.brightness)
  // A frosted opal shell transmits light from a source below the shade
  // collar. Keep a little reflection on the skin, even when dimmed.
  lamp.color.multiplyScalar(.47)
  lamp.roughness=.237
  lamp.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float facing=max(.0,dot(normal,normalize(vViewPosition)));
      float height=(normal*mat3(viewMatrix)).y;
      // The lamp holder interrupts light near the top. The bottom is a
      // little brighter than the rim but the hot spot stays off centre.
      float collar=1.-.48*smoothstep(.47,.99,height);
      float core=facing*facing;
      float opal=collar*(.30+.40*facing+.77*core-.147*height);
      vec3 tint=mix(vec3(1.,.73,.54),vec3(1.,.998,1.08),core);
      totalEmissiveRadiance*=opal*tint;
    `)
  }
  return {
    design:d,wood:joinery(d,d.wood),trim:joinery(d,d.trim),
    panels:mat(d.panels,polish(d)),seat:upholstery(d),brass,lamp,
    iron:mat(d.iron,hardware[0]+.06,.62),ceramic:mat(d.ceramic,.235),accent:mat(d.accent,.52),
  }
}
export function plaster(d:D,w=12.3,h=3.92){
  switch(d.walls){
    case 'subway':case 'fluted': return tilework(d,d.walls,w,h,d.wall,d.accent)
    case 'brick':return washed('brick',d.wall,4,1.35,1.4,1,.53)
    case 'board':return washed('lining',d.wall,w/2.25,h/2.25,1.04,1.32,.55)
    default:return washed('wall',d.wall,2.6,1.2,.74,1,.56)
  }
}
export function overhead(d:D){
  if(d.overhead==='plaster')return washed('wall',d.ceiling,3,3,.55,1,.53)
  if(d.overhead==='painted')return mat(d.ceiling,.91)
  return washed('board',d.ceiling,4,6,.39,.89,.28)
}
export function flooring(d:D,width=10,depth=12.3){
  const rough=polish(d)*.68+.13
  if(d.floor==='terrazzo')return terrazzo(d,d.tile,width,depth,d.tileAngle)
  if(d.floor==='parquet'||d.floor==='planks'||d.floor==='concrete'){
    // The waxed parquet scan averages 10% roughness, planks 23%, slab 84%.
    // Normalize both to the chosen polish. Each board scan is 14 courses.
    const m=d.floor==='planks'?washed('planks',d.tile,1,1,.91,rough*4.12,.32)
      :d.floor==='concrete'?washed('concrete',d.tile,1,1,.31,rough*1.28,.52)
      :washed('floor',d.tile,1,1,.59,rough*8.3,.42)
    const span=d.floor==='concrete'?2.08:d.tileWidth*(d.floor==='planks'?.014:.0138)
    for(const k of ['map','normalMap','roughnessMap'] as const){
      const t=m[k]!.clone()
      m[k]=patternMatrix(t,width,depth,span,span,d.tileAngle)
    }
    return m
  }
  return tilework(d,d.floor,width,depth,d.tile,d.contrast,d.tileAngle,rough)
}
// Coordinates on every table are in metres, including the narrow window
// desks. The tile module and grout continue the house pattern across bays.
export function topMaterial(d:D,wood:T.MeshStandardMaterial){
  switch(d.tabletop){
    case 'wood':return wood.clone()
    case 'counter':return counterMaterial(d,1,1)
    case 'terrazzo':case 'marble':case 'nero':case 'concrete':
      return counterMaterial({...d,worktop:d.tabletop,counter:d.topTint},1,1)
    case 'checker':case 'petal':case 'hexagon':
      return tilework(d,d.tabletop,1,1,d.topTint,d.contrast,0,polish(d)*.72)
  }
}

export function counterMaterial(d:D,w=7.3,h=.94){
  const rough=polish(d)*.87
  switch(d.worktop){
    case 'timber':{
      // A laminated worktop is finer grained and lighter than a ceiling joist.
      const surface=pbr('timber',d.counter,w*.41,h*.585,.72,rough*1.47)
      surface.color.multiply(new T.Color(1.74,2.16,2.94))
      return surface
    }
    case 'oak':return washed('oak',d.counter,w*.34,h*.34,.325,rough*1.28,.49)
    case 'concrete':return washed('concrete',d.counter,w/.96,h/.96,.21,rough*1.26,.51)
    // The release maps describe buffed stone. Move the mean squared
    // microfacet width into the range chosen in the studio and keep the
    // fine variation across the veins. Scale in metres along both axes.
    case 'marble':return washed('vein',d.counter,w*.62,h*.62,.93,rough*9.4,.58)
    case 'nero':return washed('inkstone',d.counter,w*.56,h*.56,.96,rough*12.7,.075)
    case 'terrazzo':{
      const m=terrazzo(d,d.counter,w,h)
      m.roughness=rough
      return m
    }
    case 'steel':{
      const m=mat(d.counter,rough,.895)
      m.normalMap=texture('linen-n',.2,2.5)
      m.normalScale.setScalar(.087)
      return m
    }
  }
}
