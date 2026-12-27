import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh,PerspectiveCamera,Float32BufferAttribute} from 'three'
import {makeBar,makeTea} from './bar'
import {stationFile} from './barLayout'
import {stationLevels} from './stationLOD'
import {LOD_HEADER,packIndices,readIndices} from './stationIndex'

for(const [kind,level,make] of [['espresso',0,makeBar],['espresso',1,makeBar],['espresso',2,makeBar],['tea',0,makeTea],['tea',1,makeTea],['tea',2,makeTea]] as const){
  const id=stationFile(kind,level)
  test(id+' trims distant geometry, retains gauge markings and restores all close detail',()=>{
    const group=make(level)
    const data=Uint8Array.from(gunzipSync(readFileSync('public/bar/'+id+'.lod'))).buffer
    const meshes=group.children as Mesh[]
    const original=meshes.map(m=>m.geometry)
    const size=()=>meshes.reduce((n,m)=>n+m.geometry.index!.count,0)
    const n=size(),c=new PerspectiveCamera()
    assert.equal(stationLevels(group,data.slice(0,30)),undefined)
    assert.equal(stationLevels(group,data.slice(0,-4)),undefined)
    const swap=stationLevels(group,data)!
    assert(swap)
    c.position.z=4
    swap(c)
    assert(size()<n*.22&&size()>n*.1)
    const far=size()
    for(const [i,m] of meshes.entries()){
      const a=original[i]
      assert.equal(m.geometry.attributes,a.attributes)
      if(/gauge|control|display|graduation|markings/.test(m.name))assert.equal(a,m.geometry)
      a.setAttribute('color',new Float32BufferAttribute(new Float32Array(a.attributes.position.count*3),3))
      assert.equal(m.geometry.attributes.color,a.attributes.color)
    }
    c.position.z=1.83
    swap(c)
    assert.equal(size(),far)
    c.position.z=1
    swap(c)
    assert.equal(size(),n)
    assert(meshes.every((m,i)=>m.geometry===original[i]))
    c.position.z=1.83
    swap(c)
    assert.equal(size(),n)
    swap(c,true)
    assert.equal(size(),far)
    swap(c,false)
    assert.equal(size(),n)
    c.position.z=3
    swap(c,true)
    swap(c,false)
    assert.equal(size(),far)
  })
}

test('mixed station indices round trip across material boundaries, wrap and empty ranges',()=>{
  const first=new Uint16Array([65534,0,32769,4,4,5]),last=new Uint16Array([2,1,0])
  const header=[LOD_HEADER,3,65535,12,6,5,6,0,7,6,3]
  const old=new Uint8Array(header.length*4+18)
  new Uint32Array(old.buffer,0,header.length).set(header)
  new Uint16Array(old.buffer,header.length*4).set([...first,...last])
  const bytes=packIndices(header,[first,last])
  const original=readIndices(old.buffer,3)!
  const packed=readIndices(bytes.buffer,3)!
  assert.deepEqual(packed.indices,original.indices)
  assert.deepEqual(packed.header.subarray(1),original.header.subarray(1))
  assert.equal(readIndices(bytes.buffer,2),undefined)
  assert.equal(readIndices(bytes.buffer.slice(0,-2),3),undefined)
  const wrong=bytes.slice()
  wrong[0]=0
  assert.equal(readIndices(wrong.buffer,3),undefined)
  new Uint32Array(bytes.buffer,0,header.length)[4]=7
  assert.equal(readIndices(bytes.buffer,3),undefined)
})
