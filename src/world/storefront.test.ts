import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from 'three'
import {dispose} from './build'
import {surfaces} from './interior'
import {storefront} from './storefront'
import {oak} from '../sim/design'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,money} from '../sim'
import {boardCopy,readable} from './storefrontSigns'

test('A-board uses active specials, custom prices, and scheduled hours',()=>{
  const g=createGame()
  const first=g.products.find(p=>p.special)!
  first.name='Apricot iced matcha'
  first.price=6.35
  g.openHour=6
  g.closeHour=17
  assert.deepEqual(boardCopy(g),{heading:'Today’s special',hours:'6 AM  –  5 PM',
    lines:[{name:first.name,price:money(6.35)}]})
  const other=g.products.find(p=>p.enabled && p!==first)!
  other.special=true
  assert.equal(boardCopy(g).lines.length,2)
  other.enabled=false
  assert.equal(boardCopy(g).lines.length,1)
  first.special=false
  assert.equal(boardCopy(g).heading,'Menu')
  g.products.forEach(p=>p.enabled=false)
  assert.equal(boardCopy(g).heading,'Hours')
  assert.deepEqual(boardCopy(g).lines,[])
})

test('painted signs retain contrast with custom pigments',()=>{
  assert.equal(readable('#101010','#fffefe'),'#fffefe')
  assert.equal(readable('#101010','#000000'),'#fff4d7')
  assert.equal(readable('#ffeeec','#ffeeec'),'#161814')
})

test('moving arches keep the threshold clear across all canopy and frame styles',()=>{
  const g=createGame()
  Object.assign(globalThis,{Path2D,document:{
    createElement:()=>createCanvas(1,1),
    createElementNS:()=>({addEventListener(){}}),
  }})
  try {
    for(const [awning,windowArc] of [['none',0],['stripe',100],['canvas',43]] as const){
      const foliage=awning==='none'?'none':awning==='canvas'?'spare':'garden'
      const group=storefront(surfaces('oak',{...oak,awning,windowArc,foliage}),g)
      group.updateMatrixWorld()
      assert.equal(!!group.getObjectByName('cloth canopies'),awning!=='none')
      assert.equal(!!group.getObjectByName('entry pots'),foliage!=='none')
      assert.ok(group.getObjectByName('upper storeys'))
      const v=new T.Vector3()
      let triangles=0
      group.traverse(mesh=>{
        if(!(mesh instanceof T.Mesh))return
        assert.ok(mesh.userData.noBake)
        const p=mesh.geometry.getAttribute('position')
        triangles+=(mesh.geometry.index?.count??p.count)/3
        assert.ok(p.array.every(Number.isFinite))
        for(let i=0;i<p.count;i++){
          v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
          if(v.y>.04&&v.y<2.7&&Math.abs(v.x)<.957)assert.fail('Blocked entrance '+v.toArray())
          if(v.y<3.92 && v.z> -8.249 && v.x<5.235) {
            assert.ok(v.z< -8.059 && Math.abs(v.x)>2.5 && v.y>1.5,'Exterior inside '+v.toArray())
          }
        }
      })
      assert.ok(triangles<29000,String(triangles))
      dispose(group)
    }
  } finally{
    Reflect.deleteProperty(globalThis,'document')
    Reflect.deleteProperty(globalThis,'Path2D')
  }
})
