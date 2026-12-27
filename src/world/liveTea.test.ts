import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {createGame,openDay} from '../sim'
import {barPlan} from '../sim/barFlow'
import {liveTea} from './liveTea'
import {crewJobs} from './crew'
import {StationMotion} from './stationMotion'
import {coldTools} from './coldTools'
import {ColdMotion,measured} from './coldMotion'
import {dispose} from './build'

function setup(items:string[],level=2){
  const g=createGame(1)
  g.equipment.prep.level=level
  openDay(g)
  const o=g.orders[0]
  g.orders=[o]
  o.status='making'
  o.assigned=g.staff[0].id
  o.modifier=''
  o.items=items.map(productId=>({...o.items[0],productId,qty:1,modifier:''}))
  o.bar=barPlan(g,o,o.assigned,6).bar
  const actors=new T.Group()
  let stirring=false
  const tea=liveTea(actors,g,.14,.94,3.85,id=>stirring&&o.id===id)
  return {g,o,actors,tea,stir(on:boolean){stirring=on;return tea.sync()}}
}

test('separate tea baskets deepen in color, lift, then release on the booked edge',()=>{
  for(const level of [0,1,2]){
    const {g,o,actors,tea}=setup(Array(5).fill('green-tea-hot'),level)
    const jobs=o.bar!.filter(j=>j.tool==='tea')
    g.time=jobs[2+level].from+.03
    assert(tea.sync())
    assert(!tea.sync())
    const root=actors.children[0]
    const active=()=>root.children.filter(c=>c.visible&&c.name.startsWith('tea-'))
    assert.equal(active().length,3+level)
    actors.updateMatrixWorld(true)
    for(const [i,c] of active().entries()){
      assert.equal(c.userData.cup,i)
      const box=new T.Box3().setFromObject(c)
      assert(box.min.z>3.47&&box.max.z<3.97,JSON.stringify(box))
    }
    const first=active()[0]
    const column=first.getObjectByName('Infusion') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
    const basket=first.getObjectByName('prep-infusion')!
    const color=column.material.color.clone(),height=basket.position.y
    g.time=jobs[0].to-.001
    assert(tea.sync())
    assert.notDeepEqual(column.material.color,color)
    assert(basket.position.y>height+.045)
    g.time=jobs[0].to
    assert(tea.sync())
    assert(!first.visible||first.userData.cup!==0)
    tea.dispose()
    assert(!actors.children.length)
  }
})

test('metered dispensers, filter bed and blade follow independent timelines and shut off',()=>{
  for(const [id,tool,key] of [
    ['lemonade-iced','assemble','assemble-0-cold'],['green-tea-hot','assemble','assemble-0-hot'],
    ['filter-hot','filter','filter-0'],['smoothie-iced','blend','blend-0-smoothie'],
    ['cocoa-hot','whisk','whisk-0-cocoa'],['matcha-iced','whisk','whisk-0-matcha'],
  ]){
    const {g,o,actors,tea,stir}=setup([id])
    const j=o.bar!.find(j=>j.tool===tool)!
    g.time=(j.from+j.to)/2
    assert(tea.sync())
    const visible=actors.getObjectByName(key)!
    assert(visible.visible)
    visible.traverseVisible(mesh=>{
      if(mesh instanceof T.Mesh)assert(mesh.geometry.attributes.position.array.every(Number.isFinite))
    })
    if(tool==='whisk'){
      assert(stir(true))
      assert(!visible.visible)
      assert(stir(false))
      assert(visible.visible)
    }
    const source=tool==='filter'?visible.getObjectByName('Spiral pour')!:visible
    const pour=source.getObjectByName('pour-stream')
    if(tool==='assemble'||tool==='filter')assert(pour?.visible)
    if(tool==='filter'){
      const surface=visible.getObjectByName('Coffee surface')!
      const height=surface.position.y,radius=surface.scale.x
      g.time=j.to-.08
      assert(tea.sync())
      assert(surface.position.y>height)
      assert(surface.scale.x<radius)
      const volume=Math.PI*(.045**3-surface.scale.x**3)/(.21*3)*1e6
      assert(volume>250&&volume<=255)
      assert(!pour?.visible)
      const drip=visible.getObjectByName('Drawdown')!.getObjectByName('pour-stream')!
      assert(drip.visible,'The filter keeps draining after the water shuts off')
      g.time=j.to-.001
      assert(tea.sync())
      assert(!drip.visible)
    }
    if(tool==='blend')assert(visible.getObjectByName('microfoam'))
    g.orders=[]
    assert(tea.sync())
    assert(!visible.visible)
    assert(!tea.sync())
    tea.dispose()
  }
})

