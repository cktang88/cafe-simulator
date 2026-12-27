import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import {createGame,openDay,startBatch,tick,MINUTES_PER_SECOND} from '../sim'
import {startShift} from '../sim/featured'
import {arrive} from '../sim/customers'
import {registerPosition} from './places'
import {barPlan} from '../sim/barFlow'
import {vessel} from './drinkware'
import {coffeeAnchors} from './barLayout'
import {liveTea} from './liveTea'
import {awaitGloves,ownerTools} from './ownerTools'
import {decodeGrips,decodeServiceGrips} from './prepGrip'
import {serviceView,watchService} from './serviceView'
import {barX,barY,teaX,teaY,teaZ,toolTask} from './servicePoints'
import {StationMotion} from './stationMotion'
import {jugSize} from './milkLevel'
import {packingHeight} from './packingMotion'

for(const [name,decode] of [['grip',decodeGrips],['service',decodeServiceGrips]] as const){
  const data=readFileSync('public/bar/'+name+'.mesh')
  decode(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength) as ArrayBuffer)
}

function fixture(){
  const g=createGame(1),actors=new T.Group()
  openDay(g)
  const o=g.orders[0],hands=ownerTools(actors,g)
  const bench=liveTea(actors,g,teaX,teaY,teaZ)
  function order(...items:string[]){
    g.time+=5
    o.status='making'
    o.assigned='player'
    o.takeaway=items[0]!=='cookie'
    o.modifier=''
    o.items=items.map(productId=>({...o.items[0],productId,qty:1}))
    Object.assign(o,barPlan(g,o,'player',4))
    o.readyAt=g.time+o.duration
    return o.bar!
  }
  function draw(){
    bench.sync(g.time)
    const station=serviceView(g,o,()=>undefined)
    const before=JSON.stringify(o)
    hands.sync(g.time,station,o)
    assert.equal(hands.sync(g.time,station,o),false,'redrawing a paused cup moves nothing')
    assert.equal(JSON.stringify(o),before)
    const root=actors.getObjectByName('Owner hands') as T.Group|undefined
    actors.updateMatrixWorld()
    return root
  }
  return {g,o,actors,hands,order,draw,dispose(){hands.dispose();bench.dispose()}}
}

test('watching one mixed order follows the bag, ticket, cup and last handoff, then releases everything',()=>{
  const {g,o,actors,hands,order,draw,dispose}=fixture()
  const jobs=order('latte-hot','mug')
  const bag=jobs.find(j=>j.tool==='pack')!
  g.time=bag.from+.01
  const held=draw()!
  assert.equal(held.children[0].userData.kind,'bag')
  assert(held.getObjectByName('Right glove'))
  g.time=o.readyAt-.01
  assert(draw())
  assert.equal(held.parent,null)
  assert(hands.sync(g.time,'',o),'dialogue or walking releases the operator')
  assert.equal(actors.getObjectByName('Owner hands'),undefined)
  o.assigned='jo'
  assert.equal(draw(),undefined)
  o.assigned='player'
  o.status='ready'
  assert.equal(draw(),undefined)
  dispose()
  assert.equal(actors.children.length,0)
})

test('a delayed glove download holds only the first operator frame, for at most 250 ms',async()=>{
  let calls=0,done!:()=>void
  const pending=new Promise<void>(resolve=>{done=resolve})
  const wait=awaitGloves(()=>{calls++;return pending},()=>false)
  for(const view of ['','till','espresso','tea','blender','pastry'] as const)assert(!wait(view,20))
  assert.equal(calls,0)
  assert(wait('groups',70))
  assert(wait('groups',319))
  assert(!wait('case',320))
  assert.equal(calls,1)
  done()
  await pending
  const quick=awaitGloves(async()=>{},()=>false)
  assert(quick('middle',70))
  await Promise.resolve()
  assert(!quick('middle',71))
})

