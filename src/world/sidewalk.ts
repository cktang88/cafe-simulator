import type {Pose} from './seating'

// Two opposing pavements meet at the marked zebra crossings. The camera
// inside the café never sees the ends of these routes. Distances include
// quarter-circle turns so a walk cycle keeps the same speed around corners.
const half=Math.PI/2
const west=-22.5,east=15.64,south=20,north=-17.61
const bendX=6.56,bendZ=-9.81
const r=.79
const first=bendX-west-r
const arc=r*half
const second=first+arc
const third=second+bendZ-north-2*r
const fourth=third+arc
const fifth=fourth+east-bendX-2*r
const sixth=fifth+arc
export const walkDistance=sixth+south-bendZ-r
const curb=(n:number,start:number,end:number)=>
  Math.min(1,Math.max(0,(n-start)/.29),Math.max(0,(end-n)/.29))

export type SidewalkPoint=Pose&{y:number}
export function pavementAt(metres:number,reverse=false):SidewalkPoint{
  const d=reverse?walkDistance-metres:metres
  let x:number,z:number,yaw:number
  if(d<first){
    x=west+d;z=north;yaw=half
  }else if(d<second){
    const t=(d-first)/r
    x=bendX-r+r*Math.sin(t);z=north+r-r*Math.cos(t);yaw=half-t
  }else if(d<third){
    x=bendX;z=north+r+d-second;yaw=0
  }else if(d<fourth){
    const t=(d-third)/r
    x=bendX+r-r*Math.cos(t);z=bendZ-r+r*Math.sin(t);yaw=t
  }else if(d<fifth){
    x=bendX+r+d-fourth;z=bendZ;yaw=half
  }else if(d<sixth){
    const t=(d-fifth)/r
    x=east-r+r*Math.sin(t);z=bendZ+r-r*Math.cos(t);yaw=half-t
  }else{
    x=east;z=bendZ+r+d-sixth;yaw=0
  }
  const across=d<fourth?curb(z,-16.25,-10.96):curb(x,7.81,14.33)
  const lane=reverse?-.318:.318
  // Keep to the right when passing someone in the opposite direction.
  return {x:x-lane*Math.cos(yaw),z:z+lane*Math.sin(yaw),
    y:-.015-.133*across,yaw:yaw+(reverse?Math.PI:0)}
}

export const streetModels=[0,4,7,10,11,14] as const
export type StreetModel=typeof streetModels[number]
export type Passing={id:StreetModel;lap:number;distance:number;reverse:boolean;speed:number}
export function walkingRoute(day:number,elapsed:number,track:number):Passing{
  const seed=day*41+7*track
  const speed=1.218+((seed*107)%19)*.009
  const reverse=track===1||track===3
  // Deliberately offset their starts, speeds and direction. Join runs at
  // the outskirts of the block, leaving a gap before the next passer-by.
  const cycle=walkDistance+14
  const progress=elapsed*speed+[21,23,58,43][track]+(day*13%7)-6
  const lap=Math.floor(progress/cycle)
  const distance=progress-lap*cycle
  const id=streetModels[(seed+lap*5)%streetModels.length]
  return {id,lap,distance,reverse,speed}
}
