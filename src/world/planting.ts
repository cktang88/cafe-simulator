import type {InteriorDesign} from '../sim/design'

// The front corners lie outside the largest rotated booth. A pot near the
// sales counter needs enough space for the bookcase or lamp in the last row.
export type Greenery=InteriorDesign['foliage']
export function planters(density:Greenery) {
  if(density==='none')return []
  // metres, independent of the player-placed palms
  const positions=[
    {x:4.616,z:-7.616,scale:.804,yaw:-Math.PI/4},
    {x:-4.601,z:-7.625,scale:.786,yaw:Math.PI/4},
    {x:4.575,z:-.86,scale:1.05,yaw:-Math.PI/2},
    {x:-4.556,z:-.875,scale:.84,yaw:Math.PI/2},
  ]
  return positions.slice(0,density==='spare'?2:4).map((p,i)=>({...p,index:i,radius:.254*p.scale}))
}
