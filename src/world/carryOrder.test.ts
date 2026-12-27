import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from 'three'
import {createGame,openDay} from '../sim'
import {dispose} from './build'
import {carryOrder} from './carryOrder'

test('orders keep individual seals and leave with the correct package, even at the four-cup limit',()=>{
  const g=createGame()
  openDay(g)
  const example=g.orders[0]
  const line=(id:string,qty:number)=>({productId:id,name:id,price:4,qty})
  for(const id of ['latte-hot','matcha-iced','espresso-hot','bagel','mug','shirt'])
    for(const takeaway of [true,false])
      for(const qty of [1,2,3,4])
        for(const extra of [false,true]){
          const p=g.products.find(p=>p.id===id)!
          const order={...example,takeaway,items:extra?[line(id,qty),line('cookie',1)]:[line(id,qty)]}
          const carried=carryOrder(g,order)!
          assert.equal(carried.userData.kind,p.temp?(qty>1||extra?'tray':'cup'):'bag')
          if(p.temp){
            const mark:T.Material[]=[]
            carried.traverse(o=>{
              if(o instanceof T.Mesh&&o.name==='cup-seal')mark.push(o.material)
            })
            assert.equal(mark.length,takeaway?qty:0)
            assert.equal(new Set(mark).size,+takeaway)
            assert.equal(!!carried.getObjectByName('folded-packet'),extra)
            assert.equal(carried.children.filter(c=>c.name===(takeaway?'takeaway-':'ceramic-')+id).length,qty)
          }else assert.ok(carried.getObjectByName((p.category==='merch'?'merchandise':'bakery')+'-bag'))
          let count=0,faces=0
          carried.traverse(o=>{
            if(!(o instanceof T.Mesh))return
            count++
            faces+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
          })
          const extent=new T.Box3().setFromObject(carried,true).getSize(new T.Vector3())
          assert.ok(extent.x<.301&&extent.y<.362&&extent.z<.269,JSON.stringify(extent))
          assert.ok(count<=19&&faces<=5300,`${count} calls and ${faces} faces for ${id} × ${qty}`)
          dispose(carried)
        }
  assert.equal(carryOrder(g,{...example,items:[]}),undefined)
})

test('a tray holds the ordered drinks in ticket order without an imaginary food packet',()=>{
  const g=createGame()
  openDay(g)
  const line=(id:string,modifier:string)=>({productId:id,name:id,price:4,qty:1,...(modifier?{modifier}:{})})
  const drinks=[line('espresso-hot',''),line('latte-iced','Oat milk'),line('matcha-iced','Light ice')]
  for(const takeaway of [true,false])for(const extra of [true,false]){
    const items=extra?[...drinks,line('cookie','')]:drinks
    const tray=carryOrder(g,{...g.orders[0],takeaway,party:3,items})!
    assert.equal(tray.userData.kind,'tray')
    const prefix=takeaway?'takeaway-':'ceramic-'
    const cups=tray.children.filter(c=>c.name.startsWith(prefix))
    assert.deepEqual(cups.map(c=>c.name),drinks.map(d=>prefix+d.productId))
    assert.equal(!!tray.getObjectByName('folded-packet'),extra)
    const spots=cups.map(c=>c.position)
    for(const [i,spot] of spots.entries())for(const other of spots.slice(i+1))
      assert.ok(spot.distanceTo(other)>.104)
    let draws=0
    const seals=new Set<T.Material>()
    tray.traverse(m=>{
      if(m instanceof T.Mesh)draws++
      if(m instanceof T.Mesh&&m.name==='cup-seal')seals.add(m.material)
    })
    assert.equal(seals.size,+takeaway)
    assert.ok(draws<=23,'unexpected draw calls '+draws)
    dispose(tray)
  }
})

test('mixed trays retain drinks and bakery packets even when the pastry is rung first',()=>{
  const g=createGame()
  openDay(g)
  const line=(productId:string)=>({productId,name:productId,price:4,qty:1})
  for(const takeaway of [true,false]){
    const items=[line('croissant'),line('latte-hot')]
    const tray=carryOrder(g,{...g.orders[0],takeaway,items})!
    assert.equal(tray.userData.kind,'tray')
    assert(tray.getObjectByName('folded-packet'))
    assert(tray.getObjectByName((takeaway?'takeaway-':'ceramic-')+'latte-hot'))
    assert(!tray.getObjectByName('bakery-bag'))
    dispose(tray)
  }
})

test('dine-in drinks keep their poured design and a lined tray through handoff',t=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)},Path2D})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document');Reflect.deleteProperty(globalThis,'Path2D')})
  const g=createGame()
  openDay(g)
  const p=g.products.find(p=>p.id==='latte-hot')!
  const line={productId:p.id,name:p.name,price:p.price,qty:2}
  const order={...g.orders[0],items:[line],takeaway:false}
  const prints=(['heart','rosetta'] as const).map(pour=>{
    p.pour=pour
    const tray=carryOrder(g,order)!
    t.after(()=>dispose(tray))
    const mat=tray.getObjectByName('serving-mat') as T.Mesh
    assert.ok(mat&&!mat.castShadow)
    const foam:T.Texture[]=[]
    tray.traverse(o=>{
      if(o!==mat&&o instanceof T.Mesh&&o.material.map)foam.push(o.material.map)
    })
    assert.equal(foam.length,1,'all copies of a recipe share one milk texture')
    return (foam[0].image as HTMLCanvasElement).toDataURL()
  })
  assert.ok(prints[0]!==prints[1])
  const carrier=carryOrder(g,{...order,takeaway:true})!
  t.after(()=>dispose(carrier))
  assert.equal(carrier.getObjectByName('serving-mat'),undefined)
  assert.ok(carrier.getObjectByName('carrier-contact'))
})

test('iced drinks share the requested milk blend with individual swirls in each glass',t=>{
  const g=createGame()
  openDay(g)
  const product=g.products.find(p=>p.id==='matcha-iced')!
  function show(modifier:string){
    const order={...g.orders[0],modifier,takeaway:true,
      items:[{productId:product.id,name:product.name,price:product.price,qty:2}]}
    const tray=carryOrder(g,order)!
    t.after(()=>dispose(tray))
    const columns=tray.getObjectsByProperty('name','cold-blend') as T.Mesh[]
    assert.equal(columns.length,2)
    assert.equal(columns[0].material,columns[1].material)
    const [first,second]=columns.map(o=>o.geometry.attributes.color)
    assert.notDeepEqual(first.array,second.array)
    const p=columns[0].geometry.attributes.position
    const floor=Array.from({length:p.count},(_,i)=>i).find(i=>p.getY(i)<-.063)!
    assert.ok(first.getY(0)<first.getY(floor),'green tea over milk')
    return first.array
  }
  assert.notDeepEqual(show(''),show('Oat milk'))
})
