import * as T from 'three'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {dispose,mat} from './build'
import {windows} from './windowGlass'
import type {Palette} from './interior'
import {oak} from '../sim/design'

test('all six windows and the entry fanlight share one pane mesh and leave both doors free',()=>{
  for(const arc of [0,52,100]) {
    const g=new T.Group()
    const m={design:{...oak,windowArc:arc},trim:mat(oak.trim),panels:mat(oak.panels)} as Palette
    windows(g,m)
    const glass=g.getObjectByName('room glazing') as T.Mesh
    const through=(x:number,y:number,z:number,dx:number,dz:number)=>{
      const ray=new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(dx,0,dz))
      return ray.intersectObject(glass).length>0
    }
    for(const x of [-2.9,2.9])assert.ok(through(x,1.5,0,0,-1))
    for(let j=0;j<4;j++)assert.ok(through(0,1.47,-6.49+j*3.08,1,0))
    assert.ok(through(.02,2.911,0,0,-1))
    for(const x of [-.36,.36])assert.equal(through(x,1.66,0,0,-1),false)
    assert.equal(through(2.9,3.708,0,0,-1),false)
    assert.ok(glass.userData.noBake && !glass.castShadow)
    dispose(g)
  }
})
