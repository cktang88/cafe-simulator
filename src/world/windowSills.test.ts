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
    for(const [foliage,arrangement] of [['none','bare'],['none','candle'],['spare','card'],['garden','flowers']] as const) {
      const m=surfaces('oak',{...oak,foliage,arrangement})
      const g=new T.Group()
      dressSills(g,m,{name:'Dawn',color:'#3a6041',logo:'cup'})
      batch(g).updateMatrixWorld()
      assert.equal(g.children.length===0,foliage==='none'&&arrangement==='bare')
      assert.equal(!!g.getObjectByName('window ivy'),foliage!=='none')
      let count=0
      const v=new T.Vector3()
      g.traverse(mesh=>{
        if(!(mesh instanceof T.Mesh))return
        const p=mesh.geometry.getAttribute('position')
        count+=(mesh.geometry.index?.count??p.count)/3
        for(let i=0;i<p.count;i++) {
          v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
          assert.ok(v.x<5.01&&v.z> -8.01,'exterior object '+v.toArray())
          assert.ok(Math.abs(v.x)>1.03||v.y>2.35,'blocked entrance '+v.toArray())
        }
      })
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
