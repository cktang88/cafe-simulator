import * as T from 'three'
import type {Employee,Game,Product} from '../sim'
import {drinkStation} from '../sim/equipment'
import {planStaff} from '../sim/service'
import {batch,cyl,lathe,line,mat,rod} from './build'
import {drinkBlend,hex} from './drinkLiquid'
import type {Work} from './people'
import type {Pose} from './seating'

export type CrewJob={at:Pose;work:Work;ticket?:string;product?:Product}
const front=(x:number,yaw=0):Pose=>({x,z:.994,yaw:Math.PI+yaw})
const till=front(.805,.48),milk=front(-.819,-.23),grinder=front(-2.856,-.37)
const coffee=[front(-1.57),front(-2.24),milk]
// The primary position places the rim between the palms at y=1.04 and
// clears the leading edge of the tea bench at z=3.475 by 24 mm.
const tea=[{x:.165,z:3.215,yaw:0},{x:.876,z:2.99,yaw:0},{x:-.574,z:2.99,yaw:0}]

// Walk to the right station as the owner considers a ticket. A forecast
// never takes stock or starts service. The actual assignment has priority.
export function crewJobs(g:Game,staff:Employee[],recent:Map<string,CrewJob>) {
  const jobs=new Map<string,CrewJob>()
  if(!staff.length)return jobs
  const taken=new Set<Pose>()
  const preview=planStaff(g,true)
  const active=staff.map(employee=>{
    const order=g.orders.find(o=>o.assigned===employee.id)
      ??preview.find(p=>p.employee===employee)?.order
    return {employee,order}
  })
  active.sort((a,b)=>Number(!!b.order?.assigned)-Number(!!a.order?.assigned))
  for(const {employee,order} of active){
    if(!order)continue
    const product=g.products.find(p=>p.id===order.items[0].productId)
    const rear=product?.temp&&(drinkStation(product)==='prep'||product.base==='frappe')
    const places=rear?tea:product?.temp?coffee:[till,milk,grinder]
    const at=places.find(p=>!taken.has(p))!
    const work:Work=!product?.temp?'cash':!order.assigned?'idle':at===tea[0]?'mix':'brew'
    jobs.set(employee.id,{at,work,product,ticket:order.id})
    taken.add(at)
  }
  for(const {id} of staff){
    const prior=recent.get(id)
    if(!jobs.has(id)&&prior&&!taken.has(prior.at)){
      jobs.set(id,prior)
      taken.add(prior.at)
    }
  }
  for(const {id,role} of staff){
    if(jobs.has(id))continue
    const preferred=role==='cashier'?till:role==='barista'?milk:grinder
    const at=[preferred,milk,till,grinder].find(p=>!taken.has(p))!
    jobs.set(id,{at,work:at===till&&g.orders.length?'cash':'idle'})
    taken.add(at)
  }
  return jobs
}

// The rig solver targets the two edges of the tray or mixing bowl. Build
// only the vessel currently in use after both hands have reached the prop.
export function crewVessel(work:'brew'|'mix',p:Product){
  const root=new T.Group(),glaze=mat(0xe8ddc3,.19)
  const liquid=mat(hex(drinkBlend(p).top),.3)
  root.name=work+'-'+p.id
  if(work==='brew'){
    root.position.set(-.05,1.332,.335)
    lathe(root,mat(0x805033,.39),[[0,-.008],[.08,-.008],[.099,.002],[.097,.008],[.076,0],[0,0]],24)
    if(p.temp==='hot'){
      lathe(root,glaze,[[.024,0],[.03,.002],[.04,.018],[.045,.049],[.045,.078],[.041,.078],[.04,.059]],20)
      line(root,glaze,[[.043,.061,0],[.066,.063,0],[.067,.032,0],[.04,.02,0]],.0048,6,8)
      cyl(root,liquid,0,.067,0,.042,.004,.042,18)
    }else{
      lathe(root,glaze,[[.03,0],[.034,.003],[.044,.129],[.046,.131],[.046,.134],[.041,.134]],20)
      cyl(root,liquid,0,.128,0,.043,.005,.043,18)
      rod(root,glaze,[0,.122,0],[-.026,.197,.012],.003,.003,8)
    }
  }else{
    root.position.set(-.025,.94,.36)
    lathe(root,glaze,[[.037,0],[.04,.004],[.04,.011],[.065,.023],[.074,.042],[.076,.095],[.07,.095],[.068,.069]],24)
    cyl(root,liquid,0,.078,0,.071,.004,.071,22)
    const bamboo=mat(0xd8ad6f,.51)
    rod(root,bamboo,[.022,.074,0],[.114,.146,0],.005,.009,12)
    if(p.category==='matcha')for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      rod(root,bamboo,[.024+.009*Math.sin(a),.076,.014*Math.cos(a)],[.05,.095,0],.0017,.0013,5)
    }
  }
  return batch(root)
}
