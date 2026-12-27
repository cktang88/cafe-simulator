import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {createGame,hire,openDay,startOrder,MINUTES_PER_SECOND,type Game,type Order} from '../sim'
import {bookPickup} from '../sim/customers'
import {barPlan} from '../sim/barFlow'
import {tick} from '../sim/game'
import {openingRoom,resolveDesign} from '../sim/design'
import {createCast} from './cast'
import {ready} from './readiness'
import {passEyeX,passLens,pickupMark,pickupSide} from './orderView'
import {tapTime} from './contactless'
import {distance,lane} from './castPath'
import type {Role} from './people'
import {seating} from './seating'

// Check the closest point on each moving leaf at torso height. Allow for
// 51 mm of timber, and for the offset of the grip near the leading edge.
function doorClearance(p:T.Vector3,arrivals:T.Object3D,departures:T.Object3D){
  if(Math.abs(p.z+8)>1.23||Math.abs(p.x)>1.26)return
  for(const side of [-1,1]){
    const r=(side<0?arrivals:departures).rotation.y
    const x=p.x-side*.914,z=p.z+8
    const along=-side*(x*Math.cos(r)-z*Math.sin(r)),normal=x*Math.sin(r)+z*Math.cos(r)
    const timber=Math.hypot(along-T.MathUtils.clamp(along,0,.906),normal)-.052
    const grip=Math.hypot(along-.845,normal-T.MathUtils.clamp(normal,-.133,.133))-.017
    assert(Math.min(timber,grip)>.196,JSON.stringify({x:p.x,z:p.z,side,r,timber,grip}))
  }
}

function fixture(g:Game=createGame(),quality=true,rigs='fmfmfmfmfmfmfmfm',wait?:Promise<void>) {
  const camera=new T.PerspectiveCamera()
  camera.position.set(0,1.5,.89)
  camera.lookAt(0,1.3,-5)
  const actors=new T.Group(),arrivals=new T.Group(),departures=new T.Group()
  arrivals.name='arrivals'
  departures.name='departures'
  actors.add(arrivals,departures)
  const seen=()=>actors.children.filter(a=>a.userData.customer)
  const find=(customer:string,member=0)=>seen().find(a=>a.userData.customer===customer&&a.userData.member===member)!
  const seats=seating(g.decor.layout,g.decor.pieces).flatMap(f=>f.seats)
  const load=async(id:number,role:Role)=>{
    if(wait)await wait
    const root=new T.Group()
    root.userData.rig=rigs[id]
    root.userData.family=role
    return {
      root,
      update:(dt:number,walking:boolean,talking:boolean)=>Object.assign(root.userData,{
        dt,walking,talking,workBlend:walking?0:1,lastGaze:root.userData.ownerPoint?.clone(),
      }),
      dispose:()=>root.removeFromParent(),
    }
  }
  const cast=createCast({actors,camera,software:false,quality},g,seats,load)
  const run=async(seconds:number,ticket?:Order,playing=true)=>{
    for(let i=0;i<Math.round(seconds*20);i++){
      cast.sync(ticket)
      await Promise.resolve()
      cast.animate(.05,playing)
    }
  }
  return {cast,g,actors,arrivals,departures,seen,find,run,seats,camera}
}

test('the first customer clears the till after paying, even on an empty floor',async()=>{
  const {g,cast,find,run}=fixture(createGame(42))
  openDay(g)
  const [o]=g.orders
  await run(.4,o)
  const lead=find(o.customer)
  assert(distance(lead.position,lane(0))<.1)
  assert.equal(startOrder(g,o.id),null)
  await run(2.6,o)
  assert.equal(lead,find(o.customer))
  assert(distance(lead.position,pickupMark)<.1)
  assert(distance(lead.position,lane(0))>.57)
  cast.dispose()
})

test('a scheduled caller walks to the pass with the same actor while a walk-in stays at the register',async()=>{
  const {g,cast,find,run}=fixture()
  openDay(g)
  await run(.3)
  assert(bookPickup(g,'bakery',435))
  const [walk,caller]=g.orders
  tick(g,.5)
  await run(.1,caller)
  assert.equal(find(caller.customer),undefined)
  tick(g,.75)
  await run(.2,caller)
  const a=find(caller.customer)
  assert(a.position.z< -8)
  for(let i=0;i<88;i++){
    tick(g,.1)
    await run(.1,caller)
  }
  assert.equal(find(caller.customer),a)
  assert.equal(caller.status,'ready')
  assert(distance(a.position,pickupMark)<.7)
  assert(distance(find(walk.customer).position,lane(0))<.2)
  cast.dispose()
})

test('one persistent actor joins the line, picks up, sits, rises and leaves through the doors',async()=>{
  const {cast,g,arrivals,departures,seen,find,run,seats}=fixture()
  await run(.05)
  openDay(g)
  const first=g.orders[0]
  Object.assign(first,{takeaway:true,party:1})
  await run(.05)
  const lead=find(first.customer)
  assert.equal(lead.visible,true)
  assert(distance(lead.position,lane(0))<.01)
  const second={...first,id:'another',portrait:(first.portrait+3)%16,customer:'Second',takeaway:false,party:2}
  g.orders.push(second)
  await run(.15)
  const actor=find(second.customer)
  const before=actor.position.clone()
  assert(before.z< -8)
  await run(2,undefined,false)
  assert.equal(actor.position.distanceTo(before),0)
  const doors=[false,false]
  async function advance(n:number) {
    for(let i=0;i<n*20;i++){
      const last=actor.position.clone()
      await run(.05)
      for(const guest of seen())doorClearance(guest.position,arrivals,departures)
      const p=actor.position
      assert(p.distanceTo(last)<.145,'continuous walk')
      if(Math.abs(p.z+8)<.19){
        const incoming=p.x<0
        assert((incoming?arrivals:departures).rotation.y*(incoming?1:-1)>1.13)
        doors[incoming?0:1]=true
      }
    }
  }
  await advance(12)
  assert(distance(actor.position,lane(1))<.02)
  assert.equal(arrivals.rotation.y,0)
  g.orders.shift()
  await advance(5)
  assert(distance(actor.position,lane(0))<.02)
  g.orders=[]
  g.guests=[{customer:second.customer,party:2,portrait:second.portrait,until:480}]
  g.today.served++
  g.visits[second.customer]={day:g.day,rating:5,favorite:second.items[0].productId}
  await advance(10)
  const partner=find(second.customer,1)
  assert.equal(actor,find(second.customer))
  assert.equal(actor.userData.activity,'seated')
  assert.equal(partner.userData.activity,'seated')
  assert.notEqual(partner.userData.seat,actor.userData.seat)
  assert.equal(partner.userData.seat.split('-')[0],actor.userData.seat.split('-')[0])
  assert(distance(actor.position,seats.find(s=>s.id===actor.userData.seat)!)<.001)
  g.guests=[]
  await advance(14)
  assert.deepEqual(doors,[true,true])
  assert.equal(seen().length,0)
  assert.equal(Math.abs(departures.rotation.y),0)
  cast.dispose()
})

