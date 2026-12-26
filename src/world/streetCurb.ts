// Four lowered curb edges. The two nearest ramps have shorter approaches
// where the two walks meet. The level landing can still fit between them.
export const ramps={
  south:{depth:.71,center:6.56,edge:-11.1},
  north:{depth:.91,center:6.56,edge:-16.1},
  west:{depth:.449,center:-9.81,edge:7.95},
  east:{depth:.91,center:-9.81,edge:14.18},
}
export const toe=.149
export function crossingHeight(position:number,near:keyof typeof ramps,far:keyof typeof ramps){
  const l=ramps[near],r=ramps[far]
  const onto=(position-l.edge+l.depth)/(l.depth+toe)
  const off=(r.edge+r.depth-position)/(r.depth+toe)
  return -.015-.133*Math.max(0,Math.min(1,onto,off))
}
