import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { createGame } from '../sim'
import { Shop } from './backKit'
import { shapeBatch, workSheet } from './backWork'

const game=createGame()

for(const recipe of game.products.filter(p=>p.category==='bakery')) {
  test('a reversible six-piece sheet of '+recipe.base+' fits on the bench in four draws plus the tool',()=>{
    const {group,shape,clear}=workSheet(recipe,game.brand)
    assert.ok(group.children.filter(o=>o instanceof T.Mesh).length<=4)
    const dough=group.getObjectByName('Dough') as T.InstancedMesh
    const state=()=>[...dough.geometry.attributes.position.array,...dough.instanceMatrix.array]
    const before=state()
    const snapshots=[]
    for(const time of [0,.42,1]){
      shape(time)
      let tris=0,toolTris=0,draws=0
      group.traverseVisible(mesh=>{
        if(!(mesh instanceof T.Mesh))return
        draws++
        assert.equal(mesh.userData.noBake,true)
        for(const a of Object.values((mesh.geometry as T.BufferGeometry).attributes))assert.ok(a.array.every(Number.isFinite),recipe.base)
        const instances=mesh instanceof T.InstancedMesh
        if(mesh.parent===group)tris+=mesh.geometry.index!.count/3*(instances?mesh.count:1)
        else toolTris+=mesh.geometry.index!.count/3
        if(instances){
          assert.equal(mesh.count,6)
          mesh.computeBoundingBox()
          const {min,max}=mesh.boundingBox!
          assert.ok(min.y>-.01&&max.y<99,[mesh.name,min.y,max.y].join())
          assert.ok(min.x>-288&&max.x<288&&min.z>-213&&max.z<213)
        }
      })
      assert.ok(draws<=(time>0&&time<1?6:4),'draw calls '+draws)
      assert.ok(toolTris<2400,'tool triangles '+toolTris)
      assert.ok(tris<32500,'sheet triangles '+tris)
      snapshots.push(state())
    }
    assert.notDeepEqual(snapshots[0],snapshots[1])
    assert.notDeepEqual(snapshots[1],snapshots[2])
    shape(0)
    assert.deepEqual(state(),before)
    const parent=new T.Group()
    parent.add(group)
    let disposed=0
    dough.geometry.addEventListener('dispose',()=>disposed++)
    clear()
    assert.equal(parent.children.length,0)
    assert.equal(disposed,1)
  })
}

test('the mixed recipe dough changes tone, includes chips and keeps chilled cream off the bench',()=>{
  const recipe=game.products.find(p=>p.base==='cookie')!
  const make=(flavor:string,topping:string)=>workSheet({...recipe,flavor,topping},game.brand)
  const plain=make('',''),mint=make('matcha','chips'),cold=make('matcha','cream')
  const colors=(g:T.Group)=>(g.getObjectByName('Dough') as T.Mesh).geometry.attributes.color.array
  assert.notDeepEqual(colors(plain.group),colors(cold.group))
  assert.ok(mint.group.getObjectByName('Inclusions'))
  assert.ok(!cold.group.getObjectByName('Inclusions'))
})

test('a new sheet picks up the current gesture even if the previous recipe had the same progress',()=>{
  const b=new Shop('kitchen')
  shapeBatch(b,game)
  const room=b.finish()
  const state=structuredClone(game)
  assert.equal(room.children.length,0)
  for(const item of ['muffin','tart','cake']){
    room.userData.backFocus={bay:'bench',item,shaped:true}
    assert.equal(room.userData.syncBack(),true)
    const dough=room.getObjectByName('Dough') as T.InstancedMesh
    assert.equal(dough.instanceMatrix.array[5],1)
    assert.equal(room.userData.syncBack(),false)
    assert.equal(room.children.length,1)
  }
  room.userData.backFocus=null
  assert.equal(room.userData.syncBack(),true)
  assert.equal(room.children.length,0)
  assert.deepEqual(game,state)
})

test('contact darkening follows dough, replays exactly and leaves empty parchment clean',()=>{
  for(const base of ['croissant','scone','cookie','muffin']){
    const recipe=game.products.find(p=>p.base===base)!
    const {group,shape,clear}=workSheet(recipe,game.brand)
    const paper=group.getObjectByName('Bench parchment') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
    const data=(paper.material.map as T.DataTexture).image.data!
    const first=data.slice()
    assert.equal(data[0],255)
    assert.ok(first.some(n=>n<160))
    shape(1)
    if(base==='muffin')assert.deepEqual(data,first,'stationary paper cup')
    else assert.notDeepEqual(data,first)
    shape(0)
    assert.deepEqual(data,first)
    clear()
  }
})

test('the final turn exposes the chosen heat-safe inclusions on laminated recipes',()=>{
  for(const base of ['croissant','bun']){
    const recipe=game.products.find(p=>p.base===base)!
    for(const topping of ['chips','nuts','sesame','cream','berries']){
      const {group,shape,clear}=workSheet({...recipe,topping},game.brand)
      const extras=group.getObjectByName('Inclusions')
      if(topping==='berries'||topping==='cream')assert.equal(extras,undefined)
      else{
        assert.ok(extras)
        assert.equal(extras.visible,false)
        shape(.75)
        assert.equal(extras.visible,false)
        shape(1)
        assert.equal(extras.visible,true)
        shape(0)
        assert.equal(extras.visible,false)
      }
      clear()
    }
  }
})