test('selection changes attention, then a guest moves to pickup without cutting the line',async()=>{
  const {cast,g,find,run}=fixture()
  openDay(g)
  const first=g.orders[0]
  Object.assign(first,{takeaway:true,party:1})
  const next={...first,customer:'Second',id:'another',portrait:(first.portrait+3)%16}
  g.orders.push(next)
  await run(.2)
  const lead=find(first.customer),other=find(next.customer)
  for(let i=0;i<100;i++){
    await run(.05,next)
    assert(distance(lead.position,other.position)>.48)
  }
  assert(distance(lead.position,lane(0))<.02)
  assert(distance(other.position,lane(1))<.02)
  assert.equal(other.userData.main,true)
  first.status='making'
  for(let i=0;i<55;i++){
    await run(.05,next)
    assert(distance(lead.position,other.position)>.48)
  }
  assert(distance(other.position,lane(0))<.02,'next person reaches the counter')
  assert(lead.position.x>.53&&lead.position.z> -1.15,'first person waits by pickup')
  cast.dispose()
})

test('a paused ticket keeps eye contact after the camera moves from the till to pickup',async()=>{
  for(const quality of [false,true]){
    const {cast,g,find,run,camera}=fixture(createGame(262),quality)
    openDay(g)
    const first=g.orders[0]
    Object.assign(first,{status:'ready',takeaway:true,party:1})
    g.orders.push({...first,customer:'Second',status:'waiting',id:'next',portrait:(first.portrait+4)%16})
    camera.position.set(-.329,1.566,.893)
    await run(.15,first,false)
    const person=find(first.customer),other=find('Second')
    const pose=person.position.clone(),data=person.userData
    assert(Math.abs(pose.x-pickupMark.x)<.01)
    const old=data.lastGaze.clone()
    other.userData.dt=-1
    camera.position.x+=pickupMark.x
    assert.equal(cast.animate(.05,false),true)
    const expected=person.worldToLocal(camera.position.clone())
    assert(data.lastGaze.distanceTo(expected)<1e-6)
    assert(data.lastGaze.distanceTo(old)>.6)
    assert.equal(data.dt,0)
    assert.equal(other.userData.dt,-1)
    assert.deepEqual(person.position,pose)
    assert.equal(cast.animate(.05,false),false)
    cast.dispose()
  }
})

test('the selected guest looks along the pass without turning the rest of a paused queue',async()=>{
  for(const quality of [true,false]){
    const {cast,g,find,run,camera}=fixture(createGame(262),quality)
    openDay(g)
    const first=g.orders[0]
    Object.assign(first,{status:'ready',party:1,takeaway:true})
    g.orders.push({...first,id:'second',customer:'Peter'},{...first,id:'third',customer:'Marco'})
    await run(.25,first,false)
    for(const order of [g.orders[2],g.orders[1]]){
      await run(.25,order,false)
      const guest=find(order.customer),pose=guest.position.clone()
      assert(pose.z<=-1.3&&!guest.userData.atTill)
      camera.position.set(passEyeX(pose),passLens.y,passLens.z)
      camera.lookAt(pose.x,1.486,pose.z)
      assert(cast.animate(.05,false))
      const data=guest.userData
      assert(data.atTill&&data.atPass&&data.holdPose)
      assert(data.lastGaze.distanceTo(guest.worldToLocal(camera.position.clone()))<1e-6)
      for(const other of g.orders)if(other!==order)assert(!find(other.customer).userData.atPass)
      assert.deepEqual(guest.position,pose)
      assert(!cast.animate(.05,false))
    }
    cast.dispose()
  }
})

test('restored groups remain seated, never clone portraits and release reserved seats on departure',async()=>{
  const {cast,g,seen,find,run}=fixture()
  openDay(g)
  const first=g.orders[0]
  Object.assign(first,{takeaway:true,party:1})
  const guest=(customer:string,party:number)=>({customer,portrait:first.portrait,party,until:540})
  g.guests=[guest('A',3),guest('B',2),guest('C',2)]
  await run(.05)
  assert.equal(seen().length,8)
  assert.equal(new Set(seen().map(a=>a.userData.portrait)).size,8)
  const b=find('B'),place=b.position.clone()
  assert.equal(b.userData.seated,1)
  g.guests.shift()
  await run(15)
  assert.equal(find('B'),b)
  assert.equal(b.position.distanceTo(place),0)
  assert.equal(seen().length,5)
  cast.dispose()
  assert.equal(seen().length,0)
})

test('employees walk to the assigned station and clock out when their shift ends',async()=>{
  const {cast,g,find,run}=fixture()
  const staff=g.staff[0]
  hire(g,staff.id)
  staff.startHour=g.openHour
  await run(.2)
  openDay(g)
  const first=g.orders[0]
  first.assigned=staff.id
  first.status='making'
  first.items[0].productId=g.products.find(p=>p.base==='matcha')!.id
  await run(6)
  const actor=find(staff.name)
  assert.equal(actor.userData.task,'work')
  assert(actor.position.z>2.8)
  assert(Math.abs(actor.position.x)<1.16)
  g.orders=[]
  g.time=staff.endHour*60
  await run(8)
  assert(!find(staff.name))
  cast.dispose()
})

test('reduced motion freezes while paused and pending character loads clean up after teardown',async()=>{
  const {cast,g,find,run,seen}=fixture(undefined,false)
  openDay(g)
  await run(.15)
  const first=g.orders[0],guest=find(first.customer)
  g.orders=[]
  await run(.1)
  const p=guest.position.clone()
  await run(1,undefined,false)
  assert.equal(p.distanceTo(guest.position),0)
  g.orders=[{...first,id:'new',customer:'New'}]
  cast.sync()
  cast.dispose()
  await Promise.resolve()
  assert.deepEqual(seen(),[])
})

test('eight consecutive pickups can clear the counter and exit in a full cafe',async()=>{
  const game=createGame()
  game.decor.layout=Array(12).fill('communal')
  const {cast,g,run,seen}=fixture(game)
  openDay(g)
  const first=g.orders[0]
  g.orders=[]
  for(let i=0;i<8;i++){
    g.orders.push({...first,customer:'Visitor '+i,id:'rush'+i,portrait:i,party:1,takeaway:true})
    await run(.25)
  }
  await run(13)
  assert.equal(seen().filter(a=>a.userData.activity==='waiting').length,8)
  while(g.orders.length){
    const o=g.orders.shift()!
    g.visits[o.customer]={day:g.day,rating:5,favorite:o.items[0].productId}
    g.today.served++
    await run(.15)
  }
  await run(30)
  assert.equal(seen().length,0)
  cast.dispose()
})

