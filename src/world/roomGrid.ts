// The bottom sample stays clear of the flooring and the highest reaches
// above a standing guest. Keep texel centers inside the walls.
export const roomGrid={
  width:19,height:6,depth:23,
  from:[-4.68,.155,-7.72],
  step:[.52,.375,.51],
} as const
export const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]] as const
export const fieldBytes=roomGrid.width*roomGrid.height*roomGrid.depth*axes.length*3
