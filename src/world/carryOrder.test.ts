import {test} from 'node:test'
import {strict as assert} from 'node:assert'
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