test('a server can walk directly from the case to the bar and pass behind a busy cashier',async()=>{
  for(const quality of [true,false])for(const cashier of [true,false]){
    const {cast,g,run,find}=fixture(createGame(4),quality)
    const employee=g.staff.find(e=>e.id==='jo')!
    const helper=g.staff.find(e=>e.id==='mei')!
    hire(g,employee.id)
    if(cashier)hire(g,helper.id)
    openDay(g)
    const o=g.orders[0]
    Object.assign(o,{assigned:employee.id,status:'making',startedAt:g.time,readyAt:g.time+9})
    o.items=[{...o.items[0],productId:'cookie',qty:1}]
    o.bar=[{tool:'pack',from:g.time,to:g.time+.68,lane:0,cup:0}]
    await run(.6)
    const actor=find(employee.name)
    assert(actor.position.x>1.3)
    o.items[0].productId='espresso-hot'
    o.bar=[{tool:'grind',from:g.time,to:g.time+.21,lane:0,cup:0}]
    let away=0,atBar=Infinity
    for(let i=0;i<82;i++){
      await run(.05)
      const p=actor.position
      if(p.x< -1.58)atBar=Math.min(atBar,(i+1)*.05)
      assert(p.z>=.82&&p.z<3.23)
      if(cashier)assert(p.distanceTo(find(helper.name).position)>.48)
      away=Math.max(away,p.z)
    }
    assert(atBar<=(cashier?3.9:2.91),'arrived after '+atBar)
    assert(cashier?away>1.32:away<.95)
    cast.dispose()
  }
})

test('three employees rotate stations, hold the right drink and clear their tools after a rush',async()=>{
  const {cast,g,camera,run,find}=fixture()
  camera.position.set(0,1.54,-2.5)
  camera.lookAt(0,1.22,2)
  const team=g.staff.slice(0,3)
  for(const e of team)assert.equal(hire(g,e.id),null)
  await run(.1)
  assert.equal(openDay(g),null)
  const ticket=g.orders[0]
  const actors=team.map(e=>find(e.name))
  const checkSpacing=()=>{
    for(const [i,a] of actors.entries()){
      assert(a.position.z>=.82&&a.position.z<3.23)
      for(const b of actors.slice(i+1))assert(a.position.distanceTo(b.position)>.48)
    }
  }
  const repeat=async(seconds:number)=>{
    for(let i=0;i<seconds*20;i++){
      await run(.05)
      checkSpacing()
    }
  }
  for(const [n,products] of [
    ['latte-hot','cookie','matcha-hot'],
    ['matcha-iced','latte-hot','mug'],
    ['cookie','matcha-hot','espresso-hot'],
    ['matcha-hot','matcha-hot','matcha-hot'],
    ['latte-hot','latte-hot','latte-hot'],
  ].entries()){
    g.orders=products.map((productId,i)=>{
      const o=structuredClone(ticket)
      o.customer='Test'+i
      o.id='batch'+n+'-'+i
      o.portrait=i+6
      o.assigned=team[i].id
      o.status='making'
      o.items[0].productId=productId
      return o
    })
    await repeat(6)
    for(const [i,a] of actors.entries()){
      const id=products[i]
      const expected=['mug','cookie'].includes(id)?'cash':
        id.startsWith('matcha')&&products.indexOf(id)===i?'mix':'brew'
      assert.equal(a.userData.work,expected,'rotation '+n+' worker '+i+' at '+a.position.toArray())
      const held=a.getObjectByName(expected+'-'+id)
      if(expected==='cash'){assert(!held);continue}
      assert(held)
      a.updateMatrixWorld(true)
      const bounds=new T.Box3().setFromObject(held)
      if(expected==='mix'){
        assert(Math.abs(bounds.min.y-.94)<.002)
        assert(bounds.min.z>3.475)
        assert(Math.abs(held.getWorldPosition(new T.Vector3()).x-.14)<.001)
      }else{
        assert(bounds.min.y>1.314&&bounds.max.y<1.53)
        assert(bounds.min.z>.48&&bounds.max.z<3.475,JSON.stringify(bounds))
      }
    }
  }
  g.orders=[]
  await repeat(7)
  for(const a of actors){
    assert.equal(a.userData.work,'idle')
    assert(!a.children.some(c=>c.name.startsWith('brew-')||c.name.startsWith('mix-')))
  }
  cast.dispose()
})

test('an answer waits for the menu to close, plays once, then gives way to the next customer',async()=>{
  for(const quality of [false,true])for(const [reply,engaged] of [
    ['chat',true],['chat',false],['confirm',false],['quick',false],
  ] as const){
    const {cast,g,run,find}=fixture(createGame(173),quality)
    openDay(g)
    const order=g.orders[0]
    await run(4)
    const data=find(order.customer).userData
    assert.equal(data.talking,false)
    assert.equal(data.holdPose,!quality)
    Object.assign(order,{reply,engaged,answer:'That sounds just right, thank you.'})
    await run(5,order,false)
    assert.equal(data.replyAge,0)
    assert.equal(data.replyStrength,0)
    await run(.5,order,true)
    assert.equal(data.reply,reply)
    assert.equal(data.engaged,engaged)
    assert.equal(data.talking,true)
    assert.equal(data.holdPose,!quality)
    assert.equal(data.replyStrength,1)
    const start=data.replyAge
    await run(4,order,false)
    assert.equal(data.replyAge,start)
    await run(4,order,true)
    assert.equal(data.reply,undefined)
    assert.equal(data.talking,false)
    assert.equal(data.replyStrength,0)
    cast.dispose()
  }
})

test('booked chair order determines where the lead, companion and last shared pastry go',async()=>{
  const {cast,g,seats,run,find}=fixture()
  openDay(g)
  g.orders=[]
  const chairs=seats.filter(s=>s.slot===6).map(s=>s.id).reverse()
  assert.equal(chairs.length,2)
  g.guests=[{customer:'Brunch',party:2,portrait:6,until:500,chairs,pastry:'cookie',portions:1}]
  g.visits.Brunch={day:1,favorite:'latte-hot',rating:5}
  await run(.15)
  const lead=find('Brunch'),friend=find('Brunch',1)
  assert.equal(lead.userData.seat,chairs[0])
  assert.equal(friend.userData.seat,chairs[1])
  assert.ok(lead.userData.drink.parent.getObjectByName('plate-cookie'))
  assert.ok(!friend.userData.drink.parent.getObjectByName('plate-cookie'))
  g.guests=[]
  await run(.2)
  assert.ok(!lead.userData.drink)
  cast.dispose()
})