// Project actual decoded glove vertices onto the measured contact surfaces.
// Coordinates here are millimetres in the local station frame.
const p=new T.Vector3(),q=new T.Vector3(),up=new T.Vector3(0,1,0)
function contact(hand:T.Object3D,target:T.Vector3,clearance:(v:T.Vector3)=>number){
  const geo=(hand.children[0] as T.Mesh).geometry
  const positions=geo.attributes.position
  let min=Infinity
  for(let i=0;i<positions.count;i++){
    p.fromBufferAttribute(positions,i).applyMatrix4(hand.matrix).sub(target).multiplyScalar(1000)
    min=Math.min(min,clearance(p))
  }
  assert(min<1.5&&min>=-6.5,hand.name+' clearance '+min+' mm')
}
const {abs,max,hypot}=Math
function tray(v:T.Vector3){
  const r=hypot(v.x,v.z)
  return max(r-99,v.y-max(0,r-76)*.38,-8+max(0,r-80)*.53-v.y)
}
function cylinder(axis:T.Vector3,radius:number,halfLength:number){
  return (v:T.Vector3)=>Math.max(q.crossVectors(v,axis).length()-radius,Math.abs(v.dot(axis))-halfLength)
}

test('the same gloved wrists seat on moving props from measure to pass without changing the service clock',()=>{
  const {g,o,order,draw,dispose}=fixture()
  const motion=new StationMotion()
  for(const level of [0,2])for(const id of [
    'latte-hot','latte-iced','cortado-hot','matcha-hot','matcha-iced','cocoa-hot','lemonade-iced',
    'green-tea-hot','smoothie-iced','filter-hot','croissant','cookie','mug',
  ]){
    g.equipment.espresso.level=g.equipment.prep.level=level
    for(const j of order(id))for(const t of [.08,.47,.87]){
      const handoff=j.tool==='pack'||j.tool==='finish'
      g.time=j.from+t*((handoff?o.readyAt:j.to)-j.from)
      const root=draw()
      if(['tea','filter'].includes(j.tool)){
        assert.equal(root,undefined)
        continue
      }
      assert(root,id+' '+j.tool)
      const product=g.products.find(p=>p.id===id)!
      const task=toolTask(g,o,j,product)
      if(task)motion.at(root,task,t,t)
      const gloves=root.children.filter(c=>c.name.endsWith('glove'))
      assert(gloves.length>0&&gloves.length<=2)
      for(const hand of gloves){
        const cuff=hand.getObjectByName('knit')!
        const wrist=p.set(45,-3,125).applyMatrix4(hand.matrixWorld)
        assert(wrist.distanceTo(cuff.getWorldPosition(q))<1e-6)
        assert(p.copy(up).applyQuaternion(cuff.quaternion).z>.57,'wrist bent more than 56 degrees')
        const left=hand.name==='Left glove'
        const grip=left?motion.left:motion.right
        const pivot=root.getObjectByName('Pouring pitcher')
        if(j.tool==='finish'&&pivot){
          const target=new T.Vector3(.113,-.0477,0).applyMatrix4(pivot.matrix)
          contact(hand,target,cylinder(up.clone().applyQuaternion(pivot.quaternion),6*pivot.scale.x,32*pivot.scale.y))
        }else if(j.tool==='finish'){
          contact(hand,root.children[0].position,tray)
        }else if(task?.pack&&!left){
          const rotation=motion.pastry.rotation.clone().invert()
          const angle=(packingHeight(product.base)*.438-.011)/.188+.14*motion.pastry.open
          contact(hand,grip.target,v=>{
            const {x,y,z}=v.applyQuaternion(rotation)
            return max(abs(x)-7.5,abs(abs(y)-11-(z+48)*Math.sin(angle))-2,abs(z)-41)
          })
        }else if(task?.pack&&left){
          contact(hand,motion.pastry.tray,({x,y,z})=>{
            if(o.takeaway)return max(abs(x)-100,abs(z)-74,abs(y-4)-4)
            const r=hypot(x,z)
            const foot=r<46?(46-r)*.095:r<=53?0:4+(r-55)*.25
            return max(r-104,foot-y,y-(10+max(0,r-58)*.33))
          })
        }else if(j.tool==='pack'){
          contact(hand,root.children[0].position,({x,y,z})=>max(abs(x)-30,hypot(y+.007*x*x,abs(z)-4-.0035*x*x)-3.3))
        }else if(j.tool==='whisk'){
          const shaft=root.parent!.getObjectByName('whisk-'+j.lane+'-'+product.base)!.getObjectByName('Whisk grip')!
          const axis=up.clone().applyQuaternion(shaft.getWorldQuaternion(new T.Quaternion()))
          axis.applyQuaternion(root.quaternion.clone().invert())
          const target=root.worldToLocal(shaft.getWorldPosition(new T.Vector3()))
          const cocoa=product.base==='cocoa'
          contact(hand,target.addScaledVector(axis,cocoa?.108:.135),cylinder(axis,cocoa?6.5:17.3,cocoa?86:27))
        }else if(j.tool==='group'){
          if(t>.095)continue
          const {group:x}=coffeeAnchors(level,j.lane)
          const side=x>0?1:-1
          if(left===(side<0)){
            const angle=side*(x===0?.39:.25)
            const axis=new T.Vector3(0,0,-1).applyEuler(new T.Euler(-.195,angle,0,'YXZ'))
            const target=side<0?motion.right:motion.left
            contact(hand,target.target,cylinder(axis,14,31))
          }else{
            const target=side<0?motion.left:motion.right
            const tilt=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-.158)
            contact(hand,target.target,v=>{v.applyQuaternion(tilt);return max(abs(v.x)-6,abs(v.y)-9,v.z)})
          }
        }else if(j.tool==='grind'){
          contact(hand,grip.target,cylinder(new T.Vector3(.754,-.008,.657).normalize(),13,35))
        }else if(j.tool==='steam'&&grip.grip==='shot'){
          const axis=new T.Vector3(0,Math.sin(.158),-Math.cos(.158))
          const target=grip.target.clone().sub(new T.Vector3(0,.00328,-.0034))
          contact(hand,target,cylinder(axis,30,18))
        }else if(j.tool==='blend'&&!left){
          contact(hand,grip.target,v=>Math.max(Math.hypot(v.x-2,v.z-13)-26,v.y+6))
        }else if(j.tool==='blend'){
          const axis=new T.Vector3(0,.16,-.987).normalize()
          contact(hand,grip.target,v=>max(v.dot(axis),q.crossVectors(v,axis).length()-18))
        }else if(j.tool==='stage'&&!left){
          if(task?.setup?.milk)contact(hand,grip.target,cylinder(motion.setup.axis,26,21))
          else{
            const rotation=motion.setup.rotation.clone().invert()
            contact(hand,grip.target,v=>{
              const {x,y,z}=v.applyQuaternion(rotation)
              return max(abs(x)-39.5,abs(z)-48,abs(y-5)-.6)
            })
          }
        }else if(task?.ice&&!left){
          contact(hand,grip.target,cylinder(motion.cold.axis,9,34))
        }else if(grip.grip==='cup'&&task){
          contact(hand,grip.target,cylinder(up,39,40))
        }else if(grip.grip==='handle'&&task){
          const size=task.steam?jugSize(task.steam.ml):task.setup?jugSize(task.setup.milk):1
          contact(hand,grip.target,cylinder(task.cup?motion.cold.axis:up,6*size,32*size))
        }else if(task?.tap){
          contact(hand,grip.target,v=>Math.max(Math.hypot(v.x,v.z)-10,v.y+1))
        }else assert.fail('Missing contact probe for '+id+' '+j.tool)
      }
    }
  }
  dispose()
})

