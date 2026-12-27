import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,hire,openDay,tick} from '../sim'
import {arrive} from '../sim/customers'
import {liveShift} from '../management/liveShift'
import {barPlan,type BarJob} from '../sim/barFlow'
import * as T from 'three'
import {beginDuty,crewJobs,crewVessel,equipDuty} from './crew'
import {carryOrder} from './carryOrder'
import {dispose} from './build'
import {barY} from './servicePoints'
import {SetupMotion} from './setupMotion'
import {counterPlan} from './counterPlan'
import {planDisplay} from './retailPlan'
import {StationMotion} from './stationMotion'
import {activeCup,staffStep} from './activeCup'

test('a mixed ticket follows the cup in hand while the other draws down',()=>{
  const g=createGame(1)
  openDay(g)
  const o=g.orders[0]
  const employee=g.staff[0]
  o.status='making'
  o.assigned=employee.id
  o.modifier=''
  o.items=['green-tea-hot','smoothie-iced'].map(id=>({...o.items[0],productId:id,qty:1}))
  o.bar=barPlan(g,o,employee.id,6).bar
  const job=()=>crewJobs(g,[employee],new Map()).get(employee.id)!
  const active=(kind:string,cup:number)=>{
    const action=o.bar!.find(j=>j.tool===kind&&j.cup===cup)!
    g.time=action.from+.01
    return job()
  }
  assert.equal(active('assemble',0).product?.id,'green-tea-hot')
  const first=staffStep(o,g.time)
  assert.equal(active('assemble',1).product?.id,'smoothie-iced')
  assert.notEqual(first,staffStep(o,g.time))
  assert.equal(activeCup(o,g.time)?.cup,1)
  // The first automatic process keeps running in the background.
  assert.equal(active('finish',1).work,'brew')
  assert.equal(active('finish',0).product?.id,'green-tea-hot')
  o.status='ready'
  assert.equal(staffStep(o,g.time),'')
})

test('back-to-back measures in the same glass switch from liquid to ice',()=>{
  const g=createGame(1)
  openDay(g)
  const o=g.orders[0],employee=g.staff[0]
  o.status='making'
  o.assigned=employee.id
  o.modifier=''
  o.items=[{...o.items[0],qty:1,productId:'lemonade-iced'}]
  o.bar=barPlan(g,o,employee.id,4).bar
  const [first,second]=o.bar.filter(j=>j.tool==='assemble')
  assert.equal(first.lane,second.lane)
  assert.equal(first.to,second.from)
  assert.notEqual(staffStep(o,first.from),staffStep(o,first.to))
  const ice=(t:number)=>{
    g.time=t
    return crewJobs(g,[employee],new Map()).get(employee.id)!.task?.ice
  }
  assert.equal(ice(first.from),0)
  assert.equal(ice(first.to),10)
})

test('a fresh smoothie is blended at the rear and then carried, and a whisked bowl plants on its worktop',()=>{
  for(const id of ['smoothie-iced','matcha-hot','matcha-iced','chai-hot','filter-hot']){
    const g=createGame(4)
    openDay(g)
    const o=g.orders[0]
    const employee=g.staff[0]
    o.status='making'
    o.assigned=employee.id
    o.items=[{...o.items[0],productId:id,qty:1}]
    o.bar=barPlan(g,o,employee.id,5).bar
    for(const j of o.bar){
      g.time=j.from+.01
      const job=crewJobs(g,[employee],new Map()).get(employee.id)!
      assert.equal(job.work,j.tool==='whisk'?'mix':j.tool==='finish'?'brew':'tend')
      if(j.tool==='blend')assert(job.at.x<-.7&&job.at.z>2.9)
      if(j.tool==='whisk'&&id==='matcha-iced')assert.equal(job.at.x,.165)
      if(j.tool==='stage'){
        assert.equal(job.task?.tool,'stage')
        assert(job.task.setup&&!job.task.cup&&!job.task.pack)
      }
      if(id==='matcha-hot'||id==='chai-hot')assert(job.at.z<1.2,'stage near the wand')
      if(j.tool==='filter')assert(job.at.z>2.9)
      if(j.tool==='grind'||j.tool==='steam')assert(job.at.z<1.2)
    }
  }
})

