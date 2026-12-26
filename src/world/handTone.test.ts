import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {handTone} from './handTone'

test('hand shadows follow the wrist while the adjacent watch, shirt and trousers stay undyed',()=>{
  const mesh=new T.SkinnedMesh()
  const hands=['LHand','RHand'].map((name,i)=>{
    const bone=new T.Bone()
    bone.name=name
    const arm=new T.Bone()
    arm.position.set(i?-.28:.28,1,0)
    if(i)arm.rotation.y=Math.PI
    bone.position.set(.24,0,0)
    arm.add(bone)
    arm.updateMatrixWorld()
    return bone
  })
  mesh.bind(new T.Skeleton(hands))
  // Two sides of the same finger, an exposed forearm, sleeve, watch and trousers.
  const mark=(x:number,y:number,u:number,v:number)=>[x,y,0,u,v]
  const points=[mark(.632,1,.85,.11),mark(.632,1,.85,.11),mark(.34,1.17,.831,.4),
    mark(.18,1.32,.66,.39),mark(.52,1,.43,.95),mark(.2,.61,.92,.14)]
  const add=(key:string,size:number,values:number[])=>
    mesh.geometry.setAttribute(key,new T.Float32BufferAttribute(values,size))
  add('position',3,points.flatMap(p=>p.slice(0,3)))
  add('uv',2,points.flatMap(p=>p.slice(3)))
  add('normal',3,points.flatMap((_,i)=>i?[0,-1,0]:[0,0,1]))
  handTone(mesh,'staff0')
  const shade=mesh.geometry.getAttribute('color')
  assert.equal(shade.array.byteLength,points.length*3)
  assert.ok(shade.getX(0)<shade.getX(1)-.24)
  assert.ok(shade.getX(2)<.9&&shade.getX(2)>shade.getY(2))
  assert.ok(shade.array.slice(9).every(c=>c===255))
})
