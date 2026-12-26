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

export type LayoutTurns=ReadonlyArray<{turns:number}|null>

// The drawings have the front windows at the top, so screen +y is world +z.
export function fixtureYaw(item:string,slot:number,turns=0) {
  const face=slot%4===3?-Math.PI/2:slot%4===0?Math.PI/2:0
  const initial=item==='bistro'||item==='communal'?(slot%2?.18:-.24)
    :item==='stool'?-Math.PI/2:face
  return initial+turns*Math.PI/2
}
export function symbolAngle(item:string,slot:number,turns=0){
  // The circular table stamp has its two chairs on the horizontal axis.
  return (item==='bistro'?90:0)-fixtureYaw(item,slot,turns)*180/Math.PI
}

export function seating(layout:(string|null)[],pieces?:LayoutTurns) {
  const fixtures:Fixture[]=[]
  layout.forEach((item,slot)=>{
    if(!item)return
    const x=[-3.63,-1.537,1.537,3.63][slot%4]
    const z=[-6.63,-4.486,-2.32][Math.floor(slot/4)]
    const yaw=fixtureYaw(item,slot,pieces?.[slot]?.turns)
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
