import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from 'three'
import {oak} from '../sim/design'
import {batch,dispose} from './build'
import {surfaces} from './interior'
import {dressSills} from './windowSills'
import {wallArt} from './wallArt'

test('window plantings and keepsakes follow the design without entering the door path',()=>{
  Object.assign(globalThis,{Path2D,document:{
    createElement:()=>createCanvas(1,1),
    createElementNS:()=>({addEventListener(){}}),
  }})
  try{
    const collections=[
      ['none','bare','line'],['none','candle','botanical'],['spare','card','check'],['spare','lamp','line'],
      ['garden','flowers','line'],['garden','flowers','botanical'],['garden','bare','botanical'],
      ['garden','lamp','botanical'],['garden','candle','botanical'],
      ['spare','card','check','linen'],['garden','flowers','line','shutters'],
      ['garden','flowers','botanical','linen'],
    ] as const
    let gardenLeaves=0
    for(const [foliage,arrangement,motif,dressing='open'] of collections) {
      const m=surfaces('oak',{...oak,foliage,arrangement,motif,dressing})
      const g=new T.Group()
      dressSills(g,m,{name:'Dawn',color:'#3a6041',logo:'cup'})
      batch(g).updateMatrixWorld()
      assert.equal(g.children.length===0,foliage==='none'&&arrangement==='bare')
      assert.equal(!!g.getObjectByName('window ivy'),foliage!=='none')
      assert.equal(!!g.getObjectByName('bud vase'),arrangement==='flowers')
      assert.equal(!!g.getObjectByName('reading lamp'),arrangement==='lamp')
      assert.equal(!!g.getObjectByName('votive'),arrangement==='candle')
      if(foliage==='garden'){
        const ivy=g.getObjectByName('window ivy') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
        const leaves=ivy.geometry.attributes.position.count
        if(motif==='line')gardenLeaves=leaves
        else assert.ok(leaves>gardenLeaves*1.6,'botanical scheme loses clustered runners')
        assert.equal(ivy.material.side,T.DoubleSide)
        assert(ivy.castShadow)
      }
      let count=0,sidePots=false
      const v=new T.Vector3()
      g.traverse(mesh=>{
        if(!(mesh instanceof T.Mesh))return
        const p=mesh.geometry.getAttribute('position')
        count+=(mesh.geometry.index?.count??p.count)/3
        for(let i=0;i<p.count;i++) {
          v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
          assert.ok(v.x<5.01&&v.z> -8.01,'exterior object '+v.toArray())
          assert.ok(Math.abs(v.x)>1.03||v.y>2.35,'blocked entrance '+v.toArray())
          if(mesh.name==='window ivy'){
            if(v.y>1.5)assert.ok(v.y>1.93,'a hanging vine enters the walking path at '+v.toArray())
            else{
              const depth=Math.min(v.z+8,5-v.x)
              assert.ok(depth>(dressing==='open'?.07:.124),'leaf through sash or curtain '+v.toArray())
              assert.ok(depth<.44,'leaf over bench '+v.toArray())
              if(v.z> -4.74&&v.z< -2.1)sidePots=true
            }
          }
        }
      })
      assert.equal(sidePots,foliage==='garden')
      assert.ok(count<18500,String(count))
      dispose(g)
    }
    const frame=new T.Group(),m=surfaces('oak',{...oak,art:'bare'})
    wallArt(frame,m)
    assert.equal(frame.children.length,0)
    wallArt(frame,{...m,design:{...m.design,art:'mirror'}})
    assert.equal(frame.children.length,4)
    dispose(frame)
  } finally {
    Reflect.deleteProperty(globalThis,'document')
    Reflect.deleteProperty(globalThis,'Path2D')
  }
})