test('a cashier stays at the physical till while a teammate takes a paid drink to the machine',()=>{
  const g=createGame(164)
  hire(g,'jo');hire(g,'mei')
  openDay(g)
  arrive(g)
  const [first,second]=g.orders
  const team=g.staff.filter(e=>e.hired)
  const jobs=()=>crewJobs(g,team,new Map())
  const till=jobs().get('mei')!
  assert.equal(till.work,'cash')
  assert.equal(till.ticket,first.id)
  tick(g,1.5)
  assert.equal(liveShift(g).assignments.find(a=>a.person.id==='mei')!.order,first)
  assert.deepEqual(jobs().get('mei')!.at,till.at)
  tick(g,(first.checkoutAt!-g.time+.06)/1.5)
  const now=jobs()
  assert.equal(now.get('mei')!.ticket,second.id)
  assert.deepEqual(now.get('mei')!.at,till.at)
  assert.equal(now.get('jo')!.ticket,first.id)
  assert.notEqual(now.get('jo')!.work,'cash')
  const view=liveShift(g).assignments
  assert.equal(view.find(a=>a.person.id==='jo')!.order,first)
  assert.equal(view.find(a=>a.person.id==='mei')!.order,second)
})
test('a helper works the case as a shot runs and yields to a new till payment',()=>{
  const g=createGame(164)
  hire(g,'jo');hire(g,'mei')
  openDay(g)
  const o=g.orders[0]
  g.orders=[o]
  o.status='making'
  o.assigned='jo'
  o.modifier=''
  o.items=['cappuccino-hot','croissant'].map(productId=>({...o.items[0],productId,qty:1}))
  o.bar=barPlan(g,o,'jo',4).bar
  const team=g.staff.filter(e=>e.hired)
  const jobs=()=>crewJobs(g,team,new Map())
  const pack=o.bar.find(j=>j.tool==='pack')!
  g.time=pack.from+.01
  assert(o.bar.some(j=>j.tool==='group'&&j.from<=g.time&&g.time<j.to))
  assert(jobs().get('jo')!.at.x< -1)
  assert.equal(jobs().get('jo')!.product?.id,'cappuccino-hot')
  assert.equal(jobs().get('mei')!.product?.id,'croissant')
  assert(jobs().get('mei')!.at.x>1.25)
  assert.equal(jobs().get('mei')!.work,'tend')
  arrive(g)
  const q=g.orders[1]
  q.till={id:'mei',start:g.time}
  q.checkoutAt=g.time+.5
  assert.equal(jobs().get('mei')!.ticket,q.id)
  assert.equal(jobs().get('mei')!.work,'cash')
  assert(jobs().get('mei')!.at.x<1)
  assert(jobs().get('jo')!.at.x< -1)
  g.time=Math.max(...o.bar.map(j=>j.to))+.01
  assert(jobs().get('jo')!.at.x>1.25)
  assert.equal(jobs().get('jo')!.product?.id,'croissant')
})

test('the three-group operator moves to the wand during extraction',()=>{
  const g=createGame(4)
  g.equipment.espresso.level=2
  openDay(g)
  const o=g.orders[0]
  o.status='making'
  o.assigned='jo'
  o.modifier=''
  o.items=[{...o.items[0],productId:'latte-hot',qty:1}]
  o.bar=barPlan(g,o,'jo',5).bar
  const x=(tool:string)=>{
    g.time=o.bar!.find(j=>j.tool===tool)!.from+.01
    return crewJobs(g,[g.staff.find(e=>e.id==='jo')!],new Map()).get('jo')!.at.x
  }
  assert(x('grind')<x('group'))
  assert.equal(x('group'),x('steam'))
  assert.equal(x('steam'),x('finish'))
})