test('the owner starts the selected head once, releases it and leaves another ticket free to use both hands',()=>{
  const {g,o,order,draw,dispose}=fixture()
  g.equipment.espresso.level=2
  const jobs=order('latte-hot')
  const shot=jobs.find(j=>j.tool==='group')!
  for(let lane=0;lane<=2;lane++){
    shot.lane=lane
    g.time=shot.from
    const held=draw()!
    const tap=held.getObjectByName(lane===2?'Left glove':'Right glove')!
    const key=tap.localToWorld(new T.Vector3(38,8,-60))
    const {group}=coffeeAnchors(2,lane)
    assert(key.distanceTo(new T.Vector3(barX+group-.0145,barY+.3775,.2101))<.0001)
    assert(held.getObjectByName(lane===2?'Right glove':'Left glove'))
    g.time=shot.from+.89*(shot.to-shot.from)
    const release=draw()!
    // No severed sleeve at the near plane as the hands withdraw.
    const camera=new T.PerspectiveCamera(45,1440/820,.02,250)
    const lens={camera,config:{focus:{value:0},aperture:{value:0}}}
    watchService(lens as Parameters<typeof watchService>[0],'groups',1440,820,2)
    camera.updateMatrixWorld()
    for(const hand of release.children){
      const sleeve=hand.getObjectByName('sleeve') as T.Mesh
      const {position}=sleeve.geometry.attributes
      for(let i=0;i<position.count;i+=5){
        const v=p.fromBufferAttribute(position,i).applyMatrix4(sleeve.matrixWorld).project(camera)
        assert(v.y< -1||v.z>1||v.z< -1||Math.abs(v.x)>1)
      }
    }
    g.time=shot.from+.95*(shot.to-shot.from)
    assert.equal(draw(),undefined)
  }
  g.time=shot.from+.01
  const other=structuredClone(o)
  other.id+='-other'
  other.bar=[{...shot,tool:'grind'}]
  g.orders.push(other)
  assert.equal(draw(),undefined)
  other.assigned='jo'
  assert(draw())
  dispose()
})

