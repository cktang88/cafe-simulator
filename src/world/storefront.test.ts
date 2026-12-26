import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from 'three'
import {dispose} from './build'
import {surfaces} from './interior'
import {designView} from './designViews'
import {currentPlan,type Plan} from '../sim/renovation'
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

function checkSidewalkMenu(group:T.Group,plan:Plan){
  const v=new T.Vector3(),leaves=group.getObjectByName('bay and geraniums') as T.Mesh
  for(const aspect of [9/16,16/9]){
    const camera=new T.PerspectiveCamera(45,aspect,.01,60)
    designView(camera,'sign',plan,0)
    const print=new T.Box3()
    group.traverse(o=>{
      if(!(o instanceof T.Mesh)||o.material.name!=='Sidewalk menu')return
      const positions=o.geometry.attributes.position
      for(let i=0;i<positions.count;i++)
        print.expandByPoint(v.fromBufferAttribute(positions,i).applyMatrix4(o.matrixWorld).project(camera))
    })
    assert.ok(!print.isEmpty()&&print.min.x> -1&&print.min.y> -1&&print.max.x<1&&print.max.y<1)
    const p=leaves.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(leaves.matrixWorld).project(camera)
      if(v.z>print.max.z||v.y<print.min.y||v.y>print.max.y)continue
      assert.ok(v.x<print.min.x-.035||v.x>print.max.x+.035,'foliage obscures menu')
    }
  }
}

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
      const foot=new T.Box3(),planters=[new T.Box3(),new T.Box3()]
      group.traverse(mesh=>{
        if(!(mesh instanceof T.Mesh))return
        assert.ok(mesh.userData.noBake)
        const p=mesh.geometry.getAttribute('position')
        const normals:T.BufferAttribute=mesh.geometry.getAttribute('normal')
        triangles+=(mesh.geometry.index?.count??p.count)/3
        assert.ok(p.array.every(Number.isFinite))
        for(let i=0;i<p.count;i++){
          v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
          if(mesh.name==='entry pots'){
            if(Math.abs(v.x)<2)foot.expandByPoint(v)
            else planters[Number(v.x>0)].expandByPoint(v)
          }
          if(mesh.name==='bay and geraniums'){
            assert.ok(Math.hypot(normals.getX(i),normals.getY(i),normals.getZ(i))>.99,'unlit leaf or petal')
            if(Math.abs(v.x)<2)assert.ok(v.z> -9.01&&v.z< -8.38,'bay leaves cross pavement or pier')
          }
          if(v.y>.04&&v.y<2.7&&Math.abs(v.x)<.957)assert.fail('Blocked entrance '+v.toArray())
          if(v.y<3.92 && v.z> -8.249 && v.x<5.235) {
            assert.ok(v.z< -8.059 && Math.abs(v.x)>2.5 && v.y>1.5,'Exterior inside '+v.toArray())
          }
        }
      })
      if(foliage!=='none'){
        checkSidewalkMenu(group,currentPlan(g.decor))
        assert.ok(Math.abs(foot.min.y+.015)<.001,'bay pots need to meet the pavement')
        assert.ok(foot.min.z> -9&&foot.max.z< -8.43,'bay pots cross the footpath or pier')
      }
      for(const box of planters){
        if(foliage!=='garden')assert.ok(box.isEmpty())
        else{
          assert.ok(Math.abs(box.min.y-.7385)<.001,'pot off the ledge')
          assert.ok(box.min.z> -8.51&&box.max.z< -8.25,'pot wider than the ledge')
        }
      }
      assert.ok(triangles<29000,String(triangles))
      dispose(group)
    }
  } finally{
    Reflect.deleteProperty(globalThis,'document')
    Reflect.deleteProperty(globalThis,'Path2D')
  }
})