test('a scoring gesture leaves the right cut intact until the blade reaches it',()=>{
  const loaf=game.products.find(p=>p.base==='bread')!
  const {group,shape,clear}=workSheet(loaf,game.brand)
  const {position,color}=(group.getObjectByName('Dough') as T.Mesh).geometry.attributes
  const initial=Array.from(color.array)
  const changed=(left:boolean)=>initial.some((v,i)=>v!==color.array[i]&&(position.getX(Math.floor(i/3))<0)===left)
  shape(.49)
  assert.ok(changed(true))
  assert.ok(!changed(false))
  shape(1)
  assert.ok(changed(false))
  shape(0)
  assert.deepEqual(Array.from(color.array),initial)
  clear()
})

test('the knives and press work on the dough and leave the bench after each gesture',()=>{
  for(const base of ['scone','bread','cookie']){
    const {group,shape,clear}=workSheet(game.products.find(p=>p.base===base)!,game.brand)
    const tool=group.getObjectByName('Shaping tool')!
    assert.ok(!tool.visible)
    const at=(t:number)=>{
      shape(t)
      assert.equal(tool.visible,true)
      return tool.position.clone()
    }
    if(base==='scone'){
      for(let i=0;i<3;i++){
        assert.ok(at((i+.49)/3).y<2)
        assert.equal(tool.rotation.y,i*Math.PI/3)
        assert.ok(at((i+.94)/3).y>40)
      }
    }else if(base==='bread'){
      const a=at(.255),b=at(.745)
      assert.ok(a.x<0&&b.x>0)
      assert.ok(at(.5).y>a.y+18)
      assert.ok(at(.177).z<at(.32).z)
    }else assert.ok(at(.23).y>at(.77).y+6)
    const start=at(.42)
    shape(1)
    assert.ok(!tool.visible)
    assert.deepEqual(at(.42),start)
    shape(0)
    assert.ok(!tool.visible)
    clear()
  }
})

test('a tap animates only the missing part of a stroke and never holds the player',()=>{
  const b=new Shop('kitchen')
  let now=0
  shapeBatch(b,game,()=>now)
  const room=b.finish()
  const state=room.userData
  state.animateBack=true
  state.backFocus={bay:'bench',item:'cookie',drag:0}
  state.syncBack()
  const press=room.getObjectByName('Shaping tool')!
  assert.ok(!press.visible)
  state.backFocus.shaped=true
  state.syncBack()
  now=370
  assert.ok(state.syncBack())
  assert.ok(press.visible)
  now=799
  assert.ok(state.syncBack())
  assert.ok(!press.visible)
  state.backFocus={bay:'bench',item:'cookie',drag:.75}
  state.syncBack()
  const start=press.position.y
  state.backFocus.shaped=true
  state.syncBack()
  now+=105
  state.syncBack()
  assert.ok(press.visible&&press.position.y<start)
  state.backFocus={bay:'oven',item:'cookie'}
  state.syncBack()
  assert.equal(room.children.length,0)
  state.animateBack=false
  state.backFocus={bay:'bench',item:'cookie'}
  state.syncBack()
  state.backFocus.shaped=true
  state.syncBack()
  assert.equal(room.getObjectByName('Shaping tool')!.visible,false)
  assert.equal(state.syncBack(),false)
})

test('the portioning funnel tracks each cup, stops in transit and empties as the moulds fill',()=>{
  for(const base of ['muffin','brownie','cake','tart']){
    const {group,shape,clear}=workSheet(game.products.find(p=>p.base===base)!,game.brand)
    const funnel=group.getObjectByName('Portioning funnel')!
    const cups=group.getObjectByName('Moulds') as T.InstancedMesh
    const batter=group.getObjectByName('Dough') as T.InstancedMesh
    const liquid=funnel.children[1] as T.Mesh
    const p=liquid.geometry.attributes.position
    const streamRadius=()=>Math.hypot(p.getX(p.count-1),p.getZ(p.count-1))
    let level=Infinity
    for(let column=0;column<3;column++){
      const t=(column+.5)/3
      shape(t)
      assert.ok(funnel.visible)
      const centre=new T.Matrix4()
      cups.getMatrixAt(3+column,centre)
      assert.equal(funnel.position.x,centre.elements[12])
      assert.equal(funnel.position.z,centre.elements[14])
      assert.ok(p.getY(0)<level)
      level=p.getY(0)
      assert.ok(streamRadius()>3)
      for(let i=0;i<6;i++) {
        const fill=batter.instanceMatrix.array[16*i+5]
        if(i%3<column)assert.equal(fill,1)
        else if(i%3===column)assert.ok(fill>.45&&fill<.55)
        else assert.ok(fill<.02)
      }
      const before=p.array.slice()
      if(column<2){
        shape((column+1)/3)
        assert.equal(streamRadius(),0)
        assert.ok(funnel.position.y>110)
      }
      shape(t)
      assert.deepEqual(p.array,before)
    }
    shape(1)
    assert.ok(!funnel.visible)
    clear()
  }
})
