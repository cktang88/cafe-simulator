import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import * as T from 'three'
import {bakeAO} from './bakeAO'

test('an empty probe index samples a light on both sides of a real wall without adding occluders',t=>{
  const path=mkdtempSync(join(tmpdir(),'cafe-field-'))
  t.after(()=>rmSync(path,{force:true,recursive:true}))
  const wall=new T.Mesh(new T.PlaneGeometry(3,3),new T.MeshStandardMaterial())
  const probes=new T.BufferGeometry()
  probes.setIndex([])
  probes.setAttribute('position',new T.Float32BufferAttribute([0,0,.4, 0,0,.4, 0,0,-.4],3))
  probes.setAttribute('normal',new T.Float32BufferAttribute([0,0,1, 0,0,-1, 0,0,1],3))
  const file=join(path,'grid.bin')
  bakeAO(wall,file,{probes,samples:80,indirect:{lights:[{at:[0,0,1],power:1,color:0xff9944,radius:.1}],
    base:0,direct:1,bounces:0}})
  const values=readFileSync(file)
  assert.equal(values.length,9)
  assert.ok(values[0]>values[1]&&values[1]>values[2]&&values[2]>0)
  assert.equal(values.subarray(3).some(Boolean),false)
})

test('sunlight has a constant incident flux, casts a full shadow and warms an unlit receiver by reflection',t=>{
  const path=mkdtempSync(join(tmpdir(),'cafe-sky-'))
  t.after(()=>rmSync(path,{force:true,recursive:true}))
  const wall=new T.Mesh(new T.PlaneGeometry(6,6),new T.MeshStandardMaterial({color:0xc28648}))
  const probes=new T.BufferGeometry()
  probes.setIndex([])
  probes.setAttribute('position',new T.Float32BufferAttribute([0,0,.23, 0,0,2.34, 0,0,-.25, 0,0,.23],3))
  probes.setAttribute('normal',new T.Float32BufferAttribute([0,0,1, 0,0,1, 0,0,1, 0,0,-1],3))
  const sample=(direct:number,bounces:number)=>{
    const file=join(path,'light.bin')
    bakeAO(wall,file,{samples:128,probes,strength:0,indirect:{
      lights:[{at:[0,0,17],sun:true,power:Math.PI}],base:0,direct,bounce:1,bounces}})
    return [...readFileSync(file)]
  }
  assert.deepEqual(sample(1,0),[128,128,128,128,128,128,0,0,0,0,0,0])
  const bounce=sample(0,1)
  assert(bounce.slice(0,9).every(n=>n===0))
  assert(bounce[9]>bounce[10]&&bounce[10]>bounce[11]&&bounce[11]>1)
})