test('a chair booked during turnover waits for the old occupant instead of switching tables',async()=>{
  const {g,cast,find,run,seen}=fixture()
  openDay(g)
  g.orders=[]
  const first={customer:'Jan',party:1,portrait:6,until:500,chairs:['9-0']}
  g.guests=[first]
  await run(.15)
  assert.equal(find('Jan').userData.seat,'9-0')
  g.guests=[{...first,customer:'Ken',portrait:5}]
  for(let i=0;i<300;i++){
    await run(.05)
    assert.ok(seen().filter(a=>a.userData.seat==='9-0').length<=1)
  }
  assert.equal(find('Ken').userData.seat,'9-0')
  assert.equal(find('Ken').userData.activity,'seated')
  cast.dispose()
})

test('a friend arrives with the ticket and keeps the same face after a sale and a reload',async()=>{
  const live=fixture()
  const {g,find,run,actors}=live
  openDay(g)
  const o=g.orders[0]
  const companion=(o.portrait+9)%16
  const chairs=['6-0','6-1']
  Object.assign(o,{takeaway:false,party:2,chairs,companions:[companion],status:'ready',
    items:[{productId:'latte-hot',name:'Latte',price:5,qty:2}]})
  await run(.1)
  const friend=find(o.customer,1)
  const pack=actors.getObjectByName('carrying-'+o.id)
  assert.ok(pack)
  assert.equal(friend.userData.portrait,companion)
  g.guests=[{customer:o.customer,portrait:o.portrait,party:2,chairs,companions:o.companions,until:480}]
  g.orders=[]
  g.visits[o.customer]={day:g.day,rating:5,favorite:o.items[0].productId}
  await run(.32)
  assert.equal(find(o.customer).userData.carry,pack)
  assert.equal(friend.userData.drink,undefined)
  await run(9)
  assert.ok(friend.userData.drink)
  assert.equal(find(o.customer,1),friend)
  assert.equal(friend.userData.seat,chairs[1])
  const restored=fixture(structuredClone(g))
  await restored.run(.1)
  for(const [j,portrait] of [o.portrait,companion].entries()){
    const person=restored.find(o.customer,j)
    assert.equal(person.userData.portrait,portrait)
    assert.equal(person.userData.seat,chairs[j])
    assert.equal(person.userData.company,true)
  }
  live.cast.dispose()
  restored.cast.dispose()
})

test('a full room can clear the door after everyone stands at closing',async()=>{
  // A visitor who sidestepped past the first pavement turn used to turn
  // back across the flow, trapping everyone still in the exit lane.
  const {cast,g,seats,seen,arrivals,departures}=fixture(createGame(7),true,'ffffmmmmffmmfmfm')
  openDay(g)
  g.orders=[]
  g.guests=seats.slice(0,14).map((s,i)=>({
    customer:'A'+i,chairs:[s.id],portrait:(5+i*5)%16,party:1,until:500,
  }))
  async function step(){
    cast.sync()
    await Promise.resolve()
    cast.animate(.2,true,1)
    for(const guest of seen())doorClearance(guest.position,arrivals,departures)
  }
  await step()
  assert.equal(seen().length,14)
  g.guests=[]
  for(let i=0;i<100;i++)await step()
  assert.equal(seen().length,0)
  cast.dispose()
})

test('a guest acknowledges a fix at pickup even after answering the initial order readback',async()=>{
  for(const remedy of ['credit','remake'] as const){
    const {cast,g,run,find}=fixture(createGame(173))
    openDay(g)
    const o=g.orders[0]
    Object.assign(o,{status:'ready',assigned:'player',readyAt:g.time,reply:'confirm',answer:'Yes, that’s right.'})
    await run(6,o)
    const data=find(o.customer).userData
    assert.equal(data.reply,undefined)
    o.concern='cool'
    await run(.05,o)
    assert.equal(data.cupConcern,1)
    assert.equal(data.reply,undefined)
    for(let i=0;i<10;i++)cast.animate(.05,false,1,o.customer)
    assert.ok(data.cupGlance>.9)
    for(let i=0;i<10;i++)cast.animate(.05,false,1,o.customer)
    assert.equal(data.cupGlance,0)
    o.remedy=remedy
    await run(1,o,false)
    assert.equal(data.cupConcern,remedy==='credit'?.54:0)
    assert.equal(data.replyAge,0)
    await run(.5,o,true)
    assert.equal(data.reply,remedy==='credit'?'quick':'confirm')
    assert.equal(data.talking,true)
    await run(5,o,true)
    assert.equal(data.reply,undefined)
    cast.dispose()
  }
})

test('a handoff acknowledges this sale, with a short glance back at the counter',async()=>{
  for(const [rating,remedy] of [[5,'remake'],[3,'credit'],[2,undefined]] as const){
    const {cast,g,run,find}=fixture()
    openDay(g)
    const order=g.orders[0]
    const name=order.customer
    Object.assign(order,{status:'ready',readyAt:g.time,reply:'confirm',takeaway:true,party:1,persona:'Commuter',
      activity:'break',remedy,concern:remedy?'cool':undefined,items:[{productId:'latte-hot',name:'Latte',qty:1,price:4}]})
    g.visits[name]={day:g.day,favorite:'latte-hot',rating:1}
    await run(.4,order)
    const data=find(name).userData
    assert.equal(find(name).userData.parting,undefined)
    g.orders=[]
    g.visits[name]={day:g.day,favorite:'latte-hot',rating}
    await run(.75)
    assert(data.carry.userData.collect)
    assert(data.atTill&&data.parting)
    assert.equal(data.parting.impatient,rating<=3)
    assert.equal(data.parting.smile>0,rating===5)
    assert.equal(data.parting.nod>.16,remedy==='remake')
    const reaction=data.parting
    const age=data.carry.userData.collect.age
    await run(.4,undefined,false)
    assert.equal(data.carry.userData.collect.age,age)
    assert.equal(data.parting,reaction)
    await run(.45)
    assert.equal(data.atTill,false)
    assert.equal(data.carry.userData.collect,undefined)
    cast.dispose()
  }
})