test('iced tea and lemonade are dispensed once and finished on ice away from the tap',()=>{
  for(const id of ['green-tea-iced','lemonade-iced']){
    const {g,o,actors,tea}=setup([id])
    const steps=o.bar!.filter(j=>j.tool==='assemble')
    assert.equal(steps.length,2)
    g.time=steps[0].from+.01
    assert(tea.sync())
    const tap=actors.getObjectByName('assemble-0-'+(id.startsWith('green')?'hot':'cold'))!
    assert(tap.visible)
    g.time=steps[1].from+.01
    assert(tea.sync())
    assert(!tap.visible)
    const jug=actors.getObjectByName('assemble-0-jug')!
    assert(jug.visible)
    assert(jug.getObjectByName('Ice')!.visible)
    const liquid=jug.getObjectByName('Infusion') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
    assert(liquid.material.opacity>.8&&liquid.scale.y>.055)
    tea.dispose()
  }
})

test('a shared glass takes the requested ice count for each serving in a mixed round',()=>{
  const {g,o,actors,tea}=setup(['lemonade-iced','lemonade-iced'])
  o.items[0].qty=2
  o.items[1].modifier='Light ice'
  o.bar=barPlan(g,o,o.assigned!,6).bar
  const heights=[]
  for(let cup=0;cup<3;cup++){
    const done=o.bar.filter(j=>j.cup===cup&&j.tool==='assemble').at(-1)!
    g.time=done.to-.001
    assert(tea.sync())
    const glass=actors.getObjectByName('assemble-0-jug')!
    const ice=glass.getObjectByName('Ice')!
    assert(ice.visible)
    assert.equal((ice.children[0] as T.InstancedMesh).count,cup===2?5:10)
    heights.push(glass.getObjectByName('Infusion')!.scale.y)
  }
  assert.equal(heights[0],heights[1])
  assert(heights[2]<heights[0])
  tea.dispose()
})

test('a rolled glass carries a raised meniscus and only builds condensation below the iced pour',()=>{
  const {g,o,actors,tea}=setup(['lemonade-iced'])
  const j=o.bar!.find(k=>k.tool==='assemble')!
  g.time=j.from+.005
  tea.sync()
  const glass=actors.getObjectByName('assemble-0-cold')!
  const beads=glass.getObjectByName('Condensation') as T.InstancedMesh
  const initial=beads.count
  const top=glass.getObjectByName('Meniscus') as T.Mesh
  top.geometry.computeBoundingBox()
  assert(top.geometry.boundingBox!.max.y>.001)
  const height=top.position.y
  g.time=j.to-.01
  tea.sync()
  assert(top.position.y>height)
  assert(beads.count>initial)
  const cold=beads.count
  const blank=actors.getObjectByName('assemble-0-hot')
  assert(!blank?.visible)
  g.orders=[]
  assert(tea.sync())
  assert(!glass.visible)
  assert(cold<=56)
  tea.dispose()
})

