import * as T from 'three'
import type {Order,Product} from '../sim'
import type {Step} from '../sim/preparation'
import {vessel} from './drinkware'
import {drinkBlend,hex} from './drinkLiquid'

// The prep clock holds a small amount in the tool behind the "ready"
// pose. Only the fraction actually added to the glass displaces liquid.
export const transfer=(fill:number)=>T.MathUtils.clamp((fill-.125)/.875,0,1)
type Ticket=Pick<Order,'modifier'|'takeaway'>

// Volumes are milliliters. A floating cube displaces its mass in water,
// so light ice leaves the same liquid and a little more headroom. Use the
// tapered wall to map volume to height rather than scaling the mesh by ml.
export function coldLevels(p:Product,order:Ticket) {
  const a=p.ingredients
  const milk=a.milk||a.oat||0
  const syrup=order.modifier==='Half sweet'?Math.ceil((a.syrup||0)/2):a.syrup||0
  const shot=36+(order.modifier==='Extra shot'?18:0)
  const prefill=(a.chai||a.cold||a.tonic||(p.base==='matcha'?45:p.base==='cocoa'?25:
    p.base==='lemonade'?a.lemon:p.base==='filter'||a.tea?0:shot))+syrup
  const addition=milk||(a.cold?110:a.tonic?45:p.base==='lemonade'?210:p.base==='americano'?170:255)
  const servings=prefill+addition
  const ice=order.modifier==='Light ice'?45:94
  const cup=vessel(p,order.takeaway)
  const r=cup.radius(0)
  const slope=(cup.radius((cup.level-cup.floor)/(cup.rim-cup.floor))-r)/r
  // The integral of (1 + slope*t)^2 is monotone. Invert its cubic.
  const full=(1+slope)**3-1
  const height=(ml:number)=>(Math.cbrt(1+full*ml/(servings+94))-1)/slope
  return {
    base:height(prefill),
    ready:height(servings),
    concentrate:(part:number)=>height(prefill*part),
    pour:(part:number)=>height(prefill+addition*part),
    ice:(part:number)=>height(servings+ice*part),
  }
}

const tint=(p:Product)=>p.base==='matcha'?0x446221:p.base==='matcha-tonic'?0xd5cea0:
  p.base==='chai'?0x80431e:p.base==='cocoa'||p.base==='mocha'?0x451e0f:0x501e08

// Milk settles in the lower layer. Whisked matcha enters tonic from above.
// Use the same final texture as the ice and handoff steps, with a moving
// mixing front registered to its local UVs. No per-frame texture uploads.
export function coldLayers(cup:T.Group,p:Product,step:Step){
  if(!step.liquid||step.liquid==='water'&&p.base!=='cold-brew')return
  type Surface=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const side=cup.getObjectByName('liquid-column') as Surface
  const surface=cup.getObjectByName('liquid-surface') as Surface
  const initial=new T.Color(tint(p))
  const phase={value:new T.Vector2(0,p.base==='matcha-tonic'?1:0)}
  const material=side.material
  const base=material.onBeforeCompile
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer)
    shader.uniforms.initialBlend={value:initial}
    shader.uniforms.mixing=phase
    shader.fragmentShader=`uniform vec3 initialBlend;
      uniform vec2 mixing;
      `+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        float y=mix(vMapUv.y,1.-vMapUv.y,mixing.y);
        float t=mixing.x;
        float a=6.2831853*vMapUv.x;
        float ripple=sin(7.*a+2.6*sin(4.*a+6.*t)+y*8.);
        float stain=.098*sin(3.*a+4.*t+ripple)+.067*ripple;
        float boundary=y+(sin(t*3.1415926)*stain);
        float front=smoothstep(boundary-.18,boundary+.18,1.45*t-.23);
        float cloud=mix(t,1.,front);
        diffuseColor.rgb=mix(initialBlend,diffuseColor.rgb,cloud);
      `)
  }
  // The top map has the final recipe color baked into it. Divide out
  // that tint while the glass still contains just tonic or concentrate,
  // preserving the procedural bubbles and grain in either state.
  const finalColor=surface.material.color.clone()
  const before=initial.clone()
  if(surface.material.map){
    const top=new T.Color(hex(drinkBlend(p,true).top))
    before.setRGB(before.r/Math.max(.001,top.r),before.g/Math.max(.001,top.g),before.b/Math.max(.001,top.b))
  }
  const strength=step.liquid==='concentrate'
  return (part:number)=>{
    const t=strength?0:part
    phase.value.x=t
    const tonic=p.base==='matcha-tonic'
    const coverage=T.MathUtils.smoothstep(t,0,tonic?.37:1)
    surface.material.color.lerpColors(before,finalColor,coverage)
    if(tonic)surface.material.opacity=.31+.47*coverage
  }
}