test('icing an espresso and closing a smoothie stay within a single working stance',()=>{
  for(const id of ['latte-iced','smoothie-iced']){
    const g=createGame(4)
    openDay(g)
    const o=g.orders[0],worker=g.staff[0]
    o.status='making'
    o.assigned=worker.id
    o.modifier=''
    o.items=[{...o.items[0],productId:id,qty:1}]
    o.bar=barPlan(g,o,worker.id,5).bar
    const stops=o.bar.map(j=>{
      g.time=j.from+.01
      return crewJobs(g,[worker],new Map()).get(worker.id)!.at
    })
    for(const pose of stops)assert.deepEqual(pose,stops[0])
  }
})

test('packing follows a paid bake through the handoff margin without replaying on merchandise',()=>{
  const g=createGame(3)
  openDay(g)
  const o=g.orders[0],employee=g.staff[1]
  o.assigned=employee.id
  o.status='making'
  o.takeaway=true
  const start=o.startedAt=g.time
  const job=()=>crewJobs(g,[employee],new Map()).get(employee.id)!
  for(const productId of ['croissant','mug']){
    g.time=start
    o.items=[{...o.items[0],productId,qty:1}]
    o.bar=barPlan(g,o,employee.id,2).bar
    o.readyAt=start+2
    for(const t of [.15,.51,1.24]){
      g.time=start+t
      const task=job().task
      if(productId==='mug')assert(!task)
      else{
        assert.equal(task?.pack?.base,productId)
        assert(task?.pack?.toGo)
        assert(task.to>o.bar[0].to&&task.from===start&&task.to<=o.readyAt)
      }
    }
  }
})

test('tongs lift each bake from its stocked tray and clear the shelf before descending',()=>{
  const g=createGame(3),employee=g.staff[1]
  openDay(g)
  for(const p of g.products.filter(p=>p.category==='bakery')){
    p.enabled=true
    p.stock=1
  }
  const {trays}=counterPlan(planDisplay(g,'none'))
  const root=new T.Group(),motion=new StationMotion()
  const o=g.orders[0]
  o.assigned=employee.id
  o.status='making'
  const slots=new Set<number>()
  for(const [i,line] of trays.entries()){
    if(!line)continue
    o.items=[{...o.items[0],productId:line.product.id,qty:1}]
    o.bar=barPlan(g,o,employee.id,2).bar
    const {at,task}=crewJobs(g,[employee],new Map()).get(employee.id)!
    assert.equal(task?.pack?.slot,i)
    assert(at.x<1.97,'reachable through the staff aisle')
    slots.add(i)
    root.position.set(at.x,0,at.z)
    root.rotation.y=at.yaw
    for(const t of [0,.14,.24,.36,.42,.5,.62,.78]){
      assert(motion.at(root,task!,t,1))
      const center=root.localToWorld(motion.pastry.food.clone())
      const shelf=1.206+(i>=3?.241:0)
      if(t===0){
        assert(Math.abs(center.x-(1.405+.35*(i%3)))<.05)
        assert(Math.abs(center.y-shelf)<.04)
      }
      if(center.z<.349)assert(center.y>shelf)
    }
  }
  assert.equal(slots.size,6)
})

test('a lone barista picks the bake first, then uses the entire walk to set up the drink',()=>{
  for(const bakeryFirst of [true,false]){
    const g=createGame(164)
    hire(g,'jo')
    openDay(g)
    const o=g.orders[0]
    g.orders=[o]
    o.modifier=''
    const list=['cookie','chai-hot']
    if(!bakeryFirst)list.reverse()
    o.items=list.map(productId=>({...o.items[0],productId,qty:1}))
    const team=g.staff.filter(e=>e.hired)
    const job=()=>crewJobs(g,team,new Map()).get('jo')!
    const approach=job().at
    o.status='making'
    o.assigned='jo'
    o.startedAt=g.time
    Object.assign(o,barPlan(g,o,'jo',4))
    o.readyAt=g.time+o.duration
    const pack=o.bar!.find(j=>j.tool==='pack')!
    assert.equal(pack.from,g.time)
    assert.equal(job().task?.to,pack.to)
    assert.deepEqual(job().at,approach)
    g.time=pack.to
    assert.equal(job().work,'tend')
    assert(!job().task)
    const setup=job().at
    assert(setup.x< -1)
    g.time=o.bar!.find(j=>j.tool==='steam')!.from
    assert.deepEqual(job().at,setup)
    g.time=o.readyAt-.01
    assert.equal(job().product?.id,'chai-hot')
    assert.equal(job().work,'brew')
    assert.deepEqual(job().at,setup)
  }
})