test('staff chill espresso beside the group and measure smoothies at the motor',()=>{
  for(const id of ['latte-iced','smoothie-iced']){
    const {g,o,actors,tea}=setup([id])
    const point=()=>{
      const j=o.bar!.find(k=>k.tool==='assemble')!
      g.time=(j.from+j.to)/2
      assert(tea.sync())
      return actors.getObjectByName('assemble-0-jug')!.getWorldPosition(new T.Vector3())
    }
    const at=point()
    if(id==='latte-iced'){
      assert(at.z>.32&&at.z<.43&&Math.abs(at.x+1.57)<.2)
      assert(Math.abs(at.y-1.036)<.001)
    }else assert(at.z>3.52&&at.z<3.62&&Math.abs(at.x+.81)<.26)
    // Reuse the same cached glass at the manual station for the owner.
    o.assigned='player'
    g.time+=.001
    tea.sync()
    const back=point()
    assert(Math.abs(back.x-.337)<.001&&Math.abs(back.z-3.758)<.001)
    tea.dispose()
  }
})

test('hot whisked milk drinks stay by the wand when the staff rig leaves the camera',()=>{
  for(const level of [0,1,2]){
    const {g,o,actors,tea,stir}=setup(['matcha-hot'])
    g.equipment.espresso.level=level
    const j=o.bar!.find(k=>k.tool==='whisk')!
    g.time=j.from+.05
    const worker=g.staff[0]
    const job=crewJobs(g,[worker],new Map()).get(worker.id)!
    const expected=new T.Vector3(-.025,1.036,.445)
      .applyAxisAngle(new T.Vector3(0,1,0),job.at.yaw)
      .add(new T.Vector3(job.at.x,0,job.at.z))
    assert(tea.sync())
    const bowl=actors.getObjectByName('whisk-0-matcha')!
    const at=()=>bowl.getWorldPosition(new T.Vector3())
    assert(at().distanceTo(expected)<.002)
    assert(stir(true))
    assert(!bowl.visible)
    assert(stir(false))
    assert(bowl.visible)
    o.assigned='player'
    g.time+=.01
    assert(tea.sync())
    assert(at().z>3.55)
    tea.dispose()
  }
})

test('three busy assembly lanes show three distinct cups on the front counter',()=>{
  const {g,o,actors,tea}=setup(['latte-iced'])
  g.equipment.espresso.level=2
  const job=o.bar!.find(j=>j.tool==='assemble')!
  g.time=job.to-.01
  g.orders=[0,1,2].map(lane=>({...o,id:'I'+lane,assigned:g.staff[lane].id,bar:o.bar!.map(j=>({...j,lane}))}))
  assert(tea.sync())
  const points=g.orders.map((order,i)=>{
    const cup=actors.getObjectByName('assemble-'+i+'-jug')!
    assert(cup.visible&&cup.userData.order===order.id)
    return cup.getWorldPosition(new T.Vector3())
  })
  for(const [i,a] of points.entries())for(const b of points.slice(0,i)){
    assert(a.distanceTo(b)>.10)
    assert(a.z<.43&&b.z<.43)
  }
  tea.dispose()
})

test('the scoop and drink share the booked number of cubes during transfer',()=>{
  const {g,o,actors,tea}=setup(['lemonade-iced'])
  const worker=g.staff[0]
  for(const amount of [5,10]){
    o.modifier=amount===5?'Light ice':''
    const j=o.bar!.findLast(k=>k.tool==='assemble')!
    g.time=j.from+.001
    const task=crewJobs(g,[worker],new Map()).get(worker.id)!.task!
    assert.equal(task.ice,amount)
    const prop=coldTools(task,'Scoop')
    const motion=new ColdMotion()
    const falling=prop.getObjectByName('Loose cubes') as T.InstancedMesh
    let done=0
    for(let frame=0;frame<60;frame++){
      const t=frame/60
      g.time=j.from+(j.to-j.from)*t
      assert(tea.sync())
      const beaker=actors.getObjectByName('assemble-0-jug')!
      const arrived=beaker.getObjectByName('Ice')!.children[0] as T.InstancedMesh
      motion.at(new T.Vector3(),(g.time-j.from)/(j.to-j.from),amount)
      prop.userData.follow(motion)
      assert.equal(falling.count+arrived.count,amount)
      assert(arrived.count>=done)
      done=arrived.count
    }
    assert.equal(done,amount)
    dispose(prop)
  }
  tea.dispose()
})