test('takeaway and dine-in orders stay in hand only on the right leg of a paid visit',async()=>{
  for(const mode of ['takeaway','here','lost','second'] as const){
    const {cast,g,run,find}=fixture()
    openDay(g)
    const first=g.orders[0]
    const takeaway=mode!=='here'
    const name=first.customer
    const visit={day:g.day,favorite:'latte-hot',rating:4,takeaway}
    if(mode==='second')g.visits[name]=visit
    Object.assign(first,{takeaway,party:1,items:[{productId:'latte-hot',qty:1,name:'Latte',price:4.5}]})
    await run(.1)
    const person=find(name)
    assert.equal(person.userData.carry,undefined)
    g.orders=[]
    if(mode==='here'||mode==='takeaway'){
      g.visits[name]=visit
      if(mode==='here')g.guests=[{customer:name,portrait:first.portrait,party:1,until:480}]
    }
    await run(.25)
    const held=person.userData.carry as T.Group|undefined
    if(mode==='lost'||mode==='second'){
      assert.equal(held,undefined)
      assert.equal(person.userData.parting,undefined)
    }else{
      assert.ok(held)
      assert.equal(held.parent,person)
      assert.equal(!!held.getObjectByName('cup-seal'),takeaway)
      await run(.55,undefined,false)
      assert.equal(person.userData.carry,held)
      if(mode==='here'){
        await run(9)
        assert.equal(person.userData.activity,'seated')
        assert.equal(person.userData.carry,undefined)
        assert.equal(person.userData.parting,undefined)
        assert.equal(held.parent,null)
        assert.ok(person.userData.drink)
        g.guests=[]
        await run(1)
        assert.equal(person.userData.carry,undefined)
      }
    }
    await run(13)
    assert.equal(find(name),undefined)
    cast.dispose()
  }
})

test('a guest returning at the threshold clears the exit before walking back through arrivals',async()=>{
  const {cast,g,run,find,arrivals,departures}=fixture()
  openDay(g)
  const first=g.orders[0]
  Object.assign(first,{takeaway:true,party:1})
  g.nextArrival=g.closeHour*60
  await run(.15)
  const person=find(first.customer)
  g.orders=[]
  for(let i=0;i<160&&person.userData.activity!=='outside';i++)await run(.05)
  assert.equal(person.userData.activity,'outside')
  assert.ok(person.position.z> -7.6)
  g.orders=[{...first,id:'second-visit'}]
  const legs=new Set<string>()
  for(let i=0;i<340;i++){
    await run(.05)
    assert.equal(person,find(first.customer))
    doorClearance(person.position,arrivals,departures)
    const {x,z}=person.position
    if(Math.abs(z+8)<.18){
      if(person.userData.activity==='outside'){
        assert.ok(x>.13&&departures.rotation.y< -1)
        legs.add('cleared')
      }else{
        assert.ok(x<-.1&&arrivals.rotation.y>1)
        legs.add('returned')
      }
    }
  }
  assert.deepEqual([...legs],['cleared','returned'])
  assert.ok(distance(person.position,lane(0))<.03)
  cast.dispose()
})

test('a paid order waits for the right visitor to reach the side counter',async()=>{
  const {cast,g,run,find,actors}=fixture()
  openDay(g)
  const a=g.orders[0]
  Object.assign(a,{takeaway:true,party:1})
  const b={...a,customer:'Samara',id:'satellite',portrait:(a.portrait+3)%16,status:'waiting' as const}
  g.nextArrival=g.closeHour*60
  await run(.1)
  g.orders.push(b)
  await run(.55)
  assert.ok(find(b.customer).position.z< -7)
  g.orders.pop()
  g.visits[b.customer]={day:g.day,rating:4,favorite:b.items[0].productId,takeaway:true}
  await run(.1)
  const name='pickup-'+b.id
  const waiting=actors.getObjectByName(name)!
  assert.ok(waiting)
  assert.ok(waiting.position.x>.33)
  const order=waiting.getObjectByName('carrying-'+b.id)
  assert.equal(find(b.customer).userData.carry,undefined)
  assert.equal(find(a.customer).userData.carry,undefined)
  await run(1)
  assert.equal(actors.getObjectByName(name),waiting)
  for(let n=0;n<260&&!find(b.customer)?.userData.carry;n++)await run(.05)
  assert.equal(find(b.customer).userData.carry,order)
  assert.ok(find(b.customer).position.z> -1.4)
  assert.equal(actors.getObjectByName(name),undefined)
  await run(15)
  assert.equal(find(b.customer),undefined)
  assert.ok(find(a.customer))
  cast.dispose()
})

test('a companion can acknowledge a table visit while other tables and service clocks stay still',async()=>{
  for(const quality of [false,true]){
    const game=createGame(62)
    game.decor.layout[1]=game.decor.layout[2]='bistro'
    const {cast,g,find,run,camera}=fixture(game,quality)
    openDay(g)
    g.guests=[
      {customer:'Eli',portrait:4,party:2,activity:'chat',companions:[9],chairs:['1-0','1-1'],until:540},
      {customer:'Ivy',portrait:0,party:1,activity:'phone',chairs:['2-0'],until:520},
    ]
    await run(.3)
    const host=find('Eli'),friend=find('Eli',1),reader=find('Ivy')
    const body=friend.position.clone(),moment=g.time
    camera.position.copy(friend.localToWorld(new T.Vector3(.34,1.63,1.08)))
    camera.lookAt(body.clone().setY(1.2))
    cast.animate(.05,false,1,'Eli')
    const still=reader.userData.dt=-1
    let noticed=false
    for(let i=0;i<50;i++){
      cast.animate(.05,false,1,'Eli')
      if(friend.userData.dt>0)noticed=true
      assert.equal(friend.userData.interrupted,true)
      assert.equal(friend.userData.talking,false)
      assert.equal(friend.userData.holdPose,true)
    }
    assert.equal(noticed,quality)
    assert.equal(friend.userData.attentionToOwner,1)
    assert.equal(reader.userData.dt,still)
    assert.equal(reader.userData.interrupted,false)
    assert.equal(host.userData.checking,true)
    assert.deepEqual(friend.position,body)
    assert.equal(g.time,moment)
    cast.animate(.05,false,1)
    assert.equal(friend.userData.interrupted,false)
    assert.equal(friend.userData.attentionToOwner,0)
    cast.dispose()
  }
})

test('a room oval and a local square override give the two seated guests different reach',async()=>{
  const game=createGame(62)
  game.decor.layout[1]=game.decor.layout[2]='bistro'
  game.decor.design={...resolveDesign(game.decor.theme,game.decor.design),table:'oval'}
  game.decor.pieces=[null,null,{turns:0,table:'square'}]
  const {cast,g,find,run}=fixture(game)
  openDay(g)
  g.guests=[
    {customer:'Eli',portrait:4,party:1,activity:'break',chairs:['1-0'],until:540},
    {customer:'Ivy',portrait:0,party:1,activity:'phone',chairs:['2-0'],until:520},
  ]
  await run(.3)
  assert.equal(find('Eli').userData.oval,true)
  assert.equal(find('Ivy').userData.oval,false)
  cast.dispose()
})

