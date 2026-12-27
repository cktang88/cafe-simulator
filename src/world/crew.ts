import * as T from 'three'
import type {Employee,Game,Order,Product} from '../sim'
import {drinkStation} from '../sim/equipment'
import {planStaff,ringing} from '../sim/service'
import {activeCup,cupRecipe,cupRequest} from './activeCup'
import {finishCup,type FinishingCup} from './carryOrder'
import {assembleAtBar,bakeSlot,needsWand,usesBlender,toolTask,type ToolTask} from './servicePoints'
import {batch,cyl,dispose,lathe,line,mat} from './build'
import {drinkBlend,hex} from './drinkLiquid'
import type {Work} from './people'
import {tray,bowl,frontBowl,whiskTip,whiskAxis} from './workPose'
import {packingTools} from './packingTools'
import {coldTools} from './coldTools'
import {setupTools} from './setupTools'
import type {Pose} from './seating'

export type CrewJob={at:Pose;work:Work;ticket?:string;product?:Product;task?:ToolTask;finish?:FinishingCup;assistant?:string}
const front=(x:number,yaw=0):Pose=>({x,z:.994,yaw:Math.PI+yaw})
const near=(p:Pose)=>({...p,z:.833})
const till=near(front(.814,-.11))
// Stay inside the 1.97 m end of the staff aisle. Angle the last
// pickup to the right to reach the tray beside the end glazing.
const shelves=[front(1.448,.114),front(1.798,.114),front(1.953,-.137)].map(near)
const pastry=shelves[0]
export const pastryPlace=(task?:ToolTask)=>task?.pack?shelves[task.pack.slot%3]:pastry
// On the single and double machines the grinder and wand are only
// 594 and 810 mm apart. Dose, pull and steam from one stance. On the
// triple, take half a step over to the far wand.
const compact=[front(-1.587),front(-2.14,-.31),front(-1.033,.32)]
const wide=[front(-1.817),front(-2.37,-.31),front(-1.272,.04)]
const bar=[compact.map(near),wide.map(near)]
// The bowl rests on the 94 cm bench, clear of its front edge by 24 mm.
const tea=[{x:.165,z:3.215,yaw:0},{x:.876,z:2.99,yaw:0},{x:-.739,z:2.99,yaw:-.16}]
const blending=[{x:-.765,z:3.215,yaw:-.06},tea[0],tea[1]]

// A lone barista finishes the last pastry and walks away before
// drink setup begins. Keep that choice even if a second employee
// clocks in during the drink. Older orders may overlap shot and pack.
function packedFirst(order:Order){
  if(!order.bar)return false
  let last=-Infinity,first=Infinity
  for(const j of order.bar){
    if(j.tool==='pack')last=Math.max(last,j.to)
    else first=Math.min(first,j.from)
  }
  return Number.isFinite(last)&&Number.isFinite(first)&&first>last+.05
}