test('a two-person checkout follows the terminal, then returns to the selected order',()=>{
  const g=createGame(2),actors=new T.Group()
  startShift(g)
  arrive(g)
  const [first,second]=g.orders
  assert.equal(startBatch(g,first.id),null)
  const hands=ownerTools(actors,g)
  const camera=()=>serviceView(g,first,()=>undefined)
  const start=g.time,end=second.checkoutAt!
  const terminal=new T.Group(),face=new T.Group()
  terminal.position.set(...registerPosition)
  terminal.rotation.y=-.42
  face.position.set(0,.211,.011)
  face.rotation.x=-.32
  terminal.add(face)
  terminal.updateMatrixWorld()
  const inverse=face.matrixWorld.clone().invert()
  const tip=new T.Vector3()
  for(const t of [.18,.79,.94]){
    tick(g,(start+(end-start)*t-g.time)/MINUTES_PER_SECOND)
    assert.equal(camera(),'payment')
    const before=JSON.stringify(g.orders)
    hands.sync(g.time,camera(),first)
    assert.equal(hands.sync(g.time,camera(),first),false)
    assert.equal(JSON.stringify(g.orders),before)
    const held=actors.getObjectByName('Owner hands')!
    assert.equal(held.userData.order,second.id)
    const glove=held.getObjectByName('Right glove')!
    const skin=(glove.children[0] as T.Mesh).geometry.attributes.position
    actors.updateMatrixWorld()
    const basis=inverse.clone().multiply(glove.matrixWorld)
    let gap=Infinity
    for(let i=0;i<skin.count;i++){
      tip.fromBufferAttribute(skin,i).applyMatrix4(basis).multiplyScalar(1000)
      const d=Math.max(Math.abs(tip.x)-135.5,Math.abs(tip.y)-84.5,tip.z)
      gap=Math.min(gap,d)
    }
    if(t===.79)assert(gap>=-2&&gap<1,'touch at '+gap+' mm')
    else assert(gap>32,'withdraw from the glass, '+gap+' mm')
  }
  tick(g,(end+.0001-g.time)/MINUTES_PER_SECOND)
  assert.equal(camera(),'groups')
  hands.sync(g.time,camera(),first)
  assert.equal(actors.getObjectByName('Owner hands')?.userData.order,undefined)
  hands.dispose()
  assert.equal(actors.children.length,0)
})