test('packing guests notice a nearby call once and leave interrupted work on the table',async()=>{
  for(const quality of [false,true]){
    const game=createGame(62)
    game.decor.layout[1]=game.decor.layout[2]='bistro'
    const {cast,g,find,run}=fixture(game,quality)
    openDay(g)
    g.guests=[
      {customer:'Ray',portrait:4,party:1,activity:'laptop',chairs:['1-0'],until:565},
      {customer:'Ira',portrait:0,party:1,activity:'call',chairs:['1-1'],until:520},
      {customer:'Jan',portrait:6,party:1,activity:'read',chairs:['2-0'],until:480,shortened:true},
    ]
    await run(.3)
    assert.equal(find('Ray').userData.packing,undefined)
    assert.equal(find('Jan').userData.packing.immediate,true)
    g.guests[0].shortened=true
    await run(.3)
    const writer=find('Ray').userData
    const reaction=writer.packing
    assert.equal(writer.pastime,'break')
    assert.equal(reaction.prop,'laptop')
    assert.equal(reaction.immediate,!quality)
    assert.ok(Math.abs(reaction.angle)<.12)
    g.guests[1].activity='phone'
    await run(.3)
    assert.equal(writer.packing,reaction)
    g.guests.length=0
    await run(.3)
    assert.equal(writer.packing.prop,'laptop')
    assert.equal(writer.packing.leaving,true)
    assert.equal(writer.packing.collect,1)
    cast.dispose()
  }
})

test('a scheduled departure winds up work without needing a new simulation event',async()=>{
  const {cast,g,find,run}=fixture()
  openDay(g)
  g.guests=[{customer:'Ana',portrait:1,party:1,activity:'read',chairs:['1-0'],until:g.time+9}]
  await run(.4)
  assert.equal(find('Ana').userData.packing,undefined)
  g.time+=3
  await run(.2)
  const pickup=find('Ana').userData.packing
  assert.equal(pickup.prop,'read')
  assert.equal(pickup.routine,true)
  assert.equal(pickup.collect,0)
  g.time+=5.6
  await run(.2)
  assert.ok(pickup.collect>.7&&pickup.collect<1)
  g.guests=[]
  await run(1.2)
  assert.equal(pickup.collect,1)
  assert.equal(pickup.leaving,true)
  assert.equal(find('Ana').userData.packing,pickup)
  cast.dispose()
})

test('paid tickets clear the till while several drinks wait for equipment',async()=>{
  for(const quality of [false,true]){
    const g=createGame()
    openDay(g)
    const first=g.orders[0]
    Object.assign(first,{takeaway:true,party:1,paid:first.total,paidAt:g.time})
    for(let i=1;i<6;i++)g.orders.push({...first,customer:'Visitor '+i,id:'o'+i,portrait:(first.portrait+i)%16})
    const front=g.orders[5]
    delete front.paid
    delete front.paidAt
    const {cast,find,run}=fixture(g,quality)
    await run(.1,g.orders[1])
    assert(distance(find(front.customer).position,lane(0))<.02)
    assert(distance(find(first.customer).position,pickupMark)<.02)
    for(const o of g.orders.slice(0,-1)){
      const p=find(o.customer).position
      assert(p.x>.31)
      for(const other of g.orders.filter(q=>q!==o))assert(distance(p,find(other.customer).position)>.5)
    }
    // Charging another order must move the person even if no machine is free.
    front.paid=front.total
    front.paidAt=g.time
    await run(8,g.orders[1])
    assert(distance(find(front.customer).position,lane(0))>.6)
    cast.dispose()
  }
})

test('a paused reload frames the paid guest on the first draw, without waiting on fresh walk-ins',async()=>{
  for(const restored of [false,true]){
    const g=createGame(42)
    if(restored)openDay(g)
    let release!:()=>void
    const delay=new Promise<void>(resolve=>{release=resolve})
    const {cast,actors}=fixture(g,true,undefined,delay)
    if(!restored){cast.sync();openDay(g)}
    const [o]=g.orders
    assert.equal(startOrder(g,o.id),null)
    cast.sync()
    const wait=ready()
    let complete=false
    void wait.then(()=>{complete=true})
    await new Promise<void>(resolve=>setImmediate(resolve))
    assert.equal(complete,!restored)
    release()
    await wait
    if(restored)assert(pickupSide(actors,o.customer))
    cast.dispose()
  }
})

test('watching a check follows the colleague operating the dispenser and releases them for payment',async()=>{
  const {g,cast,run,find}=fixture(createGame(11))
  g.equipment.prep.level=2
  for(const id of ['jo','mei','theo'])hire(g,id)
  await run(.3)
  openDay(g)
  const o=g.orders[0]
  g.orders=[o]
  o.status='making'
  o.assigned='jo'
  o.modifier=''
  o.items=[{...o.items[0],qty:1,productId:'lemonade-iced'}]
  o.bar=barPlan(g,o,'jo',2).bar
  g.time=o.bar.find(j=>j.tool==='assemble')!.from+.09
  await run(.4)
  const worker=g.staff.find(e=>e.id==='theo')!
  const helper=find(worker.name)
  assert.equal(helper.userData.handTask?.tap,'cold')
  assert.equal(cast.duty(o)?.at.x,helper.position.x)
  assert.equal(cast.duty(o)?.task?.tap,'cold')
  const till={...o,id:'next',assigned:null,status:'waiting',bar:undefined,
    checkoutAt:g.time+.8,till:{id:'theo',start:g.time}} as Order
  g.orders.push(till)
  await run(.05)
  assert.equal(cast.duty(till)?.task?.tool,'till')
  assert.equal(cast.duty(o)?.task?.tap,'cold')
  assert.equal(o.assigned,'jo')
  cast.dispose()
})

test('pausing a greeting releases one blink and syllable without advancing the queue or redrawing again',async()=>{
  const {cast,g,find,run}=fixture(createGame(42))
  openDay(g)
  const first=g.orders[0]
  await run(.2,first)
  const lead=find(first.customer)
  const pose=lead.position.clone()
  assert.equal(lead.userData.holdPose,false)
  assert.equal(lead.userData.talking,true)
  assert.equal(cast.animate(1/60,false,1),true)
  assert.equal(lead.userData.dt,0)
  assert.equal(lead.userData.holdPose,true)
  assert.equal(lead.userData.talking,false)
  assert(lead.position.equals(pose))
  assert.equal(cast.animate(1/60,false,1),false)
  cast.animate(1/60,true,1)
  assert.equal(lead.userData.holdPose,false)
  assert.equal(lead.userData.talking,true)
  cast.dispose()
})