// Walk to the right station as the owner considers a ticket. A forecast
// never takes stock or starts service. The actual assignment has priority.
export function crewJobs(g:Game,staff:Employee[],recent:Map<string,CrewJob>,position?:(id:string)=>Pose|undefined) {
  const jobs=new Map<string,CrewJob>()
  if(!staff.length)return jobs
  const taken=new Set<Pose>()
  const clear=(p:Pose)=>{
    for(const q of taken)if(Math.hypot(p.x-q.x,p.z-q.z)<.5)return false
    return true
  }
  const triple=g.equipment.espresso.level===2
  const coffee=bar[Number(triple)]
  const preview=planStaff(g,true)
  const active=staff.map(employee=>{
    const next=preview.find(p=>p.employee===employee)
    const order=g.orders.find(o=>o.assigned===employee.id&&o.status==='making'||ringing(o,employee.id))??next?.order
    return {employee,order,register:next?.register||!!order&&ringing(order,employee.id)}
  })
  active.sort((a,b)=>Number(b.register)-Number(a.register)||Number(!!b.order?.assigned)-Number(!!a.order?.assigned)||
    (a.order?.startedAt??Infinity)-(b.order?.startedAt??Infinity))
  // A second pair of free hands can bag a pastry at the case while a
  // shot runs. Never pull the cashier off a live payment or a forecast.
  const free=active.find(a=>!a.order&&a.employee.role==='cashier')
    ??active.find(a=>!a.order&&a.employee.role==='all-rounder')
  const mixed=active.find(a=>a.order?.bar?.some(j=>j.tool==='pack')&&
    a.order.bar.some(j=>j.tool!=='pack')&&!packedFirst(a.order))?.order
  const pack=mixed?.bar?.find(j=>j.tool==='pack'&&j.to>g.time)??mixed?.bar?.findLast(j=>j.tool==='pack')
  if(free&&mixed&&pack){
    const product=cupRecipe(g,mixed,pack.cup)
    const task=toolTask(g,mixed,pack,product),at=pastryPlace(task)
    jobs.set(free.employee.id,{at,work:'tend',product,ticket:mixed.id,task})
    taken.add(at)
  }
  const onBench=()=>position&&active.find(a=>{
    if(a.order||a.employee.role!=='all-rounder'||jobs.has(a.employee.id))return false
    const p=position(a.employee.id)
    return p&&Math.hypot(p.x-tea[0].x,p.z-tea[0].z)<.15&&Math.cos(p.yaw)>.925
  })
  for(const {employee,order,register} of active){
    if(!order)continue
    if(register){
      const task:ToolTask|undefined=order.till&&order.checkoutAt?
        {tool:'till',from:order.till.start,to:order.checkoutAt,lane:0,level:0}:undefined
      jobs.set(employee.id,{at:till,work:'cash',ticket:order.id,task})
      taken.add(till)
      continue
    }
    let job=activeCup(order,g.time)
    const bag=order.bar?.find(j=>j.tool==='pack')
    if(!job&&bag&&order.bar?.every(j=>j.tool==='pack'))job=order.bar.at(-1)
    const solo=packedFirst(order)
    if(bag&&!solo&&order.bar?.some(j=>j.tool!=='pack')){
      // The bag can be picked up after the drinks if no colleague can
      // help. Avoid a metre-long dash away from a running machine.
      const drinks=order.bar!.filter(j=>j.tool!=='pack')
      if(job?.tool==='pack')job=drinks.find(j=>j.from<=g.time&&g.time<j.to)
        ??drinks.find(j=>j.from>=g.time)
      if((order!==mixed||!free)&&!drinks.some(j=>j.to>g.time))job=bag
    }
    // Move into position during setup or while the next tool is busy.
    // Never show a prepared drink or start a machine ahead of its slot.
    const stage=job?.tool==='stage'?job:undefined
    const setup=!job||!!stage
    if(setup&&order.bar){
      let next
      for(const step of order.bar){
        if(step.from<g.time||step.tool==='stage'||step.tool==='pack'||job&&step.cup!==job.cup)continue
        if(!next||step.from<next.from)next=step
      }
      if(next)job=next
    }
    // If no one is covering the display, face the correct tray while
    // the guest is still deciding. Then use the full transit interval
    // for the walk to the drink instead of replaying a completed pack.
    let forecast
    if(!order.assigned&&!free){
      for(const item of order.items){
        const p=g.products.find(q=>q.id===item.productId)
        if(p?.category==='bakery'){forecast=p;break}
      }
    }
    const last=order.bar?.length?order.bar.reduce((a,b)=>a.to>b.to?a:b):undefined
    const product=forecast??cupRecipe(g,order,job?.cup??last?.cup??0)
    const packing=job?.tool==='pack'?toolTask(g,order,job,product):undefined
    if(packing&&solo)packing.to=job!.to
    let places:Pose[]
    // With a wide machine, cross to the outer wand while the shot
    // runs. Stay there to finish and pour the drink.
    const wand=triple&&order.bar?.some(j=>j.cup===(job?.cup??0)&&
      (j.tool==='steam'&&!j.lane||j.tool==='group'&&j.lane===2))
    const pouring=wand?[coffee[2],coffee[0],coffee[1]]:coffee
    const hot=product&&needsWand(product)&&(!order.assigned||!!order.bar)
    switch(job?.tool){
      case 'pack':places=[pastryPlace(packing),till,coffee[1]];break
      case 'grind':places=coffee;break
      case 'group':case 'steam':places=pouring;break
      case 'blend':places=blending;break
      case 'assemble':places=product&&usesBlender(product)?blending:
        product&&assembleAtBar(order,job.cup,product)?pouring:tea;break
      case 'whisk':places=hot?pouring:tea;break
      case 'filter':case 'tea':places=tea;break
      default:{
        const rear=product?.temp&&!hot&&(drinkStation(product)==='prep'||product.base==='frappe'||product.base==='filter'&&!!order.bar)
        places=product&&usesBlender(product)?blending:rear?tea:product?.temp?pouring:[pastry,till,coffee[1]]
      }
    }
    if(places===coffee&&order.assigned&&!order.bar)places=triple?wide:compact
    if(forecast)places=[shelves[bakeSlot(g,forecast)%3],till,coffee[1]]
    const at=places.find(clear)!
    // A running machine already has its own vessel. Only a finishing
    // gesture carries a tray. Legacy jobs retain their original poses.
    const staging=setup&&job&&job.tool!=='pack'
    const mixing=at===places[0]&&job?.tool==='whisk'&&!job.lane||at===tea[0]&&!order.bar
    let work:Work
    if(staging||job?.tool==='pack'&&at===places[0])work='tend'
    else if(!product?.temp)work='cash'
    else if(!order.assigned)work='idle'
    else if(mixing)work='mix'
    else work=job&&job.tool!=='finish'?'tend':'brew'
    const step=stage??(!staging?job:undefined)
    const task=work==='tend'&&step&&at===places[0]?packing??toolTask(g,order,step,product):undefined
    const finish:FinishingCup|undefined=work==='brew'?{
      shop:{brand:g.brand,decor:g.decor},
      request:{takeaway:order.takeaway,chairs:order.chairs},
      modifier:cupRequest(order,job?.cup??last?.cup??0),
      side:at.z<2||at.x<-.4?1:-1,
    }:undefined
    const duty={at,work,product,ticket:order.id,task,finish}
    // A coworker already at the rear bench can finish the short prep
    // steps while the lead stays on the bar. Give back both hands on
    // the next booked order, payment or pastry. Never summon an idle
    // person from across the room for an otherwise unattended booking.
    if(at===tea[0]&&places===tea&&position&&order.bar&&order.assigned===employee.id){
      const lead=position(employee.id)
      const spare=lead&&Math.hypot(lead.x-at.x,lead.z-at.z)>.5&&onBench()
      if(spare){
        taken.add(at)
        const side=coffee.find(clear)!
        jobs.set(spare.employee.id,duty)
        jobs.set(employee.id,{at:side,work:'idle',ticket:order.id,assistant:spare.employee.id})
        taken.add(side)
        continue
      }
    }
    jobs.set(employee.id,duty)
    taken.add(at)
  }
  // A cashier reads the next ticket aloud. A free barista can move
  // toward the first ingredient while the payment goes through.
  const next=active.find(a=>a.register)?.order
  const helper=next&&staff.find(e=>e.role==='barista'&&!jobs.has(e.id))
  if(helper){
    const p=cupRecipe(g,next!,0)
    const at=p?.temp?usesBlender(p)&&!p.ingredients.beans?blending[0]:drinkStation(p)==='prep'&&!needsWand(p)?tea[0]:coffee[0]:pastry
    const covered=at===tea[0]&&onBench()
    if(clear(at)&&!covered){
      jobs.set(helper.id,{at,work:'idle'})
      taken.add(at)
    }
  }
  for(const {id} of staff){
    const prior=recent.get(id)
    if(!jobs.has(id)&&prior&&clear(prior.at)){
      jobs.set(id,prior)
      taken.add(prior.at)
    }
  }
  for(const {id,role} of staff){
    if(jobs.has(id))continue
    const preferred=role==='cashier'?till:role==='barista'?coffee[0]:tea[0]
    const at=[preferred,till,coffee[0],tea[0]].find(clear)!
    jobs.set(id,{at,work:at===till&&g.orders.length?'cash':'idle'})
    taken.add(at)
  }
  return jobs
}

