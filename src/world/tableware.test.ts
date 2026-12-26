import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {createGame} from '../sim'
import {seating,local} from './seating'
import {distance} from './castPath'
import {tableDrink,tablePlace} from './tableware'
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