test('a live walk-in taps once while the next guest waits, even as focus and pause change',async()=>{
  for(const quality of [true,false]){
    const {cast,g,find,run}=fixture(createGame(42),quality)
    openDay(g)
    const first=g.orders[0]
    const next={...first,customer:'Sana',id:'second',portrait:(first.portrait+1)%16}
    g.orders.push(next)
    await run(.4,first)
    const a=find(first.customer),b=find(next.customer)
    assert.equal(a.userData.paymentTime,undefined)
    assert.equal(startOrder(g,first.id),null)
    await run(.5,next)
    const t=Number(a.userData.paymentTime)
    assert(t>.32&&t<.56)
    assert(distance(a.position,lane(0))<.02)
    assert(distance(b.position,lane(1))<.02)
    assert.equal(b.userData.paymentTime,undefined)
    await run(2,first,false)
    assert.equal(a.userData.paymentTime,t)
    await run(2.75,next)
    assert.equal(a.userData.paymentTime,undefined)
    assert(distance(a.position,pickupMark)<.1)
    assert(distance(b.position,lane(0))<.02)
    assert.equal(first.paid,first.total)
    assert.equal(next.paid,undefined)
    cast.dispose()
    // A mid-shift reload of the same ticket must not play a second tap.
    const back=fixture(g,quality)
    await back.run(.4,first)
    assert.equal(back.find(first.customer).userData.paymentTime,undefined)
    back.cast.dispose()
  }
})

test('each member of a rapid three-ticket checkout takes a distinct turn at the reader',async()=>{
  for(const quality of [true,false]){
    const {cast,g,find,run}=fixture(createGame(42),quality)
    openDay(g)
    const first=g.orders[0]
    Object.assign(first,{party:1,takeaway:true})
    for(let i=1;i<3;i++)g.orders.push({...first,customer:'Guest '+i,id:'order'+i,portrait:(first.portrait+i+3)%16})
    const names=g.orders.map(o=>o.customer)
    await run(.8,first)
    const tapped:string[]=[]
    let prev=''
    for(let i=0;i<172;i++){
      if([0,7,13].includes(i)){
        const o=g.orders[i===0?0:i===7?1:2]
        o.paid=o.total
        o.paidAt=g.time
      }
      await run(.05,g.orders[i%3])
      const visitors=names.map(n=>find(n))
      const reading=visitors.filter(a=>a.userData.paymentTime!==undefined)
      assert(reading.length<=1)
      const paying=reading[0]?.userData.customer??''
      if(paying&&prev!==paying)tapped.push(paying)
      if(paying)assert(distance(reading[0].position,lane(0))<.02)
      prev=paying
      for(const a of visitors)for(const b of visitors)if(a!==b)assert(distance(a.position,b.position)>.47)
    }
    assert.deepEqual(tapped,names)
    for(const name of names)assert(find(name).position.x>.31)
    cast.dispose()
  }
})

test('a completed batch keeps its customers, cups and card taps in order while the queue catches up',async()=>{
  for(const quality of [true,false])for(const speed of [1,4]){
    const {cast,g,actors,seen,find,run}=fixture(createGame(42),quality)
    openDay(g)
    const one=g.orders[0]
    Object.assign(one,{takeaway:true,party:1})
    for(let i=1;i<3;i++)g.orders.push({...one,id:'o'+i,customer:'Guest '+i,portrait:one.portrait+i})
    const tickets=g.orders.slice()
    await run(.2)
    // Model three quick drinks and the next snapshots arriving late.
    for(const o of tickets)Object.assign(o,{status:'ready',paidAt:g.time,paid:o.total,readyAt:g.time})
    cast.sync()
    const cups=tickets.map(o=>actors.getObjectByName('carrying-'+o.id))
    assert(cups.every(Boolean))
    g.orders=[]
    for(const o of tickets)g.visits[o.customer]={day:g.day,rating:5,favorite:o.items[0].productId,takeaway:true}
    const state=structuredClone(g)
    const tapped=new Set<string>(),carried=new Set<string>()
    for(let i=0;i<Math.ceil(12/.05/speed);i++){
      cast.sync()
      await Promise.resolve()
      cast.animate(.05,true,speed)
      const reading=seen().filter(o=>o.userData.paymentTime!==undefined)
      assert(reading.length<=1)
      if(reading.length){
        const guest=reading[0]
        assert(distance(guest.position,lane(0))<.03)
        tapped.add(guest.userData.customer)
      }
      for(const [j,o] of tickets.entries()){
        const a=find(o.customer)
        if(!a?.userData.carry)continue
        assert(tapped.has(o.customer))
        assert.equal(a.userData.carry,cups[j])
        carried.add(o.customer)
      }
    }
    assert.deepEqual([...tapped],tickets.map(o=>o.customer))
    assert.deepEqual([...carried],tickets.map(o=>o.customer))
    assert.deepEqual(g,state)
    cast.dispose()
  }
})

test('a mid-walk load restores the door before the first paused frame',async()=>{
  const {startShift,minutesPerSecond}=await import('../sim/featured')
  for(const pace of ['day','hour'] as const)for(let i=0;i<34;i++){
    const {cast,g,find,arrivals,departures}=fixture(createGame(1))
    g.pace=pace
    assert.equal(startShift(g),null)
    g.orders=[]
    g.nextArrival=g.time+minutesPerSecond(g)*(8.75-i*.1)
    const before=structuredClone(g)
    cast.sync()
    await Promise.resolve()
    cast.animate(.1,false)
    assert.deepEqual(g,before)
    const a=find(g.approaching!)
    assert(a)
    doorClearance(a.position,arrivals,departures)
    cast.dispose()
  }
})

test('skip and reload include the time walk-ins spent crossing the room',async()=>{
  const {startShift,minutesPerSecond,skipLull}=await import('../sim/featured')
  const {MINUTES_PER_SECOND}=await import('../sim')
  for(const quality of [true,false])for(const advance of [0,5,9])for(const restore of [false,true]){
    const {cast,g,find}=fixture(createGame(42),quality)
    startShift(g)
    const rate=minutesPerSecond(g)
    g.orders=[]
    g.nextArrival=g.time+rate*(advance+6)
    g.nextIncident=g.time+60
    const names=['Ed','Jordan','Alma']
    const {customerPortrait}=await import('../sim/customers')
    g.approaching=names[0]
    g.walkIns=names.slice(1).map(customer=>({customer,after:.33,portrait:customerPortrait(customer)!}))
    const run=async(seconds:number)=>{
      for(let i=0;i<Math.round(seconds*20);i++){
        cast.sync()
        await Promise.resolve()
        cast.animate(.05,true,1)
        tick(g,.05*rate/MINUTES_PER_SECOND)
      }
    }
    if(!restore)await run(1)
    assert.equal(skipLull(g),null)
    const saved=structuredClone(g)
    cast.sync()
    assert.deepEqual(g,saved)
    await run(3)
    for(const [i,name] of names.entries()){
      const guest=find(name)
      assert(guest,name)
      const d=distance(guest.position,lane(i))
      assert(d<.15,JSON.stringify({quality,advance,restore,name,d}))
    }
    cast.dispose()
  }
})

