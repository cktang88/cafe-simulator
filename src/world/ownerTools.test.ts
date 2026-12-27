import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import {createGame,openDay} from '../sim'
import {barPlan} from '../sim/barFlow'
import {liveTea} from './liveTea'
import {awaitGloves,ownerTools} from './ownerTools'
import {decodeGrips,decodeServiceGrips} from './prepGrip'
import {serviceView} from './serviceView'
import {teaX,teaY,teaZ,toolTask} from './servicePoints'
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
      if(['group','tea','filter'].includes(j.tool)){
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
        if(j.tool==='finish'){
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
        }else if(j.tool==='grind'){
          contact(hand,grip.target,cylinder(new T.Vector3(.754,-.008,.657).normalize(),13,35))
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