test('three measured jugs become three separate drinks, even when the room opens mid-order',()=>{
  for(const level of [0,1,2]){
    const {g,o,actors,hands,order,draw,dispose}=fixture()
    g.equipment.espresso.level=level
    const jobs=order('latte-hot','cortado-hot','cappuccino-hot')
    const row=()=>actors.children.filter(c=>c.name.startsWith('Counter '))
    const midway=(tool:string,cup:number,t=.56)=>{
      const j=jobs.find(k=>k.cup===cup&&k.tool===tool)!
      g.time=j.from+(j.to-j.from)*t
      draw()
      const props=row()
      for(let i=0;i<props.length;i++){
        const a=props[i]
        assert(a.position.z<=.4)
        assert.equal(a.userData.order,o.id)
        for(const b of props.slice(i+1))assert(a.position.distanceTo(b.position)>.157)
      }
      return props.map(n=>n.name)
    }
    assert.deepEqual(midway('stage',0),[])
    assert.deepEqual(midway('stage',1),['Counter jug'])
    assert.deepEqual(midway('stage',2),['Counter jug','Counter jug'])
    const a=row()[0].getObjectByName('Measured milk')!
    const b=row()[1].getObjectByName('Measured milk')!
    assert(a.position.y>b.position.y)
    assert.deepEqual(midway('grind',0),['Counter jug','Counter jug','Counter jug'])
    assert.deepEqual(midway('group',0),['Counter jug','Counter jug','Counter jug'])
    assert.deepEqual(midway('steam',0).sort(),['Counter jug','Counter jug','Counter shot'])
    assert.deepEqual(midway('finish',0,.94),['Counter jug','Counter jug'])
    const resting=actors.children.filter(c=>c.name==='Drawn shot')
    assert.equal(resting.length,[1,2,2][level])
    for(const shot of resting){
      assert(shot.getObjectByName('Crema'))
      assert(shot.position.z<.15)
    }
    assert.deepEqual(midway('steam',1).sort(),['Counter finished','Counter jug','Counter shot'])
    assert(row().some(c=>c.getObjectByName('cup-seal')))
    const ids=row().map(c=>c.userData.cup).sort()
    assert.deepEqual(ids,[0,1,2])
    assert(hands.sync(g.time,'',o))
    assert.equal(row().length,0)
    draw()
    assert.deepEqual(row().map(c=>c.userData.cup).sort(),ids)
    assert.deepEqual(midway('finish',2),['Counter finished','Counter finished'])
    g.time=o.readyAt-.01
    assert(draw()?.getObjectByName('brew-cappuccino-hot'))
    assert.deepEqual(row().map(c=>c.userData.cup).sort(),[0,1])
    o.status='ready'
    draw()
    assert.equal(row().length,0)
    dispose()
    assert.equal(actors.children.length,0)
  }
})