test('a guest with a called cup can reach it before the next drink in progress moves up',async()=>{
  for(const quality of [true,false]){
    const g=createGame(42)
    openDay(g)
    const first=g.orders[0]
    Object.assign(first,{takeaway:true,party:1,paid:first.total,paidAt:g.time,status:'ready',readyAt:g.time})
    const next={...first,customer:'Taylor',id:'second',portrait:4}
    const later:Order={...first,customer:'Nina',id:'third',portrait:3,status:'making',readyAt:g.time+4}
    g.orders.push(next,later)
    const {cast,find,run}=fixture(g,quality)
    await run(.15,first)
    const waiting=find(later.customer)
    const called=find(next.customer)
    const cup=()=>called.userData.carry
    assert(distance(called.position,pickupMark)>.6)
    g.orders=[later]
    for(const o of [first,next])g.visits[o.customer]={day:g.day,rating:5,favorite:o.items[0].productId}
    for(let i=0;i<85&&!cup();i++){
      await run(.05,later)
      if(!cup())assert(distance(waiting.position,pickupMark)>.61,'blocked an earlier pickup')
    }
    assert.equal(cup()?.name,'carrying-'+next.id)
    await run(4,later)
    assert(distance(waiting.position,pickupMark)<.04)
    cast.dispose()
  }
})

test('a long walk with a tray does not empty the cups, and an occupied table keeps its progress on reload',async()=>{
  const {cast,g,run,find}=fixture(createGame(42))
  openDay(g)
  const [o]=g.orders
  Object.assign(o,{party:2,companions:[8],takeaway:false,chairs:['4-0','4-1']})
  await run(.3,o)
  g.orders=[]
  const since=g.time
  g.visits[o.customer]={day:g.day,rating:5,favorite:'latte-hot'}
  g.guests=[{customer:o.customer,portrait:o.portrait,party:o.party,companions:o.companions,chairs:o.chairs,
    pastry:'cookie',portions:2,since,until:since+21}]
  const progress=new Map<number,number>()
  for(let i=0;i<205;i++){
    g.time=since+(i+1)*.075
    await run(.05)
    for(let j=0;j<2;j++){
      const a=find(o.customer,j)
      if(!a?.userData.drink||progress.has(j))continue
      progress.set(j,a.userData.visitProgress)
      assert(i>55,'the tray crossed the room')
    }
  }
  assert.deepEqual([...progress.values()],[0,0])
  const lead=find(o.customer)
  assert(lead.userData.visitProgress>.12&&lead.userData.visitProgress<1)
  const restored=fixture(structuredClone(g))
  await restored.run(.1)
  assert(restored.find(o.customer).userData.visitProgress>.5)
  restored.cast.dispose()
  cast.dispose()
})

test('a waiting guest can present a card during checkout but only clears the reader after payment',async()=>{
  for(const quality of [true,false]){
    const {cast,g,find,run}=fixture(createGame(42),quality)
    openDay(g)
    const first=g.orders[0]
    const next={...first,id:'second',customer:'Tina',portrait:(first.portrait+2)%16}
    g.orders.push(next)
    await run(.3,first)
    g.tillFreeAt=g.time+1.75
    assert.equal(startOrder(g,first.id),null)
    assert.equal(first.checkoutAt,g.time+1.75)
    await run(.5,next)
    const front=find(first.customer),other=find(next.customer)
    assert.equal(front.userData.paymentTime,undefined)
    tick(g,1)
    assert.equal(first.paid,undefined)
    await run(.4,next)
    assert(Number(front.userData.paymentTime)>0)
    const before=structuredClone(g)
    await run(2.15,next)
    assert.equal(front.userData.paymentTime,tapTime.arrive)
    assert.equal(other.userData.paymentTime,undefined)
    assert.deepEqual(g,before)
    tick(g,(first.checkoutAt!-g.time)/MINUTES_PER_SECOND+.0001)
    assert.equal(first.paid,first.total)
    await run(.05,next)
    assert(Number(front.userData.paymentTime)>=tapTime.approve)
    await run(1.6,next)
    assert.equal(front.userData.paymentTime,undefined)
    assert(distance(other.position,lane(0))<.025)
    cast.dispose()
  }
})

test('the queue keeps the aisle chair clear while the first diner carries a tray across',async()=>{
  for(const occupied of [false,true]){
    const game=createGame(13)
    Object.assign(game.decor,openingRoom())
    const {g,cast,seen,find,run}=fixture(game,true,'ffffmmmmffmmfmfm')
    openDay(g)
    const one=g.orders[0]
    one.items=[{productId:'latte-hot',name:'Latte',price:5,qty:2}]
    const diner='Sue',chairs=['9-1']
    // Seat 9-1 faces the path to the till in the opening layout.
    const tickets=['Sue','Jasper','Jack','Daisy','Rima','Elle','Marco','Caleb'].map((customer,i)=>({
      ...one,customer,id:'aisle'+i,party:1,takeaway:i!==0,portrait:i,chairs:i?undefined:chairs,
    }))
    g.orders=tickets.slice()
    // Jay is waiting for a drink that takes longer than the next eight.
    if(occupied)g.orders.push({...one,customer:'Jay',id:'stand',portrait:14,party:1,
      takeaway:true,status:'making',paidAt:g.time,paid:one.total})
    await run(.2)
    const paid=new Set<string>(),collected=new Set<string>()
    let left=0
    const interval=occupied?18:20
    for(let i=0;i<400;i++){
      if(i%interval===0&&g.orders.length>Number(occupied)){
        const o=g.orders.shift()!
        Object.assign(o,{status:'ready',paidAt:g.time,paid:o.total,readyAt:g.time})
        g.visits[o.customer]={day:g.day,rating:5,favorite:o.items[0].productId,takeaway:o.takeaway}
        if(o.customer===diner)g.guests=[{customer:diner,portrait:o.portrait,party:1,chairs,until:g.time+30}]
        g.today.served++
      }
      await run(.05)
      for(const a of seen()){
        const {customer,carry,paymentTime}=a.userData
        if(paymentTime!==undefined)paid.add(customer)
        if(carry)collected.add(customer)
        if(customer!=='Jay'&&!paid.has(customer)&&a.position.z> -6.6)left=Math.min(left,a.position.x)
      }
    }
    assert.deepEqual([...paid],tickets.map(o=>o.customer))
    assert.equal(collected.size,tickets.length)
    assert.equal(find(diner).userData.seat,chairs[0])
    assert.equal(find(diner).userData.activity,'seated')
    assert.ok(left>-.5,'the queue spilled into the space beside the chair')
    if(occupied)assert(distance(find('Jay').position,pickupMark)<.04)
    cast.dispose()
  }
})
