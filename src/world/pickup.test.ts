import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {createGame,openDay,type Order} from '../sim'
import {dispose} from './build'
import {collectAt,stepToPickup,receive} from './collection'
import {pickupStand} from './pickup'
import {registerPosition} from './places'

function fixture(){
  const g=createGame()
  openDay(g)
  const sample=g.orders[0]
  const parent=new T.Group()
  const stand=pickupStand(parent,g)
  const add=(id:string,productId:string,qty=1):Order=>({...sample,id,customer:id,status:'ready',takeaway:true,
    items:[{productId,name:productId,price:4,qty}],total:4*qty})
  const root=(o:Order)=>parent.getObjectByName('pickup-'+o.id)!
  const parcel=(o:Order)=>root(o).getObjectByName('carrying-'+o.id)!
  return {g,add,stand,parent,root,parcel}
}

test('only finished orders reach the counter, stay clear of the edge, and transfer to one guest',()=>{
  const {g,add,stand,parent,root,parcel}=fixture()
  const a=add('Cam','latte-hot'),b=add('Lee','matcha-iced',2),c=add('Tom','hat')
  g.orders=[a,b,c]
  c.status='waiting'
  stand.sync(c,b)
  assert.equal(parent.children.length,2)
  assert.ok(!root(c))
  const first=parcel(a),second=parcel(b)
  assert.ok(root(b).position.x>root(a).position.x)
  stand.sync(b,b)
  assert.equal(parcel(b),second)
  const from=first.getWorldPosition(new T.Vector3())
  const paid=stand.take(a)!
  assert.equal(paid,first)
  assert.ok(paid.position.distanceTo(from)<.0001)
  assert.equal(paid.parent,null)
  assert.equal(stand.take(a),undefined)
  g.orders.shift()
  c.status='ready'
  stand.sync(c,b)
  assert.equal(parent.children.length,2)
  assert.equal(parcel(b),second)
  assert.ok(parcel(c))
  b.status='making'
  stand.sync(c)
  assert.ok(!root(b))
  assert.equal(parent.children.length,1)
  stand.dispose()
  assert.equal(parent.children.length,0)
  dispose(paid)
})

test('two orders fit on the register at once for any combination of cup, tray and bag',()=>{
  const {g,add,stand,parent,parcel}=fixture()
  const items=['latte-hot','matcha-iced','mug','bagel','espresso-hot']
  for(const product of items)for(const next of items)for(const count of [1,4]){
    const a=add('Jane',product,count),b=add('Andy',next,5-count)
    b.takeaway=false
    g.orders=[a,b]
    stand.sync()
    parent.updateMatrixWorld(true)
    const boxes=[a,b].map(o=>new T.Box3().setFromObject(parcel(o),true))
    for(const b of boxes){
      assert.ok(b.min.x>-.18&&b.max.x<.686)
      assert.ok(b.min.z>-.453&&b.max.z<-.154)
      assert.ok(Math.abs(b.min.y-registerPosition[1])<.00001)
    }
    assert.ok(!boxes[0].intersectsBox(boxes[1]))
  }
  stand.dispose()
})