test('intermediate drinks meet the counter where the next step leaves them, including their logo and handle',()=>{
  for(const takeaway of [true,false])for(const items of [
    ['latte-hot','cortado-hot','cappuccino-hot'],
    ['espresso-hot','espresso-hot','espresso-hot'],
    ['lemonade-iced','matcha-iced','cold-brew-iced'],
    ['smoothie-iced','smoothie-iced','smoothie-iced'],
  ]){
    const {g,actors,o,order,draw,dispose}=fixture()
    const jobs=order(...items)
    o.takeaway=takeaway
    const finished=jobs.filter(j=>j.tool==='finish').sort((a,b)=>a.to-b.to)
    for(const j of finished.slice(0,-1)){
      const id=items[j.cup],name=(takeaway?'takeaway-':'ceramic-')+id
      g.time=j.to-.000001
      const held=draw()!
      const brew=held.getObjectByName('brew-'+id)!
      const cup=brew.getObjectByName(name)!
      assert(!brew.getObjectByName('Bentwood serving tray'))
      assert.equal(!!brew.getObjectByName('cup-seal'),takeaway)
      const released=cup.matrixWorld.clone()
      if(jobs.some(k=>k.tool==='steam'&&k.cup===j.cup)){
        const front=new T.Vector3(0,0,takeaway?1:-1).transformDirection(released)
        assert(front.distanceTo(new T.Vector3(-Math.sin(.18),0,Math.cos(.18)))<.001)
      }
      const hand=held.children.find(c=>c.name.endsWith('glove'))!
      const bench=serviceView(g,o,()=>undefined)
      const level=bench==='groups'?barY:teaY
      const grip=(hand.children[0] as T.Mesh).geometry.attributes.position
      for(let k=0;k<grip.count;k+=7){
        p.fromBufferAttribute(grip,k).applyMatrix4(hand.matrixWorld)
        assert(p.y>level)
      }
      g.time=Math.min(...jobs.filter(k=>k.from>=j.to).map(k=>k.from))+.000001
      draw()
      const resting=actors.children.find(c=>c.name==='Counter finished'&&c.userData.cup===j.cup)!
      const waiting=resting.getObjectByName(name)!
      assert.equal(!!resting.getObjectByName('cup-seal'),takeaway)
      for(let i=0;i<16;i++){
        assert(Math.abs(released.elements[i]-waiting.matrixWorld.elements[i])<.00001,id+' moved at release')
      }
    }
    dispose()
  }
})

test('a staged pitcher stays planted under the milk stream and survives the change of hands',()=>{
  const {g,o,actors,order,draw,dispose}=fixture()
  const jobs=order('latte-hot','cortado-hot','cappuccino-hot')
  for(const step of jobs.filter(j=>j.tool==='stage')){
    const center=new T.Vector3(),position=new T.Vector3()
    for(const t of [.337,.62,.998]){
      g.time=step.from+t*(step.to-step.from)
      const held=draw()!
      const jug=held.getObjectByName('prep-pitcher')!
      jug.getWorldPosition(position)
      if(t===.337)center.copy(position)
      assert(center.distanceTo(position)<.0001)
      const bottle=held.getObjectByName('Chilled milk')!.children[0]
      bottle.getWorldPosition(position)
      if(t===.62)assert(Math.hypot(position.x-center.x,position.z-center.z)<.027)
    }
    g.time=step.to+.000001
    draw()
    const ready=actors.children.find(n=>n.name==='Counter jug'&&n.userData.cup===step.cup)!
    assert(ready)
    assert(ready.position.distanceTo(center)<.0001)
  }
  dispose()
})