test('set out the ordered milk before steaming or put the empty transfer glass on its mark',()=>{
  const g=createGame(1)
  openDay(g)
  const o=g.orders[0],employee=g.staff[0]
  o.status='making'
  o.assigned=employee.id
  o.modifier='Oat milk'
  o.items=['latte-hot','cortado-hot','lemonade-iced'].map(productId=>({...o.items[0],productId,qty:1,modifier:''}))
  const start=g.time
  o.bar=barPlan(g,o,employee.id,10).bar
  const job=()=>crewJobs(g,[employee],new Map()).get(employee.id)!
  const stage=o.bar.filter(j=>j.tool==='stage')
  assert.equal(stage.length,3)
  const root=new T.Group()
  for(const [i,j] of stage.entries()){
    g.time=(j.from+j.to)/2
    const work=job()
    const setup=work.task?.setup
    assert(setup&&!work.task?.cup)
    assert.equal(setup.oat,i===0)
    assert.equal(setup.milk,[210,55,0][i])
    if(i!==2)continue
    root.position.set(work.at.x,0,work.at.z)
    root.rotation.y=work.at.yaw
    beginDuty(root,work,start)
    assert(!root.userData.handTask)
    beginDuty(root,work,g.time)
    assert.equal(root.userData.handTask?.tool,'stage')
    const motion=new StationMotion()
    motion.at(root,work.task!,1,0)
    // The beaker may be staged alongside other drinks. Check the
    // handoff at the start of this particular cup's measured pour.
    const pour:BarJob=o.bar.find(step=>step.cup===j.cup&&step.tool==='assemble')!
    assert(pour.from>=j.to)
    g.time=pour.from
    const measure=job().task!.cup!
    const pass=root.localToWorld(motion.setup.cup)
    assert(pass.distanceTo(new T.Vector3(measure.x,measure.y,measure.z))<.00001)
  }
})

test('bottle clears the counter and the stream enters the pitcher through the open rim',()=>{
  const setup=new SetupMotion(),point=new T.Vector3()
  let poured=0,previous=0
  for(let i=0;i<=100;i++){
    setup.pour(i/100,210)
    const {pivot,cup,rotation,level,flow}=setup
    for(const side of [-1,1]){
      point.set(-.026+side*.049, -.297,0).applyQuaternion(rotation).add(pivot)
      assert(point.y>=barY+.005)
    }
    if(flow>.002){
      assert(Math.hypot(pivot.x-cup.x,pivot.z-cup.z)<.028)
      assert(pivot.y>cup.y+.139)
      poured++
    }
    assert(level>=previous&&level<.07)
    previous=level
  }
  assert(poured>40)
})

test('the worker tray seats each cup at its own footprint without moving the grip',()=>{
  const g=createGame(3)
  for(const id of ['latte-hot','cortado-hot','espresso-hot','matcha-iced'])for(const takeaway of [false,true]){
    const held=crewVessel(g.products.find(p=>p.id===id)!,{shop:g,request:{takeaway},modifier:'',side:1})
    const tray=held.getObjectByName('Bentwood serving tray') as T.Mesh
    const cup=held.getObjectByName((takeaway?'takeaway-':'ceramic-')+id)!
    const foot=cup.userData.foot
    const {position:p,color,uv}=tray.geometry.attributes
    const shade=(r:number)=>{
      for(let i=0;i<p.count;i++)if(!p.getY(i)&&Math.abs(p.getZ(i)-r)<.00001)return color.getX(i)
      assert.fail('missing contact band at '+r)
    }
    assert(shade(foot)<.2)
    assert(shade(foot+.007)>shade(foot)&&shade(foot+.007)<.7)
    assert(shade(foot+.028)>.95)
    const bounds=new T.Box3().setFromObject(tray,true)
    assert(Math.abs(bounds.min.y-held.position.y+.008)<1e-5)
    assert(Math.abs(bounds.max.y-held.position.y-.008)<1e-5)
    assert(Math.abs(bounds.max.x-held.position.x-.099)<1e-5)
    assert(uv.count===p.count&&p.count<700)
    let draws=0
    held.traverse(o=>{if(o instanceof T.Mesh)draws++})
    assert(draws<=8,`${id} used ${draws} draws`)
    dispose(held)
  }
})

