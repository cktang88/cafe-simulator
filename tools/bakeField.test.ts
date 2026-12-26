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