// Sample service time before posing, then attach only the prop the
// hands are ready to hold. The isolated rig study uses the same path.
export function beginDuty(root:T.Group,job:CrewJob|undefined,time:number,sample=time){
  const data=root.userData
  data.work=job?.work??'idle'
  data.workTime=sample
  // The old whisk pose keeps fading for a few frames. Preserve its
  // own worktop height as the other hand reaches for the wand.
  if(job?.work==='mix')data.frontBowl=job.at.z<2
  const task=job?.task
  data.handTask=job&&task&&(task.pack?time>=task.from-.11:time>=task.from&&time<task.to)&&
    Math.cos(root.rotation.y-job.at.yaw)>.961?task:undefined
}

export function equipDuty(root:T.Group,job?:CrewJob,held?:T.Group){
  const {work,workBlend,whiskOffset}=root.userData
  const p=job?.product
  const {handBlend,pastry,measure,setup}=root.userData
  if(setup&&job?.task?.setup&&handBlend>=.99){
    const prep=job.task.setup
    const key=prep.milk?(prep.oat?'Oat milk':'Whole milk'):'Check '+prep.order.id
    if(held?.name!==key){
      if(held)dispose(held)
      held=setupTools(prep,key)
      root.add(held)
    }
    held.userData.follow(setup)
    return held
  }
  if(measure&&job?.task?.cup&&p&&handBlend>=.99){
    const {ice}=job.task,key=ice?'scoop-'+ice:'pitcher-'+p.id
    if(held?.name!==key){
      if(held)dispose(held)
      held=coldTools(job.task,key)
      root.add(held)
    }
    held.userData.follow(measure)
    return held
  }
  if(pastry&&job?.task?.pack&&p&&handBlend>=.99){
    const {brand,toGo}=job.task.pack
    if(held?.name!=='pack-'+p.id||held.userData.toGo!==toGo){
      if(held)dispose(held)
      held=packingTools(p,brand,toGo)
      root.add(held)
    }
    held.userData.follow(pastry)
    return held
  }
  if(job&&(work==='mix'||work==='brew'&&job.finish)&&workBlend>=.89&&p?.temp){
    const finish=job.finish
    if(held?.name!==work+'-'+p.id||held.userData.ticket!==job.ticket||
      held.userData.modifier!==finish?.modifier||held.userData.toGo!==finish?.request.takeaway){
      if(held)dispose(held)
      held=crewVessel(p,finish)
      held.userData.ticket=job.ticket
      held.userData.modifier=finish?.modifier
      held.userData.toGo=finish?.request.takeaway
      root.add(held)
    }
    if(work==='mix'&&whiskOffset){
      held.position.copy(root.userData.frontBowl?frontBowl:bowl)
      held.getObjectByName('Bamboo whisk')?.position.copy(whiskOffset)
    }
    return held
  }
  if(held)dispose(held)
}