test('a single milk jug or transfer glass waits where the owner set it down',()=>{
  for(const id of ['latte-hot','matcha-hot','latte-iced'])for(const level of [0,1,2]){
    const {g,actors,o,order,draw,hands,dispose}=fixture()
    g.equipment.espresso.level=level
    const jobs=order(id)
    const stage=jobs.find(j=>j.tool==='stage')!
    const milk=id!=='latte-iced'
    const name=milk?'Counter jug':'Counter glass'
    g.time=stage.to-.000001
    const held=draw()!
    const container=milk?held.getObjectByName('prep-pitcher'):held.getObjectByName('Rolled rim')?.parent
    const position=container!.getWorldPosition(new T.Vector3())
    for(const j of jobs.filter(j=>['grind','group','whisk'].includes(j.tool))){
      g.time=(j.from+j.to)*.5
      draw()
      const waiting=actors.getObjectByName(name)!
      assert.equal(waiting.userData.order,o.id)
      assert(waiting.position.distanceTo(position)<.0001,id+' drifted during '+j.tool)
      if(j.tool==='whisk'){
        const bowl=actors.getObjectByName('whisk-0-matcha')!.getWorldPosition(p)
        assert(waiting.position.distanceTo(bowl)>.12)
      }
    }
    const use=jobs.find(j=>j.tool===(milk?'steam':'assemble'))!
    g.time=(use.from+use.to)*.5
    draw()
    assert(!actors.getObjectByName(name))
    if(milk){
      const base=actors.getObjectByName('Counter shot')?.getObjectByName('Crema') as T.Mesh
      assert(base)
      if(id==='matcha-hot')assert.equal((base.material as T.MeshStandardMaterial).color.getHex(),0x4c7024)
      assert(hands.sync(g.time,'',o))
      assert(!actors.getObjectByName('Counter shot'))
      draw()
      assert(actors.getObjectByName('Counter shot')?.getObjectByName('Crema'))
    }
    dispose()
    assert.equal(actors.children.length,0)
  }
})

test('the owner pours from the assigned wand, clears neighboring drinks and fills the same cup before service',()=>{
  const v=new T.Vector3(),w=new T.Vector3(),start=new T.Vector3()
  for(const side of [-1,1])for(const takeaway of [false,true]){
    const {g,o,actors,order,draw,dispose}=fixture()
    g.equipment.espresso.level=2
    const jobs=order('latte-hot','cortado-hot','cappuccino-hot')
    o.takeaway=takeaway
    for(const j of jobs.filter(j=>j.tool==='finish')){
      const steam=jobs.find(k=>k.tool==='steam'&&k.cup===j.cup)!
      steam.lane=side===1?0:1
      const wand=barX+side*(coffeeAnchors(2).jug+.01)
      const id=o.items[j.cup].productId
      const profile=vessel(g.products.find(p=>p.id===id)!,takeaway)
      const end=jobs.some(k=>k.from>=j.to)?j.to:Math.min(o.readyAt!,j.to+.22)
      g.time=steam.to-.00001
      draw()
      const counter=actors.children.find(n=>n.name==='Counter shot'&&n.userData.cup===j.cup)!
      const point=counter.getWorldPosition(new T.Vector3())
      const neighbors=actors.children.filter(n=>n.name.startsWith('Counter ')&&n!==counter).map(n=>n.position.clone())
      let depth=0,jets=0
      for(let i=0;i<=50;i++){
        g.time=j.from+(end-j.from)*i/50*.62
        const held=draw()!
        const hand=held.getObjectByName(side>0?'Right glove':'Left glove')!
        const cuff=hand.getObjectByName('knit')!
        assert(w.copy(up).applyQuaternion(cuff.quaternion).z>.57)
        const fill=held.getObjectByName('Crema')!.getWorldPosition(v)
        assert(Math.hypot(fill.x-point.x,fill.z-point.z)<1e-6)
        assert(fill.y>=depth)
        depth=fill.y
        const jet=held.getObjectByName('pour-stream') as T.Mesh
        if(jet.visible){
          jets++
          const p=jet.geometry.attributes.position
          for(let k=0;k<p.count;k+=5){
            w.fromBufferAttribute(p,k).applyMatrix4(jet.matrixWorld).sub(point)
            if(w.y>profile.rim*.001)continue
            const t=(w.y*1000-profile.floor)/(profile.rim-profile.floor)
            assert(Math.hypot(w.x,w.z)<profile.radius(t)*.001)
          }
        }
        const jug=held.getObjectByName('prep-pitcher / gloss') as T.Mesh
        const milk=held.getObjectByName('pitcher-milk') as T.Mesh
        const liquid=milk.geometry.attributes.position
        const height=start.fromBufferAttribute(liquid,0).applyMatrix4(milk.matrixWorld).y
        for(let k=0;k<liquid.count;k++){
          w.fromBufferAttribute(liquid,k)
          assert(w.y>=.00199&&w.y<=.11171)
          assert(Math.abs(w.applyMatrix4(milk.matrixWorld).y-height)<1e-7)
        }
        const p=jug.geometry.attributes.position
        for(let k=0;k<p.count;k+=5){
          w.fromBufferAttribute(p,k).applyMatrix4(jug.matrixWorld)
          assert(w.y>barY)
          if(w.y<barY+.196)assert(Math.hypot(w.x-wand,w.z-.201)>.008)
          if(w.y<barY+profile.rim*.001)assert(Math.hypot(w.x-point.x,w.z-point.z)>profile.radius(1)*.001)
          if(w.y<barY+.112)for(const n of neighbors)assert(Math.hypot(w.x-n.x,w.z-n.z)>.047)
        }
      }
      assert(jets>20)
      assert(Math.abs(depth-barY-profile.level*.001+.001)<1e-5)
      g.time=end-.00001
      const served=draw()!
      assert(served.getObjectByName((takeaway?'takeaway-':'ceramic-')+id))
      assert(!served.getObjectByName('Pouring pitcher'))
      assert.equal(!!served.getObjectByName('Bentwood serving tray'),end!==j.to)
    }
    dispose()
    assert.equal(actors.children.length,0)
  }
})

