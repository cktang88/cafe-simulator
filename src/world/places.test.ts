import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,openDay} from '../sim'
import {resolveDesign} from '../sim/design'
import {makePicker,pastryStands,registerPosition,serviceDoorPosition,specialBoard} from './places'

const vector=([x,y,z]:readonly number[])=>({x,y,z})
const ray=(from:readonly number[],to:readonly number[])=>{
 const delta=to.map((v,i)=>v-from[i]),len=Math.hypot(...delta)
 return [vector(from),vector(delta.map(d=>d/len))] as const
}

test('the near product wins when stations overlap and the far wall cannot be used across the room',()=>{
 const g=createGame()
 const pick=makePicker('floor',g)
 const behind=[-.1,1.624,1.38]
 assert.equal(pick(...ray(behind,[.2,1.26,0])),'register')
 assert.equal(pick(...ray(behind,[1.755,1.26,0])),'bakery')
 assert.equal(pick(...ray(behind,[-1.56,1.26,0])),'espresso')
 assert.equal(pick(...ray(behind,[.18,1.25,3.85])),'tea')
 assert.equal(pick(...ray(behind,[.18,2.2,4.21])),'menu')
 assert.equal(pick(...ray(behind,serviceDoorPosition)),null)
 assert.equal(pick(...ray([-2.4,1.62,2],serviceDoorPosition)),'passage')
 assert.equal(pick(...ray([0,1.62,-5.6],[0,1.62,-8])),'hours')
 const merch=ray([-2.74,1.62,-3.1],[-4.74,1.55,-3.2])
 assert.equal(pick(...merch),'merch')
 g.decor.design={...resolveDesign('oak'),retail:'none'}
 assert.equal(makePicker('floor',g)(...merch),null)
})

test('a guest in line and a seated guest have different interactions; no stale ticket on departure',()=>{
 const g=createGame()
 openDay(g)
 const o=g.orders[0]
 const pick=makePicker('floor',g)
 const first={visible:true,position:vector([0,0,-.98]),userData:{customer:o.customer,activity:'waiting'}}
 const look=ray([-.1,1.624,1.38],[0,1.62,-.98])
 assert.equal(pick(...look,[first]),'ticket:'+o.id)
 first.visible=false
 assert(!pick(...look,[first])?.startsWith('ticket:'))
 first.visible=true
 g.orders=[]
 assert(!pick(...look,[first])?.startsWith('ticket:'))
 first.userData.activity='seated'
 g.guests=[{customer:o.customer,portrait:o.portrait,party:1,until:g.time+20}]
 assert.equal(pick(...ray([1.2,1.6,-1.5],[0,1.21,-.98]),[first]),'guest:'+o.customer)
})

test('a walk can reach every shelving bay, the cooling rack and the fire door',()=>{
 const g=createGame(),from=[0,1.62,.24]
 for(const [room,tests] of Object.entries({
   stock:{baking:[-1.84,.863,.226],roastery:[-1.89,1.77,-1.314],supplies:[-1.822,1.379,.043],
    dairy:[2.03,1.88,-.15],produce:[2.03,1.18,-.15],desk:[.244,1.11,-2.021]},
   kitchen:{bench:[0,1.021,.672],oven:[2.03,1.231,-.083],rack:[-1.8,1.323,-1.11],bakery:[.17,1.165,-2.192]},
 })){
   const pick=makePicker(room as 'kitchen'|'stock',g)
   assert.equal(pick(...ray(from,[0,1.601,2.41])),'floor')
   for(const [key,target] of Object.entries(tests))assert.equal(pick(...ray(from,target)),key)
 }
})

test('the screen is reachable from both corners of the till without targeting the pastry case',()=>{
 const pick=makePicker('floor',createGame())
 const [x,y,z]=registerPosition
 for(const eye of [[-.103,1.624,1.38],[.982,1.615,.946],[1.293,1.615,.917]]){
   for(const offset of [-1,0,1]){
     assert.equal(pick(...ray(eye,[x+offset*.117,y+.207,z+offset*.053])),'register')
   }
   assert.equal(pick(...ray(eye,[1.395,1.19,.082])),'bakery')
 }
})

test('an owner and a visitor can both point to the actual pastry and the special',()=>{
  const pick=makePicker('floor',createGame())
  const behind=[-.103,1.624,1.38]
  for(const [x,y,z] of pastryStands){
    for(const eye of [behind,[x,1.615,-1.14]])assert.equal(pick(...ray(eye,[x,y+1.08,z])),'bakery')
  }
  const [x,y,z]=specialBoard
  for(const eye of [behind,[x,1.615,-1.14]])assert.equal(pick(...ray(eye,[x,y+1.036,z])),'menu')
  assert.equal(pick(...ray(behind,[-.71,1.05,.11])),'espresso')
})

test('the same reticle tracks service, clearing and neighbours at a shared table',()=>{
  const g=createGame()
  g.decor.layout[7]='communal'
  openDay(g)
  const pick=makePicker('floor',g)
  const aim=ray([2.36,1.616,-4.1],[3.63,.79,-4.486])
  assert.equal(pick(...aim),'decor')
  g.clearing=[{chairs:['7-1'],cups:'iced',plates:1,water:false,from:g.time,due:g.time+8,returned:false}]
  assert.equal(pick(...aim),'clear:7')
  const seat=vector([3.165,0,-5.015])
  const guest={visible:true,position:seat,userData:{customer:'Kai',activity:'seated'}}
  g.guests=[{customer:'Kai',portrait:1,party:1,chairs:['7-0'],until:g.time+20}]
  assert.equal(pick(...ray([2.37,1.616,-5.025],[seat.x,1.29,seat.z]),[guest]),'guest:Kai')
  assert.equal(pick(...aim,[guest]),'clear:7')
  delete g.clearing
  assert.equal(pick(...aim,[guest]),'decor')
})

test('aiming at an order on the counter serves its owner even with a different ticket selected',()=>{
  const g=createGame()
  openDay(g)
  const pick=makePicker('floor',g)
  const orders=['A','B'].map((id,i)=>({...g.orders[0],customer:id,id,portrait:i,status:'ready' as const}))
  g.orders=orders
  const items=orders.map(({id},i)=>({visible:true,position:vector([.13+.435*i,1.036,-.38]),
    userData:{ticket:id,pickup:{width:.156,height:.206,depth:.281}}}))
  for(const eye of [[-.103,1.624,1.38],[.4,1.591,-1.45]]){
    for(const [i,item] of items.entries()){
      const {x,z}=item.position
      assert.equal(pick(...ray(eye,[x,1.109,z]),items),'ticket:'+orders[i].id)
      assert.equal(pick(...ray(eye,[x,1.038,z+.124]),items),'ticket:'+orders[i].id)
    }
    assert.equal(pick(...ray(eye,[.35,1.13,-.33]),items),'register')
  }
  g.orders=[]
  assert.equal(pick(...ray([0,1.66,.8],[.13,1.16,-.38]),items),'register')
})
