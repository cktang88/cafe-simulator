// Optional native check. Requires the Embree 4 development package.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmdirSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import * as T from 'three'
import {bakeAO} from './bakeAO'
import {applyAOBytes} from '../src/world/backAO'

test('parallel panels exchange colored light and respect occlusion',t=>{
  const path=mkdtempSync(join(tmpdir(),'cafe-bounce-'))
  const file=join(path,'test.ao')
  t.after(()=>{unlinkSync(file);rmdirSync(path)})
  const sample=(bounces:number,blocked=false)=>{
    const plane=new T.Mesh(new T.PlaneGeometry(1,1,4,4),new T.MeshStandardMaterial())
    const wall=plane.clone()
    const unbaked=plane.material
    wall.position.z=.36
    wall.rotation.y=Math.PI
    const group=new T.Group()
    group.add(plane,wall)
    bakeAO(group,file,{
      radius:.22,samples:256,
      indirect:{bounces,lights:[{
        at:[0,0,blocked?.5:.1],radius:.1,power:.055,color:0xffb453,
      }]},
    })
    const bytes=readFileSync(file)
    assert.ok(applyAOBytes(group,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)))
    assert.equal(unbaked.vertexColors,false)
    assert.equal(plane.material,wall.material)
    assert.equal(plane.material.vertexColors,true)
    return plane.geometry.getAttribute('color')
  }
  const direct=sample(0), once=sample(1), twice=sample(2), shadow=sample(0,true)
  assert.ok(direct.getX(12)>direct.getZ(12))
  assert.ok(once.getX(12)>direct.getX(12))
  assert.ok(twice.getX(12)>once.getX(12))
  assert.ok(shadow.getX(12)<direct.getX(12))
})
