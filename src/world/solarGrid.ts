// Coordinates of surface samples used by the offline shop and the
// cached room pass. Keep the glazing, benches and worktops inside.
export const solarGrid={
  width:19,height:9,depth:23,
  from:[-4.68,.092,-7.72],
  step:[.52,.46,.51],
} as const
export const solarKeys=[5.5,7,8.5,10,12,14,16,18,20] as const
export const solarPoints=solarGrid.width*solarGrid.height*solarGrid.depth
export const solarStride=solarPoints*6*3

// Early rays enter through the shopfront, then turn towards the side row.
// Interpolate the heading, keeping the sun at a stable shadow distance.
export function sunPosition(hour:number,high:number):[number,number,number]{
  const azimuth=(hour<12?-1.113+(hour-7)*.211:-.058+(hour-12)*.114)
  return [6.08*Math.cos(azimuth),1.515+high*1.60,6.08*Math.sin(azimuth)]
}
