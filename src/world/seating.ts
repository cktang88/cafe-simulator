import type {Orientation} from '../sim/design'

// Shared floor coordinates for the furniture renderer and the walking cast.
// Positions are in meters, measured at the center of a cushion or fixture.
export interface Point {x:number;z:number}
export interface Pose extends Point {yaw:number}
export interface Seat extends Pose {slot:number;id:string;height:number}
export interface Fixture extends Pose {slot:number;item:string;seats:Seat[]}

export function local(p:Pose,side:number,forward:number):Point {
  const s=Math.sin(p.yaw), c=Math.cos(p.yaw)
  return {x:p.x+c*side+s*forward,z:p.z+c*forward-s*side}
}

export type LayoutTurns=ReadonlyArray<Orientation|null>

export function fittedBench(slot:number,turns=0){
  return (slot%4===0||slot%4===3)&&turns%4===0
}

// Only the two side walls take a fitted run. Each upholstered bay finishes
// halfway to its neighbour, so the upholstery belongs to the slot beside it.
// Rotating a bench or changing the next piece exposes a finished end again.
export function benchSpan(f:Fixture,fixtures:Fixture[]){
  const wall=f.item==='bench'&&fittedBench(f.slot)&&f.yaw===fixtureYaw('bench',f.slot)
  let left=.785,right=.785
  if(wall)for(const other of fixtures){
    if(other.item!=='bench'||Math.abs(other.slot-f.slot)!==4||other.yaw!==f.yaw)continue
    const half=(other.z-f.z)*-Math.sin(f.yaw)*.5
    if(half<0)left=-half
    else right=half
  }
  return {wall,left,right,width:left+right,center:(right-left)*.5}
}

// The drawings have the front windows at the top, so screen +y is world +z.
export function fixtureYaw(item:string,slot:number,turns=0,angle?:number) {
  const face=slot%4===3?-Math.PI/2:slot%4===0?Math.PI/2:0
  const table=item==='bistro'||item==='communal'
  const initial=angle===undefined&&table?(slot%2?.18:-.24)
    :(item==='stool'?-Math.PI/2:table?0:face)-(angle??0)*Math.PI/180
  return initial+turns*Math.PI/2
}
export function fineAngle(item:string,slot:number,angle?:number) {
  if(angle!==undefined)return angle
  return item==='bistro'||item==='communal'?Math.round(-fixtureYaw(item,slot)*180/Math.PI):0
}

export function symbolAngle(item:string,slot:number,turns=0,angle?:number){
  // The circular table stamp has its two chairs on the horizontal axis.
  return (item==='bistro'?90:0)-fixtureYaw(item,slot,turns,angle)*180/Math.PI
}

export function seating(layout:(string|null)[],pieces?:LayoutTurns) {
  const fixtures:Fixture[]=[]
  layout.forEach((item,slot)=>{
    if(!item)return
    const x=[-3.63,-1.537,1.537,3.63][slot%4]
    const z=[-6.63,-4.486,-2.32][Math.floor(slot/4)]
    const yaw=fixtureYaw(item,slot,pieces?.[slot]?.turns,pieces?.[slot]?.angle)
    const f:Fixture={x,z,yaw,item,slot,seats:[]}
    function seat(dx:number,dz:number,turn:number,height:number) {
      f.seats.push({...local(f,dx,dz),yaw:yaw+turn,height,slot,id:slot+'-'+f.seats.length})
    }
    if(item==='bistro'||item==='communal') {
      for(const side of [-1,1]) for(const k of item==='communal'?[-.355,.355]:[0])
        seat(k,side*.603,side>0?Math.PI:0,.48)
    } else if(item==='stool') {
      seat(0,-.335,0,.74)
    } else if(item==='bench'||item==='sofa') {
      for (const dx of item==='bench'?[-.51,0,.51]:[-.307,.307]) seat(dx,-.307,0,.465)
    }
    fixtures.push(f)
  })
  return fixtures
}
