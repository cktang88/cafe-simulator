import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from 'three'
import {createGame,openDay} from '../sim'
import {amountDue} from '../sim/cupCheck'
import {cents} from '../sim/common'
import {oak} from '../sim/design'
import {receiptKey,register,registerLines,registerTicket} from './register'
import {registerPosition} from './places'
import {staticMeshes} from './backAO'

test('subtotal, pastry and oat milk surcharge reconcile with the original sale',()=>{
  const g=createGame()
  openDay(g)
  const o=g.orders[0]
  o.items[0].qty=2
  o.items[0].price=5.1
  o.items.push({name:'Roll',qty:1,productId:'roll',price:3.77})
  o.total=15.47
  o.modifier='Oat milk'
  g.products.find(p=>p.id===o.items[0].productId)!.price=7
  assert.deepEqual(registerLines(o).map(row=>row.price),[10.2,1.5,3.77])
  o.remedy='credit'
  o.items.push({name:'Mug',qty:1,productId:'mug',price:14.5})
  o.total=29.97
  const prices=registerLines(o).map(row=>row.price)
  assert.deepEqual(prices,[10.2,1.5,3.77,14.5,-1.46])
  assert.equal(cents(prices.reduce((a,b)=>a+b)),amountDue(o))
  o.items.pop()
  delete o.remedy
  o.total=13.97
  o.modifier='Extra hot'
  assert.equal(registerLines(o)[1].price,0)
})

test('the register stays attached to its stand and repaints once per lead ticket change',t=>{
  Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'Path2D');Reflect.deleteProperty(globalThis,'document')})
  const g=createGame(),stand=new T.Group(),live=new T.Group()
  stand.position.set(...registerPosition)
  stand.rotation.y=-.42
  let selected:string|undefined
  const screen=register(stand,g,oak,live,()=>selected)
  assert.equal(screen.parent,live)
  assert.equal(staticMeshes(live).length,0)
  assert.equal(screen.castShadow,false)
  const at=stand.localToWorld(new T.Vector3(0,.211,.011))
  assert.ok(at.distanceTo(screen.position)<1e-8)
  const texture=(screen.material as T.MeshStandardMaterial).map!
  const idle=(texture.image as HTMLCanvasElement).toDataURL()
  const paint=()=>{
    const version=texture.version
    ;(screen.onBeforeRender as ()=>void)()
    return texture.version-version
  }
  assert.equal(paint(),0)
  openDay(g)
  assert.equal(paint(),1)
  assert.ok((texture.image as HTMLCanvasElement).toDataURL()!==idle)
  assert.equal(paint(),0)
  g.orders.push({...g.orders[0],id:'order-2',customer:'Sam'})
  assert.equal(paint(),0)
  selected=g.orders[1].id
  assert.equal(paint(),1,'selecting a different guest repaints the display')
  selected=g.orders[0].id
  assert.equal(paint(),1)
  selected=undefined
  g.orders[0].status='making'
  assert.equal(paint(),1)
  g.orders[0].status='ready'
  assert.equal(paint(),0)
  g.orders[0].assigned='player'
  assert.equal(paint(),1,'player pickup becomes the default')
  g.orders[0].remedy='credit'
  assert.equal(paint(),1,'a price adjustment on a ready order repaints immediately')
  assert.equal(paint(),0)
  selected=g.orders[1].id
  assert.equal(paint(),1)
  g.orders.pop()
  assert.equal(paint(),1,'the selected guest left and pickup is visible again')
  g.orders.pop()
  assert.equal(paint(),1)
  assert.ok((texture.image as HTMLCanvasElement).toDataURL()===idle)
  g.closeHour--
  assert.equal(paint(),1)
  assert.equal(paint(),0)
})

test('the register attaches upcharges to individual cups on a full mixed ticket',()=>{
  const g=createGame()
  openDay(g)
  const o=g.orders[0]
  o.modifier='Decaf'
  o.party=3
  o.items=[
    {name:'Latte',productId:'latte-hot',qty:1,price:4.5},
    {name:'Latte',productId:'latte-hot',qty:1,price:4.5,modifier:'Extra shot'},
    {name:'Matcha',productId:'matcha-iced',qty:1,price:5,modifier:'Oat milk'},
    {name:'Cookie',productId:'cookie',qty:1,price:3},
    {name:'Mug',productId:'mug',qty:1,price:14.5},
  ]
  o.total=33.25
  o.remedy='credit'
  const lines=registerLines(o)
  assert.deepEqual(lines.map(l=>[l.name,l.price]),[
    ['Latte',4.5],['Decaf',0],['Latte',4.5],['Extra shot',1],['Matcha',5],
    ['Oat milk',.75],['Cookie',3],['Mug',14.5],['25% off one drink',-1.13],
  ])
  assert.equal(cents(lines.reduce((sum,row)=>sum+row.price,0)),amountDue(o))
})

test('receipt updates follow the same ticket across payment, edits, dismissal and a quiet register',()=>{
  const g=createGame()
  openDay(g)
  const [first]=g.orders
  const key=()=>receiptKey(g,registerTicket(g,first.id))
  const before=key()
  g.time++
  assert.equal(key(),before)
  first.checkoutAt=g.time+.3
  assert.notEqual(key(),before)
  delete first.checkoutAt
  first.paid=first.total
  const paid=key()
  assert.notEqual(paid,before)
  first.status='ready'
  assert.notEqual(key(),paid)
  const pickup=key()
  first.remedy='credit'
  assert.notEqual(key(),pickup)
  g.orders.splice(0)
  const idle=key()
  assert.equal(idle,'hours/'+g.openHour+'/'+g.closeHour)
  g.closeHour++
  assert.notEqual(key(),idle)
})