// The rig solver targets the two edges of the tray or mixing bowl. Build
// only the vessel currently in use after both hands have reached the prop.
export function crewVessel(p:Product,finish?:FinishingCup){
  const root=new T.Group()
  root.name=(finish?'brew-':'mix-')+p.id
  if(finish){
    root.position.copy(tray)
    lathe(root,mat(0x805033,.39),[[0,-.008],[.08,-.008],[.099,.002],[.097,.008],[.076,0],[0,0]],24)
    finishCup(root,p,finish)
  }else{
    const glaze=mat(0xe8ddc3,.19),liquid=mat(hex(drinkBlend(p).top),.3)
    root.position.copy(bowl)
    lathe(root,glaze,[[.037,0],[.04,.004],[.04,.011],[.065,.023],[.074,.042],[.076,.095],[.07,.095],[.068,.069]],24)
    cyl(root,liquid,0,.078,0,.071,.004,.071,22)
    // Batch the bowl and whisk independently so the bowl stays planted.
    batch(root)
    const tool=new T.Group()
    tool.name='Bamboo whisk'
    root.add(tool)
    const shaft=new T.Group(),bamboo=mat(0xd8ad6f,.51)
    tool.add(shaft)
    shaft.position.copy(whiskTip)
    shaft.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),whiskAxis)
    cyl(shaft,bamboo,0,.111,0,.011,.141,.012,14)
    if(p.category==='matcha'){
      const binding=mat(0x463125,.82)
      cyl(shaft,binding,0,.046,0,.0118,.005,.0118,14)
      for(let i=0;i<18;i++){
        const a=i*Math.PI/9,x=Math.sin(a),z=Math.cos(a)
        line(shaft,bamboo,[[.016*x,0,.016*z],[.02*x,.013,.02*z],
          [.017*x,.025,.017*z],[.01*x,.045,.01*z]],.00125,4,6)
      }
    }else cyl(shaft,bamboo,0,.021,0,.006,.043,.011,10)
    batch(tool)
    return root
  }
  return batch(root)
}
