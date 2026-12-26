import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {scalpWeight} from './hair'

test('the hair lobe follows the crown, leaving the ears, eyes, beard and scarf alone',()=>{
  const head=new T.SkinnedMesh()
  const eye=new T.Vector3(.002,1.6,.09)
  const points=[
    [0,.14,-.063],[-.103,.05,-.046],[.103,.05,-.046],[0,-.035,-.173],
    [0,0,0],[0,-.093,.021],[-.071,-.023,-.08],[.071,-.023,-.08],[0,-.164,-.051],
  ]
  head.geometry.setAttribute('position',new T.Float32BufferAttribute(
    points.flatMap(p=>new T.Vector3(...p).add(eye).toArray()),3))
  const measure=()=>head.geometry.getAttribute('scalp')
  scalpWeight(head,eye,'guest7')
  assert.equal(measure().array.byteLength,points.length)
  assert.deepEqual(points.map((_,i)=>measure().getX(i)),[1,1,1,1,0,0,0,0,0])
  scalpWeight(head,eye,'guest3')
  assert.ok(points.every((_,i)=>measure().getX(i)===0))
})
