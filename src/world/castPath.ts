import {pickupMark} from './orderView'
import {planters,type Greenery} from './planting'
import { benchSpan, local, seating, type Point, type Pose, type Seat, type LayoutTurns } from './seating'

export const distance=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.z-a.z)
export const entry={x:-.334,z:-7.67}, exit={x:.334,z:-7.67}
// Leave the right-hand lane clear for pickup. Offset the second guest
// far enough to leave a crossing between them and the person paying.
// Diners with trays use it to reach the tables left of the queue.
const waiting=[-.405,-.202,-.341,-.266,-.319,-.171,-.308]
export const lane=(i:number):Pose=>i===0?{x:0,z:-.88,yaw:0}:
  {x:waiting[(i-1)%waiting.length],z:-1.16-i*.674,yaw:i===1?.242:i%2?.124:-.047}

type Obstacle=Point&{c:number;s:number;w:number;d:number;r:number;slot:number}
const cols=93, rows=70, count=cols*rows, clearance=.202
const directions=[1,-1,cols,-cols,cols+1,cols-1,1-cols,-cols-1]

function approachCost(a:Point,b:Point) {
  return (a.x-b.x)**2 + (a.z-b.z)**2
}

// Everything that persists over a shift is sampled once. New destinations or
// congested aisles can request a route without raycasting the detailed room.
export class FloorRoutes {
  private fixtures:Obstacle[]=[]
  private points:Point[]=[]
  private free=new Uint8Array(count)
  private queue=new Uint16Array(count)
  private parent=new Int16Array(count)
  private access=new Map<string,Point>()

  constructor(layout:(string|null)[],pieces?:LayoutTurns,foliage:Greenery='garden') {
    for(const pot of planters(foliage)){
      this.fixtures.push({x:pot.x,z:pot.z,r:pot.radius,c:1,s:0,w:0,d:0,slot:-2})
    }
    const fixtures=seating(layout,pieces)
    for(const f of fixtures) {
      const add=(p:Pose,r:number,w=0,d=0)=>this.fixtures.push({
        x:p.x,z:p.z,r,w,d,c:Math.cos(p.yaw),s:Math.sin(p.yaw),slot:f.slot,
      })
      const offset=(z:number)=>({...local(f,0,z),yaw:f.yaw})
      if(f.item==='plant'||f.item==='lamp') add(f,f.item==='plant'?.32:.28)
      else if(f.item==='shelf')add(f,.01,.6,.18)
      else if(f.item==='bench'){
        const span=benchSpan(f,fixtures)
        add({...local(f,span.center,-.461),yaw:f.yaw},.012,span.width*.5,.354)
        add(offset(.328),.322)
      }else if(f.item==='sofa'){
        add(offset(-.395),.015,.789,.312)
        add(offset(.328),.322)
      }else{
        if(f.item==='communal')add(f,.006,.709,.36)
        if(f.item==='bistro')add(f,.369)
        if(f.item==='stool')add(offset(.062),.01,.6,.22)
        // Use the seat hoop's centerline. A padded radius here can close
        // an entire row of the grid between two angled four-tops, even
        // before applying the guest's own 202 mm clearance.
        for(const chair of f.seats)add(chair,.208)
      }
    }
    for(let i=0;i<count;i++){
      const p={x:(i%cols-46)*.101,z:-7.719+Math.floor(i/cols)*.099}
      this.points.push(p)
      this.free[i]=this.clear(p)?1:0
    }
    // A fully packed layout can leave isolated pockets against a wall.
    // Only offer approach points reachable from the public aisle.
    this.flood(this.closest(entry),-1,[])
    for(let i=0;i<count;i++) if(this.parent[i]<0)this.free[i]=0
  }

  // Keep the centre aisle open for people who still need to pay. Narrow
  // the waiting area if a lounge chair or rotated table faces the pass.
  atPass(place:number):Pose{
    if(!place)return pickupMark
    const z=-1.49-(place-1)*.623
    for(const x of [1.14,.94,.78,.63,.51,.402]){
      if(this.clear({x,z},.235))return {x,z,yaw:-.24-.05*(place%3)}
    }
    return {x:.34,z,yaw:-.2}
  }

