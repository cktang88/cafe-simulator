import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { buyStock, createGame, editProduct, ingredients, openDay, orderMerch, tick } from '../sim'
import { Shop } from './backKit'
import { shelfLabel, stockLabels } from './backLabels'
import { focusBack, stockBays, type StockBay } from './backView'
import { coldRoom } from './backCooler'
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

test('the receiving tablet updates on booking and shelf labels wait for physical delivery',()=>{
  const g=createGame()
  assert.equal(openDay(g),null)
  const b=new Shop('stock')
  stockLabels(b,g)
  const root=b.finish()
  const label=shelfLabel(g,'oat')
  assert.equal(root.userData.syncBack(),false)
  assert.equal(buyStock(g,'oat',1,'courier'),null)
  assert.equal(root.userData.syncBack(),true)
  assert.equal(root.userData.syncBack(),false)
  assert.deepEqual(shelfLabel(g,'oat'),label)
  tick(g,6)
  assert.equal(root.userData.syncBack(),true)
  assert.equal(shelfLabel(g,'oat').total,'3,000 ml')
  assert.equal(orderMerch(g,'mug',2),null)
  assert.equal(root.userData.syncBack(),true)
  assert.equal(root.userData.syncBack(),false)
  assert.equal(editProduct(g,'mug',{name:'Field mug'}),null)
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
      }},width)
      assert.ok(projected,width+' '+item)
    }
  }
})

test('the displayed deep jars, all ten cup stacks and their shelf cards select the correct stock',()=>{
  const b=new Shop('stock')
  stockLabels(b,createGame())
  const staticRoot=b.finish()
  const width=900,height=600
  const camera=new T.PerspectiveCamera(62,width/height,.014,70)
  const lens={camera,staticRoot,software:true,config:{focus:{value:0},aperture:{value:0}}} as Parameters<typeof focusBack>[0]
  for(const bay of ['roastery','supplies'] as const){
    focusBack(lens,'stock',{bay,item:bay==='roastery'?'matcha':'cups',shelves:zones=>{
      const hit=(id:string,x:number,y:number,z:number)=>{
        const p=new T.Vector3(x,y,z).project(camera)
        const u=(p.x+1)/2,v=(1-p.y)/2
        const target=zones.filter(zone=>[zone,zone.tag].some(r=>r&&Math.abs(u-r.x)<=r.width/2 && Math.abs(v-r.y)<=r.height/2)).at(-1)
        assert.equal(target?.id,id,id+' at '+Math.round(u*width)+','+Math.round(v*height))
      }
      if(bay==='roastery'){
        for(const [i,id] of ['decaf','tea','matcha'].entries()){
          const z=-1.644+(1-i)*.442
          for(const dx of [-.1015,.1015])hit(id,-1.739,1.34,z+dx)
          for(const dx of [-.08,0,.08])hit(id,-1.439,1.173,z+dx)
        }
      }else{
        for(let i=0;i<10;i++)hit('cups',-1.56,1.323,.892-.114*i)
        for(let i=0;i<4;i++)hit('syrup',-1.635,1.34,-.464-i*.112)
        hit('cups',-1.439,1.173,.348)
        hit('syrup',-1.439,1.173,-.623)
      }
    }},width)
  }
})


test('supplier wraps leave with the last bottle, tea jar or roast bag and return on delivery',()=>{
  const b=new Shop('stock'),g=createGame()
  coldRoom(b,g)
  pantry(b,g)
  const root=b.finish()
  const mesh=root.getObjectByName('stock · supplier') as T.Mesh
  const ix=mesh.geometry.index!
  const original=ix.array.slice()
  assert.equal(mesh.userData.noBake,true)
  assert.ok(ix.count/3<2200)
  const uv=mesh.geometry.attributes.uv
  assert.ok(uv.array.every(x=>x>0&&x<1))
  for(const id of ['milk','oat','cream','cold','chai','tonic','beans','matcha','decaf','tea','syrup']){
    const old=g.inventory[id]
    g.inventory[id]={...old,qty:0,lots:[]}
    assert.equal(root.userData.syncBack(),true)
    assert.notDeepEqual(ix.array,original,id)
    g.inventory[id]=old
    assert.equal(root.userData.syncBack(),true)
    assert.deepEqual(ix.array,original,id)
  }
})
