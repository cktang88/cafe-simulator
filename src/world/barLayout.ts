// Dimensions in millimetres. Moving both ends of the 724 mm frame by
// 108 mm gives a 20" single and a 37" triple without stretching the brew
// groups, the portafilter, or deforming the slot ends.
export const bars = [
  {offset:-108, groups:[0], lights:[96,96], columns:2},
  {offset:0, groups:[-128,128], lights:[30,220], columns:3},
  {offset:108, groups:[-248,0,248], lights:[106,340], columns:4},
] as const

export function barLayout(level=1) {
  return bars[level] ?? bars[0]
}

// These values are also used by the manual prep camera, scale readout
// and moving shot vessels. Live actors work in metres.
export function coffeeAnchors(level=1,lane=0) {
  const {offset,groups}=barLayout(level)
  return {
    group:(groups[lane]??groups[0])*.001,
    grinder:(-481-offset)*.001,
    jug:(329+offset)*.001,
  }
}

export type StationName='espresso'|'tea'
export function stationFile(name:StationName,level:number) {
  // Keep the original filenames for the two-group coffee and hand-tool tea bakes.
  return level===(name==='espresso'?1:0)?name:name+(level+1)
}