  clear(p:Point,r=clearance,slot=-1) {
    if(Math.abs(p.x)>4.661 || p.z< -7.721 || p.z>-.824)return false
    for(const b of this.fixtures) {
      if(b.slot===slot)continue
      const dx=p.x-b.x,dz=p.z-b.z
      if(Math.abs(dx)>1.4 || Math.abs(dz)>1.4)continue
      const x=Math.max(0,Math.abs(dx*b.c-dz*b.s)-b.w)
      const z=Math.max(0,Math.abs(dx*b.s+dz*b.c)-b.d)
      if(x*x+z*z<(r+b.r)**2)return false
    }
    return true
  }

  private straight(a:Point,b:Point,avoid:Point[],slot=-1) {
    const steps=Math.ceil(distance(a,b)/.075)
    for(let i=1;i<steps;i++){
      const t=i/steps,p={x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z)}
      if(!this.clear(p,.204,slot) || avoid.some(q=>approachCost(q,p)<.215))return false
    }
    return true
  }

  private closest(point:Point) {
    let best=Infinity, nearest=-1
    for(let i=0;i<count;i++){
      if(!this.free[i])continue
      const d=approachCost(this.points[i],point)
      if(d<best){best=d;nearest=i}
    }
    return nearest
  }

  // A chair is approached from the side, followed by a short turn and
  // lowering onto its cushion. No walk target lies inside the tabletop.
  beside(seat:Seat) {
    if(this.access.has(seat.id))return this.access.get(seat.id)!
    let best=Infinity, target:Point|undefined
    for(let i=0;i<count;i++) {
      if(!this.free[i])continue
      const p=this.points[i]
      const d=approachCost(p,seat)
      if(d>.95 || d<.1936)continue
      const depth=(p.x-seat.x)*Math.sin(seat.yaw)+(p.z-seat.z)*Math.cos(seat.yaw)
      if(depth<-.27 || !this.straight(p,seat,[],seat.slot))continue
      const cost=d+Math.abs(depth-.062)*.72+Math.abs(p.x)*.043
      if(cost<best){best=cost;target=p}
    }
    target??=this.points[this.closest(seat)]
    this.access.set(seat.id,target)
    return target
  }

  private flood(first:number,last:number,avoid:Point[]) {
    const {parent,queue,points}=this
    parent.fill(-1)
    for(const p of avoid) for(let i=0;i<count;i++){
      if(approachCost(points[i],p)<.215)parent[i]=-2
    }
    parent[first]=first
    if(last>=0 && first!==last)parent[last]=-1
    let start=0,end=1
    queue[0]=first
    while(start<end && (last<0 || parent[last]===-1)){
      const i=queue[start++], p=points[i]
      for(const dir of directions){
        const j=i+dir
        if(!this.free[j] || parent[j]!==-1 || Math.abs(points[j].x-p.x)>.11)continue
        if(Math.abs(dir)>1 && Math.abs(dir)!==cols) {
          const dx=points[j].x>p.x?1:-1
          if(!this.free[i+dx] || !this.free[j-dx])continue
        }
        queue[end++]=j
        parent[j]=i
      }
    }
  }

  // Eight-neighbor breadth-first search, followed by straight-line culling.
  // Long runs through the center aisle ordinarily need no graph search.
  route(a:Point,b:Point,avoid:Point[]=[]):Point[] {
    if(this.straight(a,b,avoid))return [b]
    const first=this.closest(a), last=this.closest(b)
    const {parent,points}=this
    this.flood(first,last,avoid)
    if(parent[last]<0)return avoid.length?this.route(a,b):[]
    const reverse=[b]
    for(let i=last;i!==first;i=parent[i])reverse.push(points[i])
    const path:Point[]=[]
    let from=a
    for(let i=reverse.length-1;i>=0;i--){
      while(i>0 && this.straight(from,reverse[i-1],avoid))i--
      path.push(reverse[i])
      from=reverse[i]
    }
    return path
  }
}
