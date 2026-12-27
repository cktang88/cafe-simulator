import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from 'three'
import {createGame,editProduct,orderMerch} from '../sim'
import {oak} from '../sim/design'
import {setSpotlight} from '../sim/merchandising'
import {dispose,mat} from './build'
import type {Palette} from './interior'
import {retail} from './retail'
import {barY} from './shop'
import {trayOrder} from './retailPlan'

function materials(){
  return {
    brass:mat(oak.metal),wood:mat(oak.wood),trim:mat(oak.trim),panels:mat(oak.panels),
    iron:mat(oak.iron),ceramic:mat(oak.ceramic),leaf:mat(0x466631),design:{...oak},
  } as Palette
}
function instances(root:T.Group,id:string){
  const g=root.getObjectByName('retail-item:'+id)
  if(!g)return 0
  const meshes=g.children as T.InstancedMesh[]
  const total=meshes[0].count
  assert.ok(meshes.every(m=>m.count===total))
  assert.equal(g.visible,total>0)
  return total
}

test('the case updates all pastry material layers together and only redraws when visible stock changes',async t=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)},Path2D})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document');Reflect.deleteProperty(globalThis,'Path2D')})
  const g=createGame()
  const p=g.products.find(o=>o.id==='cookie')!
  const m=materials()
  m.design.retail='none'
  const {root,sync}=await retail(m,g)
  t.after(()=>dispose(root))
  const strips:T.Mesh[]=[]
  root.traverse(o=>{
    if(o instanceof T.Mesh&&o.material.name==='Pastry shelf lights')strips.push(o)
  })
  assert.equal(strips.length,1,'the two pastry lights must batch')
  const light=strips[0],bounds=new T.Box3().setFromObject(light,true)
  assert.equal(light.castShadow,false)
  assert.ok(bounds.min.y>barY+.365&&bounds.max.y<barY+.616)
  assert.ok(bounds.min.z>-.307&&bounds.max.z<-.29)
  assert.ok(bounds.min.x>1.21&&bounds.max.x<2.3)
  assert.equal(instances(root,'cookie'),6)
  assert.equal(instances(root,'croissant'),6)
  const countAtPass=(id:string)=>{
    const item=root.getObjectByName('retail-item:'+id)!.children[0] as T.InstancedMesh
    const m=new T.Matrix4()
    let pieces=0
    for(let i=0;i<item.count;i++){
      item.getMatrixAt(i,m)
      if(m.elements[12]<1.1)pieces++
    }
    return pieces
  }
  assert.equal(countAtPass('cookie'),2)
  assert.equal(countAtPass('croissant'),2)
  assert.equal(sync(),false)
  p.stock=1
  assert.equal(sync(),true)
  assert.equal(instances(root,'cookie'),1)
  assert.equal(countAtPass('cookie'),0)
  assert.equal(sync(),false)
  p.stock=0
  assert.equal(sync(),true)
  assert.equal(instances(root,'cookie'),0)
  p.stock=2
  assert.equal(sync(),true)
  assert.equal(instances(root,'cookie'),2)
  assert.equal(editProduct(g,p.id,{enabled:false}),null)
  assert.equal(sync(),true)
  assert.equal(instances(root,'cookie'),0)
  assert.equal(instances(root,'mug'),0)
})

test('the counter offers an available special, then switches to the correct hours without repainting the case',async t=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)},Path2D})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document');Reflect.deleteProperty(globalThis,'Path2D')})
  const g=createGame()
  const m=materials()
  m.design.retail='none'
  const {root,sync}=await retail(m,g)
  t.after(()=>dispose(root))
  const maps=new Map<string,T.Texture>()
  root.traverse(o=>{
    if(o instanceof T.Mesh&&o.material.map?.name)maps.set(o.material.map.name,o.material.map)
  })
  const card=maps.get('Counter special')!
  const tags=maps.get('Retail price tickets')!
  const initial=card.version,originalTags=tags.version
  const first=g.products.find(p=>p.special)!
  assert.equal(sync(),false)
  assert.equal(editProduct(g,first.id,{name:'Iced spring matcha',price:6.25}),null)
  assert.equal(sync(),true)
  assert.equal(card.version,initial+1)
  g.inventory.matcha.qty-=4
  assert.equal(sync(),false)
  g.inventory.matcha.qty=0
  assert.equal(sync(),true)
  g.closeHour--
  assert.equal(sync(),true)
  assert.equal(card.version,initial+3)
  assert.equal(sync(),false)
  assert.equal(tags.version,originalTags)
  assert.equal(editProduct(g,'croissant',{special:true}),null)
  assert.equal(sync(),true)
  assert.equal(card.version,initial+4)
  assert.equal(tags.version,originalTags+1)
})

