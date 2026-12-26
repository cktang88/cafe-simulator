import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {createGame} from '../sim'
import {seating,local} from './seating'
import {distance} from './castPath'
import {tableDrink,tablePlace,contentsLeft} from './tableware'
import {dispose} from './build'

test('dine-in drinks stay on their tabletops and away from centerpieces and other cups',()=>{
  const g=createGame()
  g.decor.layout=['sofa','bench','communal','stool','bistro']
  for(let turns=0;turns<4;turns++){
    const fixtures=seating(g.decor.layout,g.decor.layout.map(()=>({turns})))
    for(const f of fixtures){
      const mugs=f.seats.map(s=>tablePlace(f.item,s))
      const offset=f.item==='bench'||f.item==='sofa'?.328:f.item==='stool'?.062:0
      const center=local(f,0,offset)
      const vase=f.item==='stool'?local(f,.388,.068):local(f,.018,offset+.03)
      for(const m of mugs){
        assert.equal(m.y,f.item==='stool'?1:.753)
        assert(distance(m,center)<(f.item==='communal'?.54:.21))
        assert(distance(m,vase)>.129)
        for(const other of mugs)if(other!==m)assert(distance(m,other)>.154)
      }
    }
  }
})

test('a table drink needs at most four meshes plus its shadow and has no below-table geometry',()=>{
  const g=createGame()
  const seat=seating(g.decor.layout).find(f=>f.item==='bistro')!.seats[0]
  for(const id of ['espresso-hot','latte-hot','matcha-iced','smoothie-iced']){
    const setting=tableDrink(g.decor,seat,g.products.find(p=>p.id===id)!)
    assert.equal(setting.name,'table-'+id)
    assert.ok(setting.getObjectsByProperty('isMesh',true).length<=4)
    const box=new T.Box3().setFromObject(setting)
    assert.ok(Math.abs(box.min.y-.753)<.0001)
    assert.ok(box.max.y<.91)
    dispose(setting)
  }
})

test('an iced drink keeps floating ice and a heavy foot while a latte empties inside the bowl',()=>{
  const g=createGame()
  const seat=seating(g.decor.layout).find(f=>f.item==='bistro')!.seats[0]
  for(const id of ['espresso-hot','latte-hot','matcha-iced','smoothie-iced']){
    const product=g.products.find(p=>p.id===id)!
    const dish=tableDrink(g.decor,seat,product)
    const top=dish.getObjectByName('drink-surface')!
    const body=dish.getObjectByName('cold-fill')!
    const parts=dish.getObjectsByProperty('isMesh',true) as T.Mesh[]
    const uuids=parts.map(p=>p.geometry.uuid)
    const ice=top.children.at(-1)
    const previous=top.position.clone()
    assert.ok(!contentsLeft(dish,1.2))
    for(let sample=1;sample<=40;sample++){
      const left=1-sample/40
      assert.ok(contentsLeft(dish,left))
      assert.ok(!contentsLeft(dish,left))
      assert.ok(top.position.y<previous.y)
      previous.copy(top.position)
      if(product.temp==='iced'){
        assert.ok(Math.abs(body.position.y-.059*body.scale.y-.009)<.00001)
        assert.ok(Math.abs(top.position.y-body.position.y-.059*body.scale.y-.002)<.00001)
        if(id==='matcha-iced')assert.equal(ice!.parent,top)
      }else{
        assert.ok(top.scale.x>.75&&top.scale.x<=1.01)
        assert.ok(top.position.y>=.018)
      }
      assert.deepEqual(parts.map(p=>p.geometry.uuid),uuids)
    }
    assert.ok(top.position.y<.025)
    dispose(dish)
  }
})
