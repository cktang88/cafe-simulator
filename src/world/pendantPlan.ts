import type {InteriorDesign} from '../sim/design'

// Fixture positions in metres before applying the shop's adjustable drop.
// Keep the bake, geometry and window reflections on the same lighting plan.
export const pendants: [number,number,number,number][]=[
 ...[-1,1].flatMap(side=>[0,1,2].map(j=>[side*2.66,2.63+.06*(j%2),-2.12-j*2.19,.155] as [number,number,number,number])),
 [-2.52,2.32,-.18,.114],[-.61,2.32,-.18,.114],[1.29,2.32,-.18,.114],
]

type Setting=Pick<InteriorDesign,'shade'|'diameter'|'drop'>

// The visible opal bulb is smaller and lower than a dark metal reflector.
// A frosted globe and a lantern radiate through their entire shade.
export function luminousCenters({shade,diameter,drop}:Setting){
  const size={globe:1,schoolhouse:.883,lantern:.715,drum:.887,cone:.384,bell:.509}[shade]
  const rise={globe:0,schoolhouse:-.205,lantern:-.128,drum:.194,cone:-.153,bell:-.153}[shade]
  return pendants.map(([x,y,z,sizeAt310])=>{
    const r=sizeAt310*diameter/310
    return {x,y:y+(1080-drop)*.001+r*rise,z,radius:size*r}
  })
}
