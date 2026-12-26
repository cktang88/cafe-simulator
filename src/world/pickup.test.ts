import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {createGame,openDay,type Order} from '../sim'
import {dispose} from './build'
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
