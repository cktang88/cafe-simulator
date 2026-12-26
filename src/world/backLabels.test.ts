import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { buyStock, createGame, ingredients } from '../sim'
import { Shop } from './backKit'
import { shelfLabel, stockLabels } from './backLabels'
import { focusBack, stockBays, type StockBay } from './backView'
import { pantry } from './backPantry'

test('batch cards print total on hand and the oldest lot’s last usable day',()=>{
  const g=createGame()
  const b=new Shop('stock')
  stockLabels(b,g)
  const root=b.finish()
  const cards=root.getObjectByName('stock · batch cards') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const atlas=cards.material.map!
  for(const i of ingredients)assert.ok(shelfLabel(g,i.id).name)
  assert.equal(root.userData.syncBack(),false)
  const first=atlas.version
  g.day=5
  assert.equal(buyStock(g,'milk',1),null)
  assert.equal(root.userData.syncBack(),true)
  assert.equal(atlas.version,first+1)
  assert.deepEqual(shelfLabel(g,'milk'),{name:'Whole milk',total:'8,000 ml',urgent:true,date:'Today'})
  g.inventory.milk.lots.shift()
  g.inventory.milk.qty=2000
  assert.equal(root.userData.syncBack(),true)
  assert.deepEqual(shelfLabel(g,'milk'),{name:'Whole milk',total:'2,000 ml',urgent:false,date:'D9'})
  g.brand.name='Crown & Bean'
  assert.equal(root.userData.syncBack(),true)
  assert.equal(root.userData.syncBack(),false)
})

test('sliding bin lids and depleted cups, matcha and syrup update in the original batches',()=>{
  const g=createGame()
  const b=new Shop('stock')
  pantry(b,g)
  const root=b.finish()
  const geo=(name:string)=>(root.getObjectByName('stock · '+name) as T.Mesh).geometry
  const lids=geo('pottery').attributes.position
  const closed=lids.array.slice()
  root.userData.backFocus={bay:'baking',item:'flour'}
  assert.equal(root.userData.syncBack(),true)
  assert.ok(lids.array.some((v,i)=>v<closed[i]-.15))
  root.userData.backFocus=null
  const items=[['cups','paper'],['matcha','steel'],['syrup','glaze']]
  for(const [id,material] of items){
    const ix=geo(material).index!
    const initial=ix.array.slice()
    Object.assign(g.inventory[id],{qty:0,lots:[]})
    assert.equal(root.userData.syncBack(),true)
    assert.notDeepEqual(ix.array,initial)
    assert.equal(buyStock(g,id,id==='cups'?2:1),null)
    assert.equal(root.userData.syncBack(),true)
    assert.deepEqual(ix.array,initial)
  }
  assert.deepEqual(lids.array,closed)
  assert.equal(root.userData.syncBack(),false)
})

test('the selected shelf stays in reach on all three screen shapes',()=>{
  const b=new Shop('stock')
  stockLabels(b,createGame())
  const staticRoot=b.finish()
  for(const [width,height] of [[1366,768],[390,844],[844,390]]){
    const camera=new T.PerspectiveCamera(62,width/height,.014,70)
    const lens={camera,staticRoot,software:true,config:{focus:{value:0},aperture:{value:0}}} as Parameters<typeof focusBack>[0]
    for(const bay of Object.keys(stockBays) as StockBay[])for(const item of stockBays[bay]){
      let projected=false
      focusBack(lens,'stock',{bay,item,shelves:zones=>{
        projected=zones.some(zone=>zone.id===item)
        assert.equal(new Set(zones.map(z=>z.id)).size,zones.length,'each item has one hit target')
      }})
      assert.ok(projected,width+' '+item)
    }
  }
})