test('a barista finishes the same glazed or lidded drink the guest carries away',()=>{
  const g=createGame(3)
  openDay(g)
  const o=g.orders[0],employee=g.staff[0]
  o.assigned=employee.id
  o.status='making'
  o.modifier=''
  const root=new T.Group()
  root.userData.workBlend=1
  let held
  for(const productId of ['matcha-iced','latte-hot','espresso-hot'])for(const takeaway of [false,true]){
    const modifier=productId==='matcha-iced'?'Light ice':''
    o.takeaway=takeaway
    o.items=['cookie',productId].map((id,i)=>({...o.items[0],productId:id,qty:1,modifier:i?modifier:''}))
    o.bar=barPlan(g,o,employee.id,5).bar
    const start=o.bar.find(step=>step.tool==='finish')!
    g.time=start.from+.01
    const job=crewJobs(g,[employee],new Map()).get(employee.id)!
    assert.equal(job.finish?.modifier,modifier)
    beginDuty(root,job,g.time)
    held=equipDuty(root,job,held)
    assert(held)
    const parcel=carryOrder(g,{...o,items:o.items.slice(1),modifier})!
    const name=(takeaway?'takeaway-':'ceramic-')+productId
    assert(held.getObjectByName(name))
    assert.equal(!!held.getObjectByName('cup-seal'),takeaway)
    if(takeaway){
      const print=held.getObjectByName('cup-seal')!
      const label=print.localToWorld(new T.Vector3(0,0,38)).sub(held.position)
      assert(label.z<-.01&&Math.abs(label.x)>.025)
    }
    const drinks=(group:T.Group)=>(group.getObjectByName('cold-blend') as T.Mesh)?.geometry.attributes.color.array
    if(productId==='matcha-iced'){
      assert(drinks(held))
      assert.deepEqual(drinks(held),drinks(parcel))
    }
    assert.equal(root.children.length,1)
    dispose(parcel)
  }
  if(held)dispose(held)
})

test('only an idle coworker already at the cold bench can help with a short check',()=>{
  const g=createGame(1)
  for(const id of ['jo','mei','theo'])hire(g,id)
  openDay(g)
  const staff=g.staff.filter(e=>e.hired),o=g.orders[0]
  g.orders=[o]
  o.status='making'
  o.assigned='jo'
  o.modifier=''
  o.items=[{...o.items[0],productId:'lemonade-iced',qty:1}]
  o.bar=barPlan(g,o,'jo',2).bar
  const front={x:-1.587,z:.833,yaw:Math.PI}
  const back={x:.165,z:3.215,yaw:0}
  let worker=back
  const jobs=()=>crewJobs(g,staff,new Map(),id=>id==='theo'?worker:front)
  for(const j of o.bar){
    g.time=(j.from+j.to)/2
    const before=JSON.stringify(g)
    const shift=jobs()
    assert.equal(shift.get('jo')?.assistant,'theo')
    assert.deepEqual(shift.get('jo')?.at,front)
    assert.equal(shift.get('theo')?.ticket,o.id)
    assert.equal(shift.get('theo')?.work,j.tool==='finish'?'brew':'tend')
    if(j.tool!=='finish')assert.equal(shift.get('theo')?.task?.tool,j.tool)
    assert.equal(JSON.stringify(g),before)
  }
  for(worker of [front,{...back,yaw:Math.PI}]){
    const next=jobs()
    assert(!next.get('jo')?.assistant)
    assert.equal(next.get('jo')?.work,'brew')
    assert.equal(next.get('theo')?.ticket,undefined)
  }
  worker=back
  g.orders.push({...o,id:'other',assigned:'theo'})
  const next=jobs()
  assert(!next.get('jo')?.assistant)
  assert.equal(next.get('theo')?.ticket,'other')
})