test('the owner can set out a cold round, whisk matcha or blend without using another cup’s spot',()=>{
  for(const items of [
    ['lemonade-iced','matcha-iced','cold-brew-iced'],
    ['latte-hot','matcha-hot','cappuccino-hot'],
    ['smoothie-iced','smoothie-iced','smoothie-iced'],
    ['filter-hot','matcha-iced','lemonade-iced'],
  ])for(const level of [0,2]){
    const {g,actors,order,draw,dispose}=fixture()
    g.equipment.espresso.level=g.equipment.prep.level=level
    const jobs=order(...items)
    const row=()=>actors.children.filter(n=>n.name.startsWith('Counter '))
    for(const j of jobs){
      if(j.tool==='stage'){
        for(const t of [.07,.68,.997]){
          g.time=j.from+(j.to-j.from)*t
          const held=draw()!
          for(const hand of held.children.filter(n=>n.name.endsWith('glove'))){
            const cuff=hand.getObjectByName('knit')!
            const wrist=p.set(45,-3,125).applyMatrix4(hand.matrixWorld)
            assert(wrist.distanceTo(cuff.getWorldPosition(q))<1e-6)
            assert(p.copy(up).applyQuaternion(cuff.quaternion).z>.57,'wrist bent over 56 degrees for '+items[j.cup])
          }
          if(t===.997&&held.getObjectByName('Rolled rim')){
            const base=held.getObjectByName('Rolled rim')!.parent!.getWorldPosition(p)
            assert(Math.abs(base.y-teaY)<.001)
            for(const other of row())assert(other.position.distanceTo(base)>.083)
          }
        }
      }
      if(j.tool==='whisk'||j.tool==='blend'){
        g.time=(j.from+j.to)/2
        draw()
        assert(row().length>=2,items+' '+j.tool+' '+j.cup+' '+level+' '+row().map(n=>n.name))
        if(j.tool==='whisk'){
          const bowl=actors.getObjectByName('whisk-'+j.lane+'-matcha')!.getWorldPosition(p)
          for(const glass of row()){
            assert(glass.position.distanceTo(bowl)>.12,items+' '+glass.name+' and bowl')
          }
        }else{
          for(const glass of row())assert(glass.position.z-teaZ>=-.33)
        }
      }
    }
    dispose()
  }
})