test('a pickup stays on the counter through the reach, then lifts clear in both lines',()=>{
  const {g,add,stand}=fixture()
  for(const beside of [true,false])for(const product of ['mug','bagel','latte-hot','matcha-iced']){
    const order=add('Jane',product,product==='matcha-iced'?3:1)
    g.orders=[order]
    stand.sync(order,beside?order:undefined)
    const parcel=stand.take(order)!
    const start=parcel.position.clone(),angle=parcel.quaternion.clone()
    const customer=beside?{x:.624,z:-.91,yaw:-.16}:{x:0,z:-.88,yaw:0}
    const at={...customer}
    collectAt(customer,parcel)
    let n=0
    const turn=new T.Quaternion(),up=new T.Vector3(0,1,0)
    while(stepToPickup(customer,parcel,.025)){
      assert.ok(++n<50)
      const pose=parcel.userData.collect!
      const bag=parcel.userData.kind==='bag'
      parcel.position.set(bag?.323:.15,bag?.837:1.149,bag?.062:.331)
      parcel.quaternion.identity()
      receive(parcel,pose)
      turn.setFromAxisAngle(up,customer.yaw)
      const world=parcel.position.clone().applyQuaternion(turn).add(new T.Vector3(customer.x,0,customer.z))
      if(n<=14){
        assert.ok(world.distanceTo(start)<.00001)
        assert.ok(turn.multiply(parcel.quaternion).angleTo(angle)<.00001)
      }
      if(n===23)assert.ok(world.y>start.y+.027)
      if(n>14&&world.z>-.48)assert.ok(world.y>=start.y-.0001)
    }
    assert.ok(n>=42)
    assert.ok(Math.abs(customer.x-at.x)<.0001&&Math.abs(customer.z-at.z)<.0001)
    dispose(parcel)
  }
  stand.dispose()
})

test('a running tab can be credited while a paid pickup waits beside the till',()=>{
  const {g,add,stand,parent,root,parcel}=fixture()
  const unpaid=add('Lee','latte-hot'),paid=add('Hugo','matcha-iced')
  g.orders=[unpaid]
  stand.sync(unpaid,undefined,[paid])
  const cup=parcel(unpaid),held=parcel(paid)
  const receipt=root(unpaid).children.at(-1)
  assert.ok(root(unpaid).position.x<root(paid).position.x)
  unpaid.remedy='credit'
  stand.sync(unpaid,undefined,[paid])
  assert.equal(parcel(unpaid),cup)
  assert.notEqual(root(unpaid).children.at(-1),receipt)
  assert.equal(receipt?.parent,null)
  assert.equal(stand.take(paid),held)
  assert.equal(parent.children.length,1)
  dispose(held)
  stand.dispose()
})

test('a staff sale can reach a free counter position in the same tick',()=>{
  const {g,add,stand}=fixture()
  const o=add('Lee','espresso-hot')
  g.orders=[]
  for(const slot of [0,1] as const){
    const cup=stand.take(o,slot)!
    const box=new T.Box3().setFromObject(cup,true)
    assert.ok(Math.abs(box.min.y-registerPosition[1])<.00001)
    assert.equal(box.min.x>.34,!!slot)
    dispose(cup)
  }
  stand.dispose()
})

test('three simultaneous orders stay in the same places when looking at the other slips',()=>{
  const {g,add,stand,parent,parcel,root}=fixture()
  for(const product of ['latte-hot','matcha-iced','mug','bagel']){
    const a=add('Andy','matcha-iced',3),b=add('Peter','latte-hot',2),c=add('Marco',product,3),d=add('Cam','espresso-hot')
    b.takeaway=false
    c.takeaway=product!=='latte-hot'
    g.orders=[a,b,c,d]
    stand.sync(a,a)
    assert.equal(parent.children.length,3)
    const props=[a,b,c].map(o=>parcel(o))
    parent.updateMatrixWorld(true)
    const boxes=props.map(p=>new T.Box3().setFromObject(p,true))
    assert(boxes[2].min.z>=-.083&&boxes[2].max.z<.32)
    assert(boxes[2].min.x>=-.16&&boxes[2].max.x<.47)
    assert(!boxes[2].intersectsBox(boxes[1])&&!boxes[2].intersectsBox(boxes[0]))
    const pos=[a,b,c].map(o=>root(o).position.clone())
    for(const choice of [c,b,a,d]){
      stand.sync(choice,a)
      for(const [i,o] of [a,b,c].entries()){
        assert.equal(parcel(o),props[i])
        assert(root(o).position.equals(pos[i]))
      }
    }
    const first=stand.take(a)!
    g.orders.shift()
    stand.sync(c,b)
    assert.equal(parcel(b),props[1])
    assert(root(d).position.equals(pos[0])||root(d).position.x>.4)
    dispose(first)
    stand.dispose()
  }
})