test('pastry bays give up their supplies in order and keep one draw per finish',async t=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)},Path2D})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document');Reflect.deleteProperty(globalThis,'Path2D')})
  const g=createGame(),m=materials()
  m.design.retail='none'
  const {root,sync}=await retail(m,g)
  t.after(()=>dispose(root))
  let calls=0,faces=0
  root.traverseVisible(o=>{
    if(!(o instanceof T.Mesh))return
    calls++
    const n=o.geometry.index?.count??o.geometry.attributes.position.count
    faces+=Math.min(n,o.geometry.drawRange.count)/3*(o.count??1)
  })
  assert.ok(calls<=26&&faces<56000,`opening case uses ${calls} calls, ${faces} faces`)
  const supplies=root.getObjectByName('Pastry supplies')!
  const pastry=g.products.find(p=>p.id==='croissant')!
  for(const item of g.products)if(item.category==='bakery')item.enabled=item===pastry
  for(const used of [0,1,3,4,2,5,6,0]){
    pastry.enabled=used!==0
    pastry.stock=used*4
    sync()
    const occupied=new Set<number>()
    let draws=0
    supplies.traverseVisible(o=>{
      if(!(o instanceof T.Mesh))return
      draws++
      const {index,attributes:{position:p},drawRange}=o.geometry
      assert.ok(drawRange.count>0&&drawRange.count<=(index?.count??p.count))
      for(let i=0;i<drawRange.count;i++){
        const v=index?index.getX(i):i
        const x=Math.round((p.getX(v)-1.405)/.35)
        const row=Math.round((p.getY(v)-barY-.17-.092)/.241)
        occupied.add(x+row*3)
      }
    })
    assert.ok(draws<=4)
    assert.deepEqual(occupied,new Set(trayOrder.slice(used)))
  }
})

test('the live rack stays over the panel rail, replaces empty facings and supports both joinery styles',async t=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)},Path2D})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document');Reflect.deleteProperty(globalThis,'Path2D')})
  for(const style of ['shelves','pegboard'] as const){
    const g=createGame()
    const merchandise=g.products.filter(p=>p.category==='merch')
    for(const p of merchandise){p.enabled=true;p.stock=5}
    const m=materials()
    m.design.retail=style
    const {root,sync}=await retail(m,g)
    t.after(()=>dispose(root))
    const rack=root.getObjectByName('retail-rack')!
    const bounds=new T.Box3().setFromObject(rack)
    assert.ok(bounds.min.x>=-4.994 && bounds.max.x<=-4.7,JSON.stringify(bounds))
    assert.ok(bounds.min.z>=-4.39 && bounds.max.z<=-2.04,JSON.stringify(bounds))
    assert.ok(bounds.min.y>=1.09 && bounds.max.y<=2.87,JSON.stringify(bounds))
    const mug=merchandise.find(p=>p.base==='mug')!
    for(const item of merchandise)assert.ok(instances(root,item.id)>0,item.name)
    assert.equal(sync(),false)
    const pick=rack.getObjectByName('retail-spotlight')!
    assert.equal(pick.visible,false)
    assert.equal(setSpotlight(g,'shirt',true),null)
    assert.equal(sync(),true,'update tickets on an unchanged hanger')
    assert.equal(pick.visible,true)
    assert.ok(pick.position.x<-.708)
    assert.equal(setSpotlight(g,'mug',true),null)
    assert.equal(sync(),true)
    assert.ok(Math.abs(pick.position.x)<.2)
    assert.equal(sync(),false)
    mug.stock=8
    assert.equal(sync(),false)
    mug.stock=1
    assert.equal(sync(),true)
    assert.equal(instances(root,mug.id),1)
    mug.stock=0
    assert.equal(sync(),true)
    assert.equal(pick.visible,false)
    assert.equal(instances(root,mug.id),0)
    for(const p of merchandise)p.enabled=false
    assert.equal(sync(),true)
    for(const item of merchandise)assert.equal(instances(root,item.id),0)
  }
})

test('rapid edits retire old prints without replacing a newer live design',async t=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)},Path2D})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document');Reflect.deleteProperty(globalThis,'Path2D')})
  const g=createGame()
  const {root,sync}=await retail(materials(),g)
  t.after(()=>dispose(root))
  const match=()=>root.getObjectsByProperty('name','retail-item:mug')
  const previous=match()[0]
  const cup=previous.children[0] as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>
  let textureFreed=false,bufferFreed=false
  cup.material.map!.addEventListener('dispose',()=>{textureFreed=true})
  cup.addEventListener('dispose',()=>{bufferFreed=true})
  const mug=g.products.find(p=>p.id==='mug')!
  assert.ok(editProduct(g,mug.id,{edition:{style:'symbol'}}),'stock in hand still carries its original print')
  assert.equal(sync(),false)
  for(const style of ['symbol','house','symbol'] as const){
    mug.stock=0 // last item sold before the next print run
    assert.equal(editProduct(g,mug.id,{edition:{style,ink:style==='symbol'?'#1a2234':'#eecc99'}}),null)
    assert.equal(orderMerch(g,mug.id,4),null)
    assert.equal(sync(),true)
  }
  assert.ok(textureFreed&&bufferFreed)
  await new Promise(resolve=>setTimeout(resolve,0))
  assert.equal(sync(),true)
  assert.equal(sync(),false)
  assert.equal(match().length,1)
  assert.notEqual(match()[0],previous)
  assert.equal(instances(root,'mug'),4)
})