test('a visual sample cannot start a new scooping phase or put extra ice in the glass',()=>{
  const {g,o,actors,tea}=setup(['lemonade-iced'],0)
  const [first,last]=o.bar!.filter(j=>j.tool==='assemble')
  g.time=first.to-.006
  const ice=()=>{
    const group=actors.getObjectByName('assemble-0-jug')!.getObjectByName('Ice')!
    return group.visible?(group.children[0] as T.InstancedMesh).count:0
  }
  tea.sync(last.from+.088)
  assert.equal(ice(),0)
  g.time=last.from+.001
  assert(tea.sync(g.time))
  const before=ice()
  assert(tea.sync(last.from+.088))
  const after=ice()
  assert(after>before)
  assert(!tea.sync(last.from+.088))
  assert.equal(ice(),after)
  tea.dispose()
})

test('a barista steadies the transfer cup before pouring and turns the pitcher back gradually',()=>{
  const motion=new ColdMotion(),rotation=new T.Quaternion(),cup=new T.Vector3()
  const {g,o,actors,tea}=setup(['latte-iced'])
  const j=o.bar!.find(j=>j.tool==='assemble')!
  const level=(t:number)=>{
    g.time=j.from+(j.to-j.from)*t
    tea.sync()
    return actors.getObjectByName('assemble-0-jug')!.getObjectByName('Meniscus')!.position.y
  }
  const start=level(.01)
  assert.equal(level(.4),start)
  assert(level(.71)>start)
  const end=level(.91)
  assert.equal(level(.99),end)
  assert(end>start)
  for(let i=0;i<=23;i++){
    const t=i/23
    motion.at(cup,t,0)
    if(i)assert(rotation.angleTo(motion.rotation)<.12)
    if(measured(t)>0&&measured(t)<1)assert(motion.pour>0)
    rotation.copy(motion.rotation)
  }
  tea.dispose()
})

test('the metered tap starts under the leading key after the employee reaches it',()=>{
  for(const [id,tap] of [['lemonade-iced','cold'],['green-tea-hot','hot']] as const){
    const {g,o,actors,tea}=setup([id])
    const j=o.bar!.find(k=>k.tool==='assemble')!
    const worker=g.staff[0]
    const sample=(t:number)=>{
      g.time=j.from+t*(j.to-j.from)
      assert(tea.sync())
      return crewJobs(g,[worker],new Map()).get(worker.id)!
    }
    const {at,task}=sample(.01)
    assert.equal(task?.tap,tap)
    assert(!task?.cup)
    const glass=actors.getObjectByName('assemble-0-'+tap)!
    const pour=glass.getObjectByName('pour-stream')!
    assert(glass.visible&&!pour.visible)
    const root=new T.Group(),motion=new StationMotion()
    root.position.set(at.x,0,at.z)
    root.rotation.y=at.yaw
    sample(.28)
    assert(pour.visible)
    motion.at(root,task!,.28,0)
    const key=root.localToWorld(motion.right.target)
    // Physical font in barRail.ts has top buttons 444 mm off the
    // table. Use the frontmost button below the blue or amber mark.
    const target=new T.Vector3(.14-(tap==='hot'?.242:.122),.94+.444,3.85+.187)
    assert(key.distanceTo(target)<.002)
    sample(.83)
    motion.at(root,task!,.83,0)
    assert(root.localToWorld(motion.right.target).distanceTo(target)>.1)
    tea.dispose()
  }
})
